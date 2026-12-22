import { z } from 'zod';
import { parseTrustedProxies } from './lib/rate-limit';

// Transport de courriel : la **même** définition de champs sert au schéma de
// démarrage (`env`) et à la relecture à l'appel (`readMailEnv`) consommée par
// `lib/mailer.ts`. Les specs et l'exploitant modifient ces variables à chaud
// après le démarrage : le mailer ne doit donc jamais lire un instantané figé.
const mailEnvFields = {
  // `MAIL_OUTBOX_DIR` écrit chaque message dans un fichier JSON sans réseau :
  // réservé au développement et aux tests, et ignoré quand
  // `NODE_ENV=production`. En production, renseigner `RESEND_API_KEY` et
  // `MAIL_FROM` (les deux doivent être non vides) pour un envoi réel via Resend.
  MAIL_OUTBOX_DIR: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().optional(),
} as const;

const mailEnvSchema = z.object(mailEnvFields);

// Signalements joueurs : création d'issues GitHub. Comme le transport de
// courriel, la configuration est relue à l'appel par `readGithubEnv()` : poser
// ou retirer `GITHUB_TOKEN` à chaud suffit à ouvrir ou fermer la route (503).
const githubEnvFields = {
  GITHUB_TOKEN: z.string().optional(),
  GITHUB_REPO: z.string().optional(),
} as const;

const githubEnvSchema = z.object(githubEnvFields);

/**
 * Valide `TRUSTED_PROXIES` en production : liste non vide, entrées comprises par
 * les deux parseurs (Better Auth et `parseTrustedProxies`) et aucun préfixe /0.
 * Hors production, aucune contrainte (dev, tests).
 */
function refineTrustedProxies(
  nodeEnv: 'development' | 'test' | 'production',
  raw: string,
  ctx: z.RefinementCtx,
): void {
  if (nodeEnv !== 'production') return;

  // Découper d'abord : `","` ou `" , , "` ne produit aucune entrée non vide et
  // doit donc être traité comme une valeur absente, pas comme une liste vide
  // banale.
  const entries = raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (entries.length === 0) {
    ctx.addIssue({
      code: 'custom',
      path: ['TRUSTED_PROXIES'],
      message:
        'TRUSTED_PROXIES est obligatoire en production : sans elle, aucune adresse IP cliente n’est résolue derrière un mandataire et tout le trafic partage un unique seau de rate limiting par chemin. Renseignez l’adresse ou le CIDR du reverse proxy (ex. 172.18.0.0/16).',
    });
    return;
  }

  // Better Auth ignore silencieusement `[::1]` et `fe80::1%eth0`, que
  // `parseTrustedProxies` normalise : les refuser ici aligne les deux parseurs
  // sur les entrées réalistes, sans prétendre à une équivalence absolue.
  const hasIncompatibleEntry = entries.some((entry) =>
    ['[', ']', '%'].some((character) => entry.includes(character)),
  );
  const parsedProxies = parseTrustedProxies(entries);
  if (hasIncompatibleEntry || parsedProxies.length !== entries.length) {
    ctx.addIssue({
      code: 'custom',
      path: ['TRUSTED_PROXIES'],
      message:
        'TRUSTED_PROXIES contient une adresse ou un CIDR invalide : attendu des adresses IPv4/IPv6 ou des CIDR séparés par des virgules, sans crochets ni zone IPv6 (ex. 172.18.0.0/16, 10.0.0.5).',
    });
    return;
  }

  // Un préfixe /0 (`0.0.0.0/0`, `::/0`) fait croire tout client : il pourrait
  // alors forger `X-Forwarded-For` et contourner le rate limiting par IP.
  if (parsedProxies.some((proxy) => proxy.prefix === 0)) {
    ctx.addIssue({
      code: 'custom',
      path: ['TRUSTED_PROXIES'],
      message:
        'TRUSTED_PROXIES ne doit pas contenir de préfixe /0 en production (ex. `0.0.0.0/0` ou `::/0`) : il ferait confiance à tous les clients et permettrait de forger `X-Forwarded-For`. Renseignez le CIDR restreint de la bordure (ex. 172.18.0.0/16).',
    });
  }
}

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.string().min(1),
    APP_URL: z.url(),
    BETTER_AUTH_URL: z.url(),
    BETTER_AUTH_SECRET: z.string().min(32),
    // Origine unique du frontend autorisée en production (liste blanche CORS et
    // origines de confiance Better Auth). Obligatoire en production.
    FRONTEND_URL: z.url().optional(),
    // Origines supplémentaires autorisées (CORS + Better Auth), séparées par des virgules.
    TRUSTED_ORIGINS: z.string().default(''),
    // Origine publique **canonique** : `robots.txt` et `sitemap.xml` la lisent,
    // et c'est elle que la bordure HTTP doit servir (les variantes `www` et IP
    // redirigent vers elle, sinon deux origines se disputent la même page).
    // Facultative : le défaut est l'origine d'`APP_URL`, jamais `localhost` en
    // production. Normalisée en origine nue — ni barre finale, ni chemin — juste
    // après la validation.
    PUBLIC_ORIGIN: z.url().optional(),
    // Jeton de vérification Google Search Console. Facultatif : défini, il est
    // injecté en `<meta name="google-site-verification">` dans le HTML servi par
    // le repli SPA ; absent, aucune balise n'est posée.
    GOOGLE_SITE_VERIFICATION: z.string().optional(),
    // Jeton Bing Webmaster Tools, injecté en `<meta name="msvalidate.01">`.
    // Même règle : facultatif, absent, rien.
    BING_SITE_VERIFICATION: z.string().optional(),
    // Adresses ou CIDR (IPv4/IPv6, séparés par des virgules) des mandataires de
    // confiance pour la résolution de l'IP cliente : Better Auth (`auth.ts`) et
    // le limiteur applicatif `/api/v1` (`middleware/rate-limit.ts`) partagent la
    // même sémantique. **Obligatoire en production** (refusée vide ou invalide
    // par le schéma) : sans elle, aucun en-tête `X-Forwarded-For` n'est cru et
    // tout le trafic derrière un mandataire partage un unique seau de rate
    // limiting par chemin. Derrière Traefik, Dokploy ou Caddy, renseigner le
    // CIDR de la bordure qui transmet `X-Forwarded-For` (ex.
    // `172.18.0.0/16`). Vide par défaut hors production : l'IP de socket fait
    // foi.
    TRUSTED_PROXIES: z.string().default(''),
    // Cookies `Secure` : forcés en production, désactivables uniquement pour les
    // bancs de test servis en HTTP simple (jamais en production réelle).
    AUTH_COOKIE_SECURE: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
    // Répertoire des blasons SVG (volume Docker `blasons`), produits hors ligne.
    BLASONS_DIR: z.string().default('/data/blasons'),
    // Répertoire contenant le front construit (`dist` de Vite), servi par l'API.
    WEB_DIST_DIR: z.string().default('./public'),
    // Interrupteur explicite : autorise l'API à servir le front hors production.
    // En production, le service est toujours actif.
    SERVE_WEB: z.enum(['true', 'false']).optional(),
    // Boutique : toutes optionnelles, une valeur vide ferme la boutique (503).
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    STRIPE_PRICE_PACK_500: z.string().optional(),
    STRIPE_PRICE_PACK_1200: z.string().optional(),
    STRIPE_PRICE_PACK_2500: z.string().optional(),
    STRIPE_PRICE_PACK_6000: z.string().optional(),
    // Consentement aux CGV au paiement. Désactivé par défaut : Stripe refuse
    // `terms_of_service: 'required'` tant qu'aucune URL de CGV n'est configurée
    // dans le Dashboard (Settings → Business → Public details). Un checkout
    // cassé est pire qu'une case absente : l'interrupteur s'allume une fois
    // l'URL en place.
    SHOP_REQUIRE_TOS_CONSENT: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
    // Fermeture de compte : **ouverte par défaut** depuis que les pages légales
    // sont publiées. L'interrupteur demeure une
    // échappatoire d'exploitation : le poser à `false` referme la suppression
    // (`capabilities.deletion` vaut `false`, la route répond `503
    // ACCOUNT_DELETION_DISABLED`), sans migration et sans retirer les pages
    // légales. La variable est relue à chaque appel, donc rien n'est figé au
    // démarrage.
    // Le défaut est posé **avant** la transformation : `.default()` reçoit la
    // valeur d'entrée (`'true'`), et c'est `.transform()` qui produit le booléen.
    ACCOUNT_DELETION_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    // Transport de courriel : au moins une des deux voies ci-dessous doit être
    // renseignée pour que la vérification d'adresse et la réinitialisation du
    // mot de passe soient disponibles (sans transport, les routes répondent 503).
    ...mailEnvFields,
    // Signalements joueurs : jeton et dépôt GitHub cible (facultatifs, lus à l'appel).
    ...githubEnvFields,
    // La Sonnette — notifications poussées du navigateur. Les deux clés forment une
    // paire VAPID : générée **une fois** par
    // l'exploitant avec `bun run --cwd apps/api vapid:generate`, puis déposée dans
    // le magasin de secrets du déploiement. Jamais en base, jamais dans le dépôt.
    // Paire absente ou incomplète : la sonnette est éteinte proprement (les routes
    // répondent un code nommé), le démarrage n'échoue pas. La lecture effective se
    // fait à l'appel, dans `lib/vapid.ts`.
    VAPID_PUBLIC_KEY: z.string().optional(),
    VAPID_PRIVATE_KEY: z.string().optional(),
    // Identité de contact VAPID, au format `mailto:` ou URL. Facultative.
    VAPID_SUBJECT: z.string().optional(),
    // Période du battement de l'ordonnanceur, en millisecondes. 60 s par contrat.
    PUSH_SWEEP_INTERVAL_MS: z.coerce.number().int().positive().default(60_000),
  })
  .superRefine((value, ctx) => {
    // La valeur d'exemple de `.env.example` ne doit jamais servir de secret :
    // `min(32)` la refuserait si elle était courte, mais un opérateur pourrait
    // l'allonger. Le motif couvre toutes les répétitions de `change-me`, quelle
    // que soit leur longueur.
    if (/^change-me(-change-me)*$/.test(value.BETTER_AUTH_SECRET)) {
      ctx.addIssue({
        code: 'custom',
        path: ['BETTER_AUTH_SECRET'],
        message:
          'BETTER_AUTH_SECRET ne peut pas être la valeur d’exemple « change-me » : générez un secret aléatoire d’au moins 32 octets, par exemple avec `openssl rand -base64 48`.',
      });
    }

    if (value.NODE_ENV === 'production' && !value.FRONTEND_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['FRONTEND_URL'],
        message:
          'FRONTEND_URL est obligatoire en production : elle définit la seule origine autorisée par CORS.',
      });
    }

    // En production réelle, un cookie de session non `Secure` circule en clair.
    // La dérogation n'existe que pour un banc servi en HTTP simple.
    if (value.NODE_ENV === 'production' && value.AUTH_COOKIE_SECURE === false) {
      ctx.addIssue({
        code: 'custom',
        path: ['AUTH_COOKIE_SECURE'],
        message:
          'AUTH_COOKIE_SECURE=false est interdit en production : les cookies de session doivent porter l’attribut Secure. Cette dérogation est réservée aux bancs de test en HTTP.',
      });
    }

    refineTrustedProxies(value.NODE_ENV, value.TRUSTED_PROXIES, ctx);
  });

/**
 * Valide un environnement donné avec le schéma de démarrage. Exposé pour que
 * les spécifications éprouvent le schéma sans réimporter le module dans un
 * sous-processus.
 */
export function parseEnv(input: NodeJS.ProcessEnv) {
  return envSchema.parse(input);
}

const parsed = parseEnv(process.env);

/**
 * L'origine publique, dérivée d'`APP_URL` quand elle n'est pas déclarée.
 * `docker-compose.prod.yml` la pose explicitement, mais un déploiement qui
 * l'oublie annonce désormais l'origine réelle du serveur et non `localhost`.
 */
export const env = {
  ...parsed,
  PUBLIC_ORIGIN: new URL(parsed.PUBLIC_ORIGIN ?? parsed.APP_URL).origin,
};

export type Env = typeof env;

export type MailEnv = z.infer<typeof mailEnvSchema>;

/**
 * Relit et valide les variables de transport de courriel depuis
 * `process.env` à l'appel (jamais depuis l'instantané `env` du démarrage).
 * Tous les champs étant facultatifs, la validation ne lève pas : un transport
 * absent ou incomplet se traduit simplement par des champs `undefined`.
 */
export function readMailEnv(): MailEnv {
  return mailEnvSchema.parse(process.env);
}

export interface GithubEnv {
  token: string;
  repo: string;
}

const DEFAULT_GITHUB_REPO = 'Raumain/hexamap';

/**
 * Relit la configuration GitHub depuis `process.env` à l'appel. Rend `null`
 * quand `GITHUB_TOKEN` est absent ou vide : la route de signalement répond
 * alors `503 FEEDBACK_UNAVAILABLE`. `GITHUB_REPO` vaut `Raumain/hexamap` par
 * défaut (format `owner/repo`).
 */
export function readGithubEnv(): GithubEnv | null {
  const { GITHUB_TOKEN, GITHUB_REPO } = githubEnvSchema.parse(process.env);
  const token = GITHUB_TOKEN?.trim();
  if (!token) return null;
  const repo = GITHUB_REPO?.trim() || DEFAULT_GITHUB_REPO;
  return { token, repo };
}
