import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  isClientRoute,
  PALMARES_ARCHIVES_PATH,
  palmaresArchiveUnavailableMeta,
  type SeoPageMeta,
  SHARE_CARD_PATH_PREFIX,
  shareCardUnavailableMeta,
} from '@hexamap/shared';
import { Elysia } from 'elysia';
import { env } from './env';
import {
  appendVary,
  COMPRESSION_MIN_BYTES,
  compressBytes,
  isCompressibleType,
  negotiateEncoding,
} from './lib/compression';
import { cachedCompression, compressionCacheKey } from './lib/compression-cache';
import { applySecurityHeaders, securityHeaders } from './lib/security-headers';
import {
  injectSeoBody,
  resolveArchiveSeo,
  resolvePlayerSeoPage,
  resolveSeoBody,
  resolveSeoCollectionItems,
  resolveShareCardSeo,
} from './lib/seo-body-loader';
import { injectSeoHead, type SeoCollectionItem } from './lib/seo-html';
import { resolveGeoSeoPage } from './services/geo-seo';

const HTML_TYPE = 'text/html; charset=utf-8';

// Types MIME des fichiers produits par le build Vite. Une extension absente de
// cette table est refusée par la garde de forme : seuls les chemins sans
// extension relèvent du routage SPA.
const CONTENT_TYPES: Record<string, string> = {
  html: HTML_TYPE,
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  map: 'application/json; charset=utf-8',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  ico: 'image/x-icon',
  woff2: 'font/woff2',
  woff: 'font/woff',
  txt: 'text/plain; charset=utf-8',
  webmanifest: 'application/manifest+json',
};

const notFound = {
  code: 'ROUTE_NOT_FOUND',
  message: 'Ressource introuvable.',
};

// Un client HTTP normalise `%2e%2e` avant d'envoyer la requête : une tentative
// `/assets/%2e%2e/%2e%2e/etc/passwd` arrive ici sous la forme `/etc/passwd`.
// Ces racines système ne sont jamais des routes clientes : refus explicite.
const SYSTEM_ROOTS = new Set([
  'bin',
  'boot',
  'dev',
  'etc',
  // `home` n'y figure pas : `/home` est une route cliente (la vitrine publique),
  // et la garde plus bas vérifie déjà que le chemin résolu reste sous `root`.
  'media',
  'mnt',
  'opt',
  'proc',
  'root',
  'sbin',
  'srv',
  'sys',
  'tmp',
  'usr',
  'var',
]);

const extensionOf = (relative: string): string => {
  const lastSegment = relative.slice(relative.lastIndexOf('/') + 1);
  const dotIndex = lastSegment.lastIndexOf('.');
  return dotIndex > 0 ? lastSegment.slice(dotIndex + 1).toLowerCase() : '';
};

// Le corps du repli SPA dépend du chemin : titre, canonique, Open Graph et
// JSON-LD sont injectés par page. L'ETag doit donc porter le chemin, sinon deux
// pages partageraient un validateur et un `If-None-Match` servirait A pour B.
// Il porte en plus l'empreinte du document : depuis que le corps de page est
// composé depuis la base (pages géographiques, chronique), taille et mtime de
// `index.html` restent identiques alors que le HTML change. Sans cette
// empreinte, une revalidation répondrait 304 sur un corps périmé.
const spaFallbackEtag = (
  size: number,
  lastModified: number,
  pathname: string,
  bodyHash: string,
): string => `W/"${size}-${lastModified}-${Bun.hash(pathname).toString(36)}-${bodyHash}"`;

// Les assets versionnés du build sont immuables ; `index.html` ne doit jamais
// être mis en cache ; le reste est revalidé à chaque requête. Un service worker
// suit la même règle que l'index : mis en cache, un déploiement ne serait pas
// pris en compte immédiatement.
const cacheControlFor = (relative: string): string => {
  if (relative === '' || relative === 'index.html') return 'no-cache';
  if (relative === 'sw.js' || relative === 'service-worker.js') return 'no-cache';
  if (relative.startsWith('assets/')) return 'public, max-age=31536000, immutable';
  return 'public, max-age=0, must-revalidate';
};

type FetchHandler = (request: Request) => Response | Promise<Response>;

type ServedFile = ReturnType<typeof Bun.file>;

type RequestHeaders = Record<string, string | undefined>;

// `Vary` déjà posé par un autre greffon (le CORS) : seule une valeur textuelle
// est exploitable, toute autre forme est ignorée.
const varyString = (value: unknown): string | null => (typeof value === 'string' ? value : null);

const isAuthPath = (relative: string): boolean =>
  relative === 'api/auth' || relative.startsWith('api/auth/');

const isApiPath = (relative: string): boolean =>
  relative === 'api' || relative.startsWith('api/') || relative.startsWith('blasons/');

// Même garde que `routes/blasons.ts` : refus de `..`, backslash, chemin
// absolu, segment vide ou `.`. La racine du site (`''`) reste valide et
// désigne `index.html`. Une extension explicite hors liste blanche est
// refusée : seuls les chemins sans extension relèvent du routage SPA.
const isForbiddenPath = (relative: string, segments: string[], extension: string): boolean => {
  if (relative === '') {
    return false;
  }
  // Un identifiant absent (`/partage/carte/`) ou un chemin `/players/...` mal
  // formé (barre finale, segment vide) garde sa coquille 404 `noindex` décidée
  // par le plan de routage SPA : le segment vide ne relève pas de la garde
  // générique des chemins.
  if (relative === 'partage/carte/') {
    return false;
  }
  const emptySegmentOwnedBySpaPlan = relative.startsWith('players/');
  return (
    relative.includes('..') ||
    relative.includes('\\') ||
    relative.startsWith('/') ||
    (!emptySegmentOwnedBySpaPlan && segments.includes('')) ||
    segments.includes('.') ||
    SYSTEM_ROOTS.has(segments[0] ?? '') ||
    (extension !== '' && CONTENT_TYPES[extension] === undefined)
  );
};

// Rend `null` quand le chemin résolu sort de `root` : une remontée `..` résiduelle
// ne doit jamais atteindre un fichier du système.
const safeResolve = (root: string, relative: string): string | null => {
  const absolute = resolve(root, relative);
  if (absolute !== root && !absolute.startsWith(`${root}/`)) {
    return null;
  }
  return absolute;
};

type ExplicitAssetArgs = {
  absolute: string;
  relative: string;
  isRoot: boolean;
  extension: string;
  headers: RequestHeaders;
  method: string;
  currentVary: unknown;
  request: Request;
  production: boolean;
};

type AssetResult =
  | { kind: 'response'; response: Response }
  | { kind: 'stream'; file: ServedFile; contentType: string; etag: string; vary: string }
  | { kind: 'notFound' }
  | { kind: 'missing' };

/*
 * Sert un fichier de la liste blanche qui existe réellement : validateur faible,
 * 304, négociation d'encodage, puis soit une Response complète (compressée),
 * soit les en-têtes que l'appelant pose sur le flux rendu.
 */
function serveFoundAsset(
  args: ExplicitAssetArgs,
  contentType: string,
  file: ServedFile,
): AssetResult {
  // Validateur faible : identité, gzip et br sont trois représentations
  // sémantiquement équivalentes de la même ressource. Un validateur fort
  // ne désignerait qu'une seule d'entre elles.
  const etag = `W/"${file.size}-${file.lastModified}"`;
  const vary = appendVary(varyString(args.currentVary), 'accept-encoding');
  // Un asset HTML explicite doit porter les hashes de ses scripts inline ;
  // les autres types se contentent de la CSP de base.
  const html = contentType === HTML_TYPE ? readFileSync(args.absolute, 'utf8') : undefined;
  const security = securityHeaders(args.request, { html, production: args.production });

  if (args.headers['if-none-match'] === etag) {
    return {
      kind: 'response',
      response: new Response(null, {
        status: 304,
        headers: { ...security, ETag: etag, Vary: vary },
      }),
    };
  }

  // Une réponse HEAD n'a pas de corps : rien à encoder. La branche
  // compressée retourne AVANT toute écriture dans `set.headers`, sinon
  // Elysia fusionnerait la longueur non compressée par-dessus.
  const encoding =
    args.method === 'HEAD' ? null : negotiateEncoding(args.headers['accept-encoding'] ?? null);

  const stream: AssetResult = { kind: 'stream', file, contentType, etag, vary };
  if (encoding === null || !isCompressibleType(contentType)) {
    return stream;
  }
  if (file.size < COMPRESSION_MIN_BYTES) {
    return stream;
  }

  // CORS reflète l'origine et pose `Vary: Origin` dans son propre
  // onAfterHandle, qui n'atteint pas une Response construite ici : la
  // dimension est réintégrée explicitement, sans quoi un cache partagé
  // servirait la variante d'une origine à une autre.
  const varyWithOrigin = appendVary(varyString(args.currentVary), 'origin');
  const compressedVary = appendVary(varyWithOrigin, 'accept-encoding');

  const body = cachedCompression(
    compressionCacheKey(args.absolute, file.size, file.lastModified, encoding),
    () => compressBytes(new Uint8Array(readFileSync(args.absolute)), encoding),
  );

  return {
    kind: 'response',
    response: new Response(body, {
      status: 200,
      headers: {
        ...security,
        'Content-Type': contentType,
        'Cache-Control': cacheControlFor(args.relative),
        ETag: etag,
        'Content-Encoding': encoding,
        Vary: compressedVary,
        'Content-Length': String(body.byteLength),
      },
    }),
  };
}

/*
 * CHEMIN EXPLICITE : seule une extension de la liste blanche est servie, et
 * seulement si le fichier existe réellement sous `root`.
 */
async function serveExplicitAsset(args: ExplicitAssetArgs): Promise<AssetResult> {
  const contentType = CONTENT_TYPES[args.extension];
  if (args.isRoot || contentType === undefined) {
    return { kind: 'missing' };
  }

  const file = Bun.file(args.absolute);
  if (!(await file.exists())) {
    // Une extension de la liste blanche désigne un fichier réel : si le fichier
    // n'existe pas, la ressource est absente. Le repli SPA ne doit jamais la
    // couvrir — un chunk périmé répondrait 200 en `text/html`, et le navigateur
    // échouerait sur `Unexpected token '<'`.
    return { kind: 'notFound' };
  }

  return serveFoundAsset(args, contentType, file);
}

type SpaRoutePlan = {
  status: 200 | 404;
  /** `undefined` : résolution par défaut ; `null` : forcer `noindex` sans canonique. */
  page?: SeoPageMeta | null;
  /** `undefined` : `resolveSeoBody` ; `null` : aucun corps prérendu. */
  body?: string | null;
};

async function resolveShareRoutePlan(pathname: string): Promise<SpaRoutePlan | null> {
  if (!pathname.startsWith(SHARE_CARD_PATH_PREFIX)) return null;
  const shared = await resolveShareCardSeo(pathname);
  if (shared.kind === 'found') {
    return { status: 200, page: shared.page, body: shared.bodyHtml };
  }
  if (shared.kind === 'not-found') {
    return { status: 404, page: shareCardUnavailableMeta(), body: null };
  }
  return { status: 200, page: shareCardUnavailableMeta(), body: null };
}

/*
 * Décide du statut et du prérendu d'un chemin SPA : les routes clientes valides
 * restent en 200, tandis qu'une URL inconnue, un code géographique invalide ou
 * une archive non réglée sont désormais de vrais 404 (avec la coquille HTML en
 * `noindex` pour que le navigateur affiche la page introuvable).
 */
// Forme d'un identifiant de joueur : Better Auth génère 32 caractères
// alphanumériques et les fixtures de specs utilisent des ids à tirets
// (`<prefix>-showcase`), tous couverts par `[A-Za-z0-9_-]` sur 8 à 64
// caractères. Un segment plus court ou porteur d'un autre caractère
// (`/players/abc`) est une URL malformée, pas une vitrine.
const PLAYER_SHOWCASE_PATH = /^\/players\/[A-Za-z0-9_-]{8,64}$/;

async function resolveSpaRoutePlan(pathname: string): Promise<SpaRoutePlan> {
  if (pathname === '/players' || pathname.startsWith('/players/')) {
    // C28 : seule la route déclarée `/players/:id` dont l'identifiant a une
    // forme valide a le comportement de vitrine. Une vitrine publique est
    // prérendue en 200 ; une vitrine privée ou inconnue reste volontairement en
    // 200 `noindex` sans corps ni canonique pour ne pas révéler l'existence du
    // compte.
    if (PLAYER_SHOWCASE_PATH.test(pathname)) {
      return { status: 200 };
    }
    // C29 : `/players` exact (sans identifiant), la barre finale, le segment
    // vide, un chemin à plusieurs segments ou un identifiant malformé ne sont
    // pas des routes déclarées : 404 strict avec la coquille SPA `noindex`,
    // sans canonique.
    return { status: 404, page: null, body: null };
  }

  const sharedPlan = await resolveShareRoutePlan(pathname);
  if (sharedPlan !== null) return sharedPlan;

  const geo = await resolveGeoSeoPage(pathname);
  if (geo.kind === 'found') return { status: 200, page: geo.page };
  if (geo.kind === 'not-found') return { status: 404, page: null, body: null };
  if (geo.kind === 'unavailable') return { status: 200, page: null, body: null };

  if (pathname.startsWith(`${PALMARES_ARCHIVES_PATH}/`)) {
    const archive = await resolveArchiveSeo(pathname);
    if (archive.kind === 'found') {
      return { status: 200, page: archive.page, body: archive.bodyHtml };
    }
    if (archive.kind === 'not-found') {
      return { status: 404, page: palmaresArchiveUnavailableMeta(), body: null };
    }
    return { status: 200, page: palmaresArchiveUnavailableMeta(), body: null };
  }

  if (!isClientRoute(pathname)) {
    return { status: 404, page: null, body: null };
  }

  return { status: 200 };
}

type SpaFallbackArgs = {
  root: string;
  relative: string;
  isRoot: boolean;
  headers: RequestHeaders;
  method: string;
  currentVary: unknown;
  request: Request;
  production: boolean;
};

/**
 * Le descripteur de `<head>` d'un chemin : celui du plan s'il est fourni,
 * sinon la résolution par défaut (géographique, puis vitrine, puis table
 * partagée via `undefined`).
 */
async function resolveSpaPageMeta(
  pathname: string,
  planned: SeoPageMeta | null | undefined,
): Promise<SeoPageMeta | null | undefined> {
  if (planned !== undefined) return planned;
  const geo = await resolveGeoSeoPage(pathname);
  if (geo.kind === 'found') return geo.page;
  if (pathname.startsWith(SHARE_CARD_PATH_PREFIX)) {
    const shared = await resolveShareCardSeo(pathname);
    return shared.kind === 'found' ? shared.page : shareCardUnavailableMeta();
  }
  const playerPage = await resolvePlayerSeoPage(pathname);
  return playerPage ?? undefined;
}

/*
 * REPLI SPA : une route cliente valide reçoit `index.html`, et une route
 * inconnue ou une ressource SEO absente reçoit la même coquille en 404. Si le
 * build n'est pas présent, on répond 404 plutôt que de laisser Elysia lever :
 * c'est `null` que l'appelant traduit en 404.
 */
async function serveSpaFallback(args: SpaFallbackArgs): Promise<Response | null> {
  const indexAbsolute = resolve(args.root, 'index.html');
  const indexFile = Bun.file(indexAbsolute);
  if (!(await indexFile.exists())) {
    return null;
  }

  // Le document servi dépend du chemin : titre, description, canonique, Open
  // Graph et JSON-LD sont injectés depuis la table SEO partagée. Le fichier
  // statique reste le repli de marque du build, mais ce n'est pas lui qui part.
  const pathname = args.isRoot ? '/' : `/${args.relative}`;
  const plan = await resolveSpaRoutePlan(pathname);
  const status = plan.status;
  const cacheControl = status === 404 ? 'no-store' : cacheControlFor('index.html');
  const resolvedPage = await resolveSpaPageMeta(pathname, plan.page);
  // Les pages de collection portent un `ItemList` : une panne de lecture rend
  // une liste vide plutôt qu'une page 500, le `<head>` reste servi.
  let collectionItems: SeoCollectionItem[] = [];
  if (pathname === '/regions' || pathname === PALMARES_ARCHIVES_PATH) {
    try {
      collectionItems = await resolveSeoCollectionItems(pathname);
    } catch (error) {
      console.warn('[seo] éléments de collection indisponibles', error);
    }
  }
  const headHtml = injectSeoHead(await indexFile.text(), pathname, {
    origin: env.PUBLIC_ORIGIN,
    googleVerification: env.GOOGLE_SITE_VERIFICATION,
    bingVerification: env.BING_SITE_VERIFICATION,
    page: resolvedPage,
    collectionItems,
  });
  // Le corps des pages publiques se compose ici, comme l'en-tête. React monte
  // par `createRoot` et l'efface : c'est un prérendu, pas une hydratation.
  const fragment = plan.body !== undefined ? plan.body : await resolveSeoBody(pathname);
  const html = injectSeoBody(headHtml, fragment);
  // La CSP hachée correspond exactement au HTML final, avant 304, HEAD ou
  // compression : le corps servi et ses hashes ne divergent jamais.
  const security = securityHeaders(args.request, { html, production: args.production });
  const htmlBytes = new TextEncoder().encode(html);
  // Empreinte du document final, calculée après l'injection : c'est elle qui
  // distingue deux rendus d'une même page quand une chronique ou un compteur
  // change en base. Le statut en fait partie : un 404 devenu 200 ne doit pas
  // partager le même validateur. Sans elle, ETag et clé de compression
  // resteraient figés sur `index.html` et le cache ressertirait l'ancien octet.
  const htmlHash = Bun.hash(`${plan.status}:${html}`).toString(36);

  // L'ETag porte le chemin et l'empreinte du corps (voir `spaFallbackEtag`) : un
  // validateur partagé entre deux pages, ou périmé après une écriture en base,
  // ferait servir la mauvaise réponse sur un `If-None-Match`.
  const indexEtag = spaFallbackEtag(indexFile.size, indexFile.lastModified, pathname, htmlHash);
  const indexVary = appendVary(varyString(args.currentVary), 'accept-encoding');

  if (args.headers['if-none-match'] === indexEtag) {
    return new Response(null, {
      status: 304,
      headers: { ...security, ETag: indexEtag, Vary: indexVary },
    });
  }

  const indexEncoding =
    args.method === 'HEAD' ? null : negotiateEncoding(args.headers['accept-encoding'] ?? null);

  if (
    indexEncoding &&
    isCompressibleType(HTML_TYPE) &&
    htmlBytes.byteLength >= COMPRESSION_MIN_BYTES
  ) {
    // Même raison que pour les assets : `Vary: Origin` du CORS n'atteint pas
    // cette Response, la dimension est donc réintégrée ici.
    const indexVaryWithOrigin = appendVary(varyString(args.currentVary), 'origin');
    const indexCompressedVary = appendVary(indexVaryWithOrigin, 'accept-encoding');

    // La clé de cache porte le chemin et l'empreinte du corps : deux pages
    // partagent le même fichier, la même taille, le même mtime et le même
    // encodage, mais pas le même HTML — et une même page ne porte plus le même
    // HTML quand la base change. Sans l'empreinte, le cache servirait l'ancien
    // octet compressé indéfiniment.
    const cacheKey = `${compressionCacheKey(
      indexAbsolute,
      indexFile.size,
      indexFile.lastModified,
      indexEncoding,
    )}\0${pathname}\0${htmlHash}`;

    const body = cachedCompression(cacheKey, () => compressBytes(htmlBytes, indexEncoding));

    return new Response(body, {
      status,
      headers: {
        ...security,
        'Content-Type': HTML_TYPE,
        'Cache-Control': cacheControl,
        ETag: indexEtag,
        'Content-Encoding': indexEncoding,
        Vary: indexCompressedVary,
        'Content-Length': String(body.byteLength),
      },
    });
  }

  const identityHeaders: Record<string, string> = {
    ...security,
    'Content-Type': HTML_TYPE,
    'Cache-Control': cacheControl,
    ETag: indexEtag,
    Vary: indexVary,
    'Content-Length': String(htmlBytes.byteLength),
  };

  // Une réponse HEAD annonce la longueur et les métadonnées, jamais le corps.
  return new Response(args.method === 'HEAD' ? null : htmlBytes, {
    status,
    headers: identityHeaders,
  });
}

type WebOutcome =
  | { kind: 'response'; response: Response }
  | { kind: 'stream'; file: ServedFile; contentType: string; etag: string; vary: string }
  | { kind: 'notFound' };

type WebRouteArgs = {
  root: string;
  relative: string;
  isRoot: boolean;
  headers: RequestHeaders;
  method: string;
  currentVary: unknown;
  request: Request;
  authHandler?: FetchHandler;
  production: boolean;
};

// Un `missing` d'asset n'est pas une décision : c'est le repli SPA qui tranche.
const asWebOutcome = (asset: AssetResult): WebOutcome | null => {
  if (asset.kind === 'missing') {
    return null;
  }
  if (asset.kind === 'response') {
    return { kind: 'response', response: asset.response };
  }
  if (asset.kind === 'stream') {
    return {
      kind: 'stream',
      file: asset.file,
      contentType: asset.contentType,
      etag: asset.etag,
      vary: asset.vary,
    };
  }
  return { kind: 'notFound' };
};

async function assetThenSpa(
  args: WebRouteArgs,
  absolute: string,
  extension: string,
): Promise<WebOutcome> {
  const asset = await serveExplicitAsset({
    absolute,
    relative: args.relative,
    isRoot: args.isRoot,
    extension,
    headers: args.headers,
    method: args.method,
    currentVary: args.currentVary,
    request: args.request,
    production: args.production,
  });
  const outcome = asWebOutcome(asset);
  if (outcome !== null) {
    return outcome;
  }

  const spa = await serveSpaFallback({
    root: args.root,
    relative: args.relative,
    isRoot: args.isRoot,
    headers: args.headers,
    method: args.method,
    currentVary: args.currentVary,
    request: args.request,
    production: args.production,
  });
  if (spa === null) {
    return { kind: 'notFound' };
  }
  return { kind: 'response', response: spa };
}

async function routeWeb(args: WebRouteArgs): Promise<WebOutcome> {
  const { relative } = args;

  // Better Auth est monté par `app.mount(auth.handler)` : Elysia l'enregistre
  // comme une route `ALL /*`, qu'une route `GET /*` — plus spécifique par la
  // méthode — masque. Les lectures de session (`GET /api/auth/get-session`)
  // seraient donc interceptées par le repli SPA : on les lui rend ici.
  if (args.authHandler && isAuthPath(relative)) {
    return { kind: 'response', response: await args.authHandler(args.request) };
  }

  // Les autres préfixes de l'API ne retombent jamais sur la coquille SPA : une
  // route inconnue sous `/api` ou `/blasons` doit répondre JSON.
  if (isApiPath(relative)) {
    return { kind: 'notFound' };
  }

  // `/index.html` n'est pas une page : c'est un doublon de la racine qui
  // servait un document nu sans `canonical` ni prérendu. Redirection permanente
  // vers `/`, où le `<head>` et le corps sont injectés.
  if (relative === 'index.html') {
    return {
      kind: 'response',
      response: new Response(null, {
        status: 301,
        headers: {
          ...securityHeaders(args.request, { production: args.production }),
          Location: '/',
          'Cache-Control': 'public, max-age=3600',
        },
      }),
    };
  }

  const segments = args.isRoot ? [] : relative.split('/');
  const extension = args.isRoot ? 'html' : extensionOf(relative);

  if (isForbiddenPath(relative, segments, extension)) {
    return { kind: 'notFound' };
  }

  const absolute = safeResolve(args.root, args.isRoot ? 'index.html' : relative);
  if (absolute === null) {
    return { kind: 'notFound' };
  }

  return assetThenSpa(args, absolute, extension);
}

export const webRoutes = (
  root: string,
  authHandler?: FetchHandler,
  production = env.NODE_ENV === 'production',
) =>
  new Elysia({ name: 'routes.web' }).get('/*', async ({ params, set, headers, request }) => {
    const relative = params['*'] ?? '';
    // Posés dès l'entrée : couvre aussi le 404 JSON et les flux d'assets.
    applySecurityHeaders(set.headers, request, { production });
    const outcome = await routeWeb({
      root,
      relative,
      isRoot: relative === '',
      headers,
      method: request.method,
      currentVary: set.headers.Vary,
      request,
      authHandler,
      production,
    });

    if (outcome.kind === 'notFound') {
      set.status = 404;
      return notFound;
    }

    if (outcome.kind === 'response') {
      return outcome.response;
    }

    // Un flux HTML explicite doit porter les hashes de ses scripts inline.
    const html = outcome.contentType === HTML_TYPE ? await outcome.file.text() : undefined;
    Object.assign(set.headers, {
      'Content-Type': outcome.contentType,
      'Cache-Control': cacheControlFor(relative),
      // Longueur explicite : la réponse est un flux, dont la taille n'est pas
      // déduite automatiquement par `app.handle`.
      'Content-Length': String(outcome.file.size),
      ETag: outcome.etag,
      Vary: outcome.vary,
    });
    applySecurityHeaders(set.headers, request, { html, production });
    return outcome.file;
  });
