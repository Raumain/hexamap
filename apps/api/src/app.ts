import { resolve } from 'node:path';
import { cors } from '@elysiajs/cors';
import { openapi } from '@elysiajs/openapi';
import type { PaymentProvider } from '@hexamap/shared';
import { Elysia } from 'elysia';
import { sql } from 'kysely';
import { auth } from './auth';
import { db } from './db';
import { env } from './env';
import { compressionPlugin } from './lib/compression-plugin';
import {
  DEFAULT_MAX_ENTRIES,
  parseTrustedProxies,
  RATE_LIMIT_BUDGETS,
  RATE_LIMIT_WINDOW_MS,
  type RateLimitOptions,
  scaleBudgets,
  TEST_RATE_LIMIT_MULTIPLIER,
} from './lib/rate-limit';
import { authPlugin } from './middleware/auth';
import { rateLimitPlugin } from './middleware/rate-limit';
import { accountRoutes } from './routes/account';
import { achievementRoutes } from './routes/achievements';
import { atelierRoutes } from './routes/atelier';
import { atlasRoutes } from './routes/atlas';
import { auctionRoutes } from './routes/auctions';
import { blasonRoutes } from './routes/blasons';
import { cardRoutes } from './routes/cards';
import { chargeRoutes } from './routes/charges';
import { circleRoutes } from './routes/circles';
import { completionRewardRoutes } from './routes/completion-rewards';
import { dictionaryRoutes } from './routes/dictionary';
import { friendRoutes } from './routes/friends';
import { geoRoutes } from './routes/geo';
import { challengeRoutes } from './routes/geo-challenges';
import { guestRoutes } from './routes/guest';
import { importStatusRoutes } from './routes/import-status';
import { marketRoutes } from './routes/market';
import { monumentRoutes } from './routes/monuments';
import { notificationRoutes } from './routes/notifications';
import { palmaresRoutes } from './routes/palmares';
import { palmaresArchiveRoutes } from './routes/palmares-archive';
import { playerRoutes } from './routes/players';
import { profileRoutes } from './routes/profile';
import { pushRoutes } from './routes/push';
import { questRoutes } from './routes/quests';
import { refRoutes } from './routes/ref';
import { referralRoutes } from './routes/referral';
import { secretRoutes } from './routes/secrets';
import { seoRoutes } from './routes/seo';
import { shopCheckoutRoutes, shopWebhookRoutes } from './routes/shop';
import { tableauRoutes } from './routes/tableaux';
import { ticketRoutes } from './routes/tickets';
import { tradeRoutes } from './routes/trades';
import { welcomeRoutes } from './routes/welcome';
import { wishlistRoutes } from './routes/wishlist';
import { stripePaymentProvider } from './services/stripe-payments';
import { webRoutes } from './static';

const isDev = env.NODE_ENV !== 'production';

const normalizeOrigin = (value: string): string => new URL(value).origin;

// Liste blanche stricte de production : l'origine du frontend déclarée par
// `FRONTEND_URL`, plus les origines explicitement listées dans `TRUSTED_ORIGINS`.
// Aucune autre origine n'obtient d'en-tête CORS.
const extraOrigins = env.TRUSTED_ORIGINS.split(',')
  .map((value) => value.trim())
  .filter(Boolean)
  .map(normalizeOrigin);

const productionOrigins = new Set<string>([
  ...(env.FRONTEND_URL ? [normalizeOrigin(env.FRONTEND_URL)] : []),
  ...extraOrigins,
]);

function buildPublicRoutes(provider: PaymentProvider) {
  return new Elysia({ prefix: '/api/v1' })
    .use(playerRoutes)
    .use(geoRoutes)
    .use(palmaresArchiveRoutes)
    .use(shopWebhookRoutes(provider));
}

/**
 * Les routes protégées sont réparties en trois groupes montés ensemble : un
 * seul enchaînement de trente `.use` dépasse la profondeur d'instanciation de
 * TypeScript depuis l'ajout des enchères (TS2589 sur le type de l'application).
 */
function buildCollectionRoutes() {
  return new Elysia()
    .use(refRoutes)
    .use(dictionaryRoutes)
    .use(guestRoutes)
    .use(ticketRoutes)
    .use(cardRoutes)
    .use(tableauRoutes)
    .use(atelierRoutes)
    .use(challengeRoutes)
    .use(circleRoutes)
    .use(marketRoutes)
    .use(auctionRoutes)
    .use(monumentRoutes);
}

function buildSocialRoutes() {
  return new Elysia()
    .use(chargeRoutes)
    .use(friendRoutes)
    .use(achievementRoutes)
    .use(secretRoutes)
    .use(profileRoutes)
    .use(accountRoutes)
    .use(notificationRoutes)
    .use(tradeRoutes)
    .use(palmaresRoutes)
    .use(pushRoutes);
}

function buildAccountRoutes(provider: PaymentProvider) {
  return (
    new Elysia()
      .use(referralRoutes)
      .use(questRoutes)
      .use(welcomeRoutes)
      .use(wishlistRoutes)
      .use(completionRewardRoutes)
      // Suivi d'import : la charge utile expose des erreurs brutes et un journal
      // qui peut contenir chemins, DSN et URL amont. Réservé aux sessions ouvertes.
      .use(importStatusRoutes)
      .use(shopCheckoutRoutes(provider))
      .use(atlasRoutes)
  );
}

function buildProtectedRoutes(provider: PaymentProvider) {
  return new Elysia({ prefix: '/api/v1' })
    .use(authPlugin)
    .use(buildCollectionRoutes())
    .use(buildSocialRoutes())
    .use(buildAccountRoutes(provider))
    .get('/me', ({ user, status }) => {
      if (!user) {
        return status(401, { code: 'UNAUTHORIZED', message: 'Non authentifié' });
      }
      return {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          pseudo: user.pseudo,
          currency: user.currency,
        },
      };
    });
}

export interface CreateAppOptions {
  // Répertoire du build SPA ; par défaut `WEB_DIST_DIR`.
  webDistDir?: string;
  // Force l'activation ou la désactivation du service du front.
  serveWeb?: boolean;
  // Racine des blasons ; par défaut BLASONS_DIR.
  blasonsDir?: string;
  // Seuil de compression sous lequel l'API ne compresse pas ; 1024 octets par défaut.
  compressionMinBytes?: number;
  // Prestataire de paiement injectable ; Stripe en production, faux en tests.
  paymentProvider?: PaymentProvider;
  // Réglages du limiteur `/api/v1` injectables pour les spécifications.
  rateLimit?: RateLimitOptions;
}

/**
 * Résout les budgets et proxies du limiteur. En `NODE_ENV=test`, les budgets
 * par défaut sont multipliés (les budgets injectés ne le sont jamais) ; hors
 * production, les appels in-process sans socket sont élargis pour ne pas
 * épuiser le quota partagé des spécifications `app.handle`.
 */
function resolveRateLimitConfig(option: RateLimitOptions | undefined) {
  const budgetsExplicit = option?.budgets !== undefined;
  const merged = { ...RATE_LIMIT_BUDGETS, ...(option?.budgets ?? {}) };
  const testFactor = env.NODE_ENV === 'test' ? TEST_RATE_LIMIT_MULTIPLIER : 1;
  const budgets = budgetsExplicit ? merged : scaleBudgets(merged, testFactor);
  return {
    windowMs: option?.windowMs ?? RATE_LIMIT_WINDOW_MS,
    budgets,
    trustedProxies: parseTrustedProxies(option?.trustedProxies ?? env.TRUSTED_PROXIES),
    maxEntries: option?.maxEntries ?? DEFAULT_MAX_ENTRIES,
    multiplyInProcess: !budgetsExplicit && env.NODE_ENV !== 'production' && env.NODE_ENV !== 'test',
  };
}

const isApiPath = (url: string): boolean => new URL(url).pathname.startsWith('/api/');

/**
 * Le handler Better Auth est monté par `.mount`, hors de la chaîne de hooks
 * Elysia : on force le même `X-Robots-Tag` sur ses réponses `/api/*`.
 */
function withNoIndexApi(pathHandler: (request: Request) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    const response = await pathHandler(request);
    if (!isApiPath(request.url)) return response;
    try {
      response.headers.set('x-robots-tag', 'noindex');
      return response;
    } catch {
      const headers = new Headers(response.headers);
      headers.set('x-robots-tag', 'noindex');
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }
  };
}

export function createApp(options: CreateAppOptions = {}) {
  const provider = options.paymentProvider ?? stripePaymentProvider;
  const authHandler = withNoIndexApi(auth.handler);
  const rateLimitConfig = resolveRateLimitConfig(options.rateLimit);
  const base = new Elysia()
    // Route inconnue : réponse JSON stable, y compris quand le plugin web n'est
    // pas monté (développement). Les autres codes d'erreur restent intacts.
    .onError(({ code, set }) => {
      if (code === 'NOT_FOUND') {
        set.status = 404;
        return { code: 'ROUTE_NOT_FOUND', message: 'Ressource introuvable.' };
      }
      return undefined;
    })
    // Les API restent explorables (Googlebot en a besoin pour rendre le SPA),
    // mais leurs réponses ne sont jamais des pages indexables.
    .onAfterHandle(({ request, set }) => {
      if (isApiPath(request.url)) {
        set.headers['x-robots-tag'] = 'noindex';
      }
    })
    .use(
      cors({
        // Obligatoire : Better Auth lit et écrit des cookies de session.
        credentials: true,
        // Reflète l'origine de la requête quand elle est autorisée. Pas de `*`
        // avec credentials (invalide). En dev, toute origine est reflétée pour
        // l'accès LAN par IP ; en production, seule la liste blanche passe.
        origin: (request) => {
          const origin = request.headers.get('origin');
          if (!origin) return true; // même origine ou pas d'en-tête (curl, healthcheck)
          if (isDev) return true;
          return productionOrigins.has(origin);
        },
      }),
    )
    // Compression des réponses JSON : montée avant les modules pour couvrir les
    // routes de santé, le 404 JSON et les plugins montés ensuite.
    .use(compressionPlugin({ minBytes: options.compressionMinBytes }))
    // Limiteur `/api/v1` monté après CORS (les en-têtes CORS restent posés sur
    // les 429) et avant les routes pour couvrir public, protégé et santé.
    .use(rateLimitPlugin(rateLimitConfig))
    .use(openapi({ path: '/api/docs' }))
    .get('/api/v1/health', () => ({ status: 'ok', service: 'hexamap-api' }))
    .get('/api/v1/health/db', async ({ set }) => {
      try {
        await sql`select 1`.execute(db);
        return { status: 'ok', database: 'up' };
      } catch {
        set.status = 503;
        return { status: 'error', database: 'down' };
      }
    })
    .use(buildPublicRoutes(provider))
    .use(buildProtectedRoutes(provider))
    // `robots.txt` et `sitemap.xml` avant tout service de fichiers : ce sont des
    // routes de contenu, jamais des fichiers de `WEB_DIST_DIR` (le build les
    // écraserait, et un fichier statique serait faux dès la première vitrine).
    .use(seoRoutes())
    // Assets statiques hors du préfixe /api/v1 : servis directement sur /blasons.
    .use(blasonRoutes(options.blasonsDir ?? env.BLASONS_DIR))
    .mount(authHandler);

  // Service du front : explicite via `SERVE_WEB`, ou automatique en production.
  const serveWeb = options.serveWeb ?? (env.SERVE_WEB === 'true' || env.NODE_ENV === 'production');
  if (!serveWeb) return base;

  const webDistDir = resolve(options.webDistDir ?? env.WEB_DIST_DIR);
  console.log(`[hexamap] Assets web servis depuis ${webDistDir}`);
  return base.use(webRoutes(webDistDir, authHandler));
}

export const app = createApp();

export type App = typeof app;
