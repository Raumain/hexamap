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
  DEV_ORIGIN_PATTERNS,
  isOriginAllowed,
  normalizeOrigin,
  parseOriginPatterns,
} from './lib/origins';
import {
  DEFAULT_MAX_ENTRIES,
  parseTrustedProxies,
  RATE_LIMIT_BUDGETS,
  RATE_LIMIT_WINDOW_MS,
  type RateLimitOptions,
  scaleBudgets,
  TEST_RATE_LIMIT_MULTIPLIER,
} from './lib/rate-limit';
import { applySecurityHeaders, withSecurityHeaders } from './lib/security-headers';
import { unauthorized } from './lib/unauthorized';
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
import { feedbackImageRoutes, feedbackRoutes } from './routes/feedback';
import { friendRoutes } from './routes/friends';
import { geoRoutes } from './routes/geo';
import { challengeRoutes } from './routes/geo-challenges';
import { guestRoutes } from './routes/guest';
import { marketRoutes } from './routes/market';
import { monumentRoutes } from './routes/monuments';
import { notificationRoutes } from './routes/notifications';
import { type OgRoutesOptions, ogRoutes } from './routes/og';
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
import { shareRoutes } from './routes/share';
import { shopCheckoutRoutes, shopWebhookRoutes } from './routes/shop';
import { tableauRoutes } from './routes/tableaux';
import { ticketRoutes } from './routes/tickets';
import { tradeRoutes } from './routes/trades';
import { welcomeRoutes } from './routes/welcome';
import { wishlistRoutes } from './routes/wishlist';
import { stripePaymentProvider } from './services/stripe-payments';
import { webRoutes } from './static';

function buildPublicRoutes(provider: PaymentProvider, ogOptions: OgRoutesOptions) {
  return new Elysia({ prefix: '/api/v1' })
    .use(playerRoutes)
    .use(geoRoutes)
    .use(palmaresArchiveRoutes)
    .use(shopWebhookRoutes(provider))
    .use(shareRoutes)
    .use(ogRoutes(ogOptions))
    .use(feedbackImageRoutes({ production: ogOptions.production }));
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

function buildSocialRoutes(feedbackFetch: typeof fetch) {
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
    .use(pushRoutes)
    .use(feedbackRoutes({ fetchImpl: feedbackFetch }));
}

function buildAccountRoutes(provider: PaymentProvider) {
  return new Elysia()
    .use(referralRoutes)
    .use(questRoutes)
    .use(welcomeRoutes)
    .use(wishlistRoutes)
    .use(completionRewardRoutes)
    .use(shopCheckoutRoutes(provider))
    .use(atlasRoutes);
}

function buildProtectedRoutes(provider: PaymentProvider, feedbackFetch: typeof fetch) {
  return new Elysia({ prefix: '/api/v1' })
    .use(authPlugin)
    .use(buildCollectionRoutes())
    .use(buildSocialRoutes(feedbackFetch))
    .use(buildAccountRoutes(provider))
    .get('/me', ({ user, status }) => {
      if (!user) {
        return status(401, unauthorized);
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
  // Surcharge du mode production pour les spécifications ; par défaut
  // `env.NODE_ENV === 'production'`.
  production?: boolean;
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
  // Appel GitHub injectable pour le signalement ; `globalThis.fetch` par défaut.
  feedbackFetch?: typeof fetch;
  // Liste blanche CORS injectable pour les spécifications ; par défaut
  // `FRONTEND_URL` et `TRUSTED_ORIGINS`. Les motifs à wildcard ne servent
  // qu'en développement.
  corsOrigins?: readonly string[];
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

const isDocsPath = (url: string): boolean => {
  const { pathname } = new URL(url);
  return pathname === '/api/docs' || pathname === '/api/docs/json';
};

/**
 * Le handler Better Auth est monté par `.mount`, hors de la chaîne de hooks
 * Elysia : on applique ses en-têtes de sécurité et le même `X-Robots-Tag` sur
 * ses réponses `/api/*`. En production, le montage `ALL /*` capterait les
 * routes `/api/docs` désactivées : on rend explicitement le 404 JSON stable.
 */
function withAuthSecurityHeaders(
  pathHandler: (request: Request) => Promise<Response>,
  production: boolean,
) {
  return async (request: Request): Promise<Response> => {
    const hiddenDocs = production && isDocsPath(request.url);
    const response = hiddenDocs
      ? Response.json(
          { code: 'ROUTE_NOT_FOUND', message: 'Ressource introuvable.' },
          { status: 404 },
        )
      : await pathHandler(request);
    const secured = withSecurityHeaders(response, request, { production });
    if (!isApiPath(request.url)) return secured;
    try {
      secured.headers.set('x-robots-tag', 'noindex');
      return secured;
    } catch {
      const headers = new Headers(secured.headers);
      headers.set('x-robots-tag', 'noindex');
      return new Response(secured.body, {
        status: secured.status,
        statusText: secured.statusText,
        headers,
      });
    }
  };
}

export function createApp(options: CreateAppOptions = {}) {
  const isProduction = options.production ?? env.NODE_ENV === 'production';
  const provider = options.paymentProvider ?? stripePaymentProvider;
  const feedbackFetch = options.feedbackFetch ?? globalThis.fetch;
  const authHandler = withAuthSecurityHeaders(auth.handler, isProduction);
  const rateLimitConfig = resolveRateLimitConfig(options.rateLimit);
  // Liste blanche configurée : `FRONTEND_URL` et `TRUSTED_ORIGINS` (ou la
  // surcharge des spécifications). Les origines exactes sont normalisées ; les
  // motifs à wildcard sont conservés bruts.
  const configuredOrigins =
    options.corsOrigins !== undefined
      ? parseOriginPatterns(options.corsOrigins.join(','))
      : [
          ...(env.FRONTEND_URL ? [normalizeOrigin(env.FRONTEND_URL)] : []),
          ...parseOriginPatterns(env.TRUSTED_ORIGINS),
        ];
  // En production, seules les origines exactes sont acceptées : aucun motif
  // wildcard n'obtient d'en-tête CORS avec credentials.
  const exactOrigins = new Set(configuredOrigins.filter((origin) => !origin.includes('*')));
  // En développement, les motifs configurés et les motifs LAN par défaut
  // complètent la liste blanche exacte.
  const devPatterns = isProduction
    ? []
    : [...configuredOrigins.filter((origin) => origin.includes('*')), ...DEV_ORIGIN_PATTERNS];
  const base = new Elysia()
    // En-têtes de sécurité globaux : posés avant les modules pour couvrir
    // toutes les routes Elysia, y compris les réponses brutes.
    .onBeforeHandle({ as: 'global' }, ({ request, set }) => {
      applySecurityHeaders(set.headers, request, { production: isProduction });
    })
    // Route inconnue : réponse JSON stable, y compris quand le plugin web n'est
    // pas monté (développement). Les autres codes d'erreur restent intacts.
    .onError(({ code, request, set }) => {
      applySecurityHeaders(set.headers, request, { production: isProduction });
      if (isApiPath(request.url)) {
        set.headers['x-robots-tag'] = 'noindex';
      }
      if (code === 'NOT_FOUND') {
        set.status = 404;
        return { code: 'ROUTE_NOT_FOUND', message: 'Ressource introuvable.' };
      }
      return undefined;
    })
    // Les API restent explorables (Googlebot en a besoin pour rendre le SPA),
    // mais leurs réponses ne sont jamais des pages indexables.
    .onAfterHandle(({ request, set }) => {
      applySecurityHeaders(set.headers, request, { production: isProduction });
      if (isApiPath(request.url)) {
        set.headers['x-robots-tag'] = 'noindex';
      }
    })
    .use(
      cors({
        // Obligatoire : Better Auth lit et écrit des cookies de session.
        credentials: true,
        // Reflète l'origine de la requête uniquement quand elle est autorisée.
        // Pas de `*` avec credentials (invalide). En dev, la liste blanche et
        // les motifs explicites (configurés + LAN) passent ; en production,
        // seules les origines exactes de la liste blanche sont acceptées.
        origin: (request) => {
          const origin = request.headers.get('origin');
          // Sans en-tête Origin (curl, healthcheck), aucune origine n'est
          // accordée : renvoyer `true` ferait émettre `*` avec credentials.
          if (!origin) return false;
          if (isProduction) return exactOrigins.has(origin);
          return isOriginAllowed(origin, exactOrigins, devPatterns);
        },
      }),
    )
    // Compression des réponses JSON : montée avant les modules pour couvrir les
    // routes de santé, le 404 JSON et les plugins montés ensuite.
    .use(compressionPlugin({ minBytes: options.compressionMinBytes }))
    // Limiteur `/api/v1` monté après CORS (les en-têtes CORS restent posés sur
    // les 429) et avant les routes pour couvrir public, protégé et santé.
    .use(rateLimitPlugin(rateLimitConfig))
    .use(openapi({ path: '/api/docs', enabled: !isProduction }))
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
    .use(
      buildPublicRoutes(provider, {
        blasonsDir: options.blasonsDir ?? env.BLASONS_DIR,
        production: isProduction,
      }),
    )
    .use(buildProtectedRoutes(provider, feedbackFetch))
    // `robots.txt` et `sitemap.xml` avant tout service de fichiers : ce sont des
    // routes de contenu, jamais des fichiers de `WEB_DIST_DIR` (le build les
    // écraserait, et un fichier statique serait faux dès la première vitrine).
    .use(seoRoutes())
    // Assets statiques hors du préfixe /api/v1 : servis directement sur /blasons.
    .use(blasonRoutes(options.blasonsDir ?? env.BLASONS_DIR, isProduction))
    .mount(authHandler);

  // Service du front : explicite via `SERVE_WEB`, ou automatique en production.
  const serveWeb = options.serveWeb ?? (env.SERVE_WEB === 'true' || isProduction);
  if (!serveWeb) return base;

  const webDistDir = resolve(options.webDistDir ?? env.WEB_DIST_DIR);
  console.log(`[hexamap] Assets web servis depuis ${webDistDir}`);
  return base.use(webRoutes(webDistDir, authHandler, isProduction));
}

export const app = createApp();

export type App = typeof app;
