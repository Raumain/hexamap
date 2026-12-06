import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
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
import { injectSeoHead } from './lib/seo-html';
import { geoSeoPage } from './services/geo-seo';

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

// En-têtes auparavant posés par nginx : conservés ici, le reverse proxy étant
// supprimé de la production.
const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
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
const spaFallbackEtag = (size: number, lastModified: number, pathname: string): string =>
  `W/"${size}-${lastModified}-${Bun.hash(pathname).toString(36)}"`;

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

export const webRoutes = (root: string, authHandler?: FetchHandler) =>
  new Elysia({ name: 'routes.web' }).get('/*', async ({ params, set, headers, request }) => {
    const relative = params['*'] ?? '';

    // Better Auth est monté par `app.mount(auth.handler)` : Elysia l'enregistre
    // comme une route `ALL /*`, qu'une route `GET /*` — plus spécifique par la
    // méthode — masque. Les lectures de session (`GET /api/auth/get-session`)
    // seraient donc interceptées par le repli SPA : on les lui rend ici.
    if (authHandler && (relative === 'api/auth' || relative.startsWith('api/auth/'))) {
      return authHandler(request);
    }

    // Les autres préfixes de l'API ne retombent jamais sur la coquille SPA : une
    // route inconnue sous `/api` ou `/blasons` doit répondre JSON.
    if (relative === 'api' || relative.startsWith('api/') || relative.startsWith('blasons/')) {
      set.status = 404;
      return notFound;
    }

    // Même garde que `routes/blasons.ts` : refus de `..`, backslash, chemin
    // absolu, segment vide ou `.`. La racine du site (`''`) reste valide et
    // désigne `index.html`. Une extension explicite hors liste blanche est
    // refusée : seuls les chemins sans extension relèvent du routage SPA.
    const isRoot = relative === '';
    const segments = isRoot ? [] : relative.split('/');
    const extension = isRoot ? 'html' : extensionOf(relative);

    if (
      !isRoot &&
      (relative.includes('..') ||
        relative.includes('\\') ||
        relative.startsWith('/') ||
        segments.includes('') ||
        segments.includes('.') ||
        SYSTEM_ROOTS.has(segments[0] ?? '') ||
        (extension !== '' && CONTENT_TYPES[extension] === undefined))
    ) {
      set.status = 404;
      return notFound;
    }

    // CHEMIN EXPLICITE : seule une extension de la liste blanche est servie, et
    // seulement si le fichier existe réellement sous `root`.
    const absolute = resolve(root, isRoot ? 'index.html' : relative);
    if (absolute !== root && !absolute.startsWith(`${root}/`)) {
      set.status = 404;
      return notFound;
    }

    const contentType = CONTENT_TYPES[extension];
    if (!isRoot && extension !== '' && contentType !== undefined) {
      const file = Bun.file(absolute);
      if (await file.exists()) {
        // Validateur faible : identité, gzip et br sont trois représentations
        // sémantiquement équivalentes de la même ressource. Un validateur fort
        // ne désignerait qu'une seule d'entre elles.
        const etag = `W/"${file.size}-${file.lastModified}"`;
        const currentVary = set.headers.Vary;
        const vary = appendVary(
          typeof currentVary === 'string' ? currentVary : null,
          'accept-encoding',
        );

        if (headers['if-none-match'] === etag) {
          return new Response(null, {
            status: 304,
            headers: { ...SECURITY_HEADERS, ETag: etag, Vary: vary },
          });
        }

        // Une réponse HEAD n'a pas de corps : rien à encoder. La branche
        // compressée retourne AVANT toute écriture dans `set.headers`, sinon
        // Elysia fusionnerait la longueur non compressée par-dessus.
        const encoding =
          request.method === 'HEAD' ? null : negotiateEncoding(headers['accept-encoding'] ?? null);

        if (encoding && isCompressibleType(contentType) && file.size >= COMPRESSION_MIN_BYTES) {
          // CORS reflète l'origine et pose `Vary: Origin` dans son propre
          // onAfterHandle, qui n'atteint pas une Response construite ici : la
          // dimension est réintégrée explicitement, sans quoi un cache partagé
          // servirait la variante d'une origine à une autre.
          const varyWithOrigin = appendVary(
            typeof currentVary === 'string' ? currentVary : null,
            'origin',
          );
          const compressedVary = appendVary(varyWithOrigin, 'accept-encoding');

          const body = cachedCompression(
            compressionCacheKey(absolute, file.size, file.lastModified, encoding),
            () => compressBytes(new Uint8Array(readFileSync(absolute)), encoding),
          );

          return new Response(body, {
            status: 200,
            headers: {
              ...SECURITY_HEADERS,
              'Content-Type': contentType,
              'Cache-Control': cacheControlFor(relative),
              ETag: etag,
              'Content-Encoding': encoding,
              Vary: compressedVary,
              'Content-Length': String(body.byteLength),
            },
          });
        }

        set.headers['Content-Type'] = contentType;
        set.headers['Cache-Control'] = cacheControlFor(relative);
        // Longueur explicite : la réponse est un flux, dont la taille n'est pas
        // déduite automatiquement par `app.handle`.
        set.headers['Content-Length'] = String(file.size);
        set.headers.ETag = etag;
        set.headers.Vary = vary;
        for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
          set.headers[key] = value;
        }
        return file;
      }
    }

    // Une extension de la liste blanche désigne un fichier réel : si le fichier
    // n'existe pas, la ressource est absente. Le repli SPA ne doit jamais la
    // couvrir — un chunk périmé répondrait 200 en `text/html`, et le navigateur
    // échouerait sur `Unexpected token '<'`.
    if (!isRoot && contentType !== undefined) {
      set.status = 404;
      return notFound;
    }

    // REPLI SPA : toute route cliente inconnue reçoit `index.html`. Si le build
    // n'est pas présent, on répond 404 plutôt que de laisser Elysia lever.
    const indexAbsolute = resolve(root, 'index.html');
    const indexFile = Bun.file(indexAbsolute);
    if (!(await indexFile.exists())) {
      set.status = 404;
      return notFound;
    }

    // Le document servi dépend du chemin : titre, description, canonique, Open
    // Graph et JSON-LD sont injectés depuis la table SEO partagée. Le fichier
    // statique reste le repli de marque du build, mais ce n'est pas lui qui part.
    const pathname = isRoot ? '/' : `/${relative}`;
    // Une page géographique porte un titre qui vient de la base : il est résolu
    // avant l'injection, avec un index de dix minutes. Ailleurs, la table
    // partagée décide — `undefined` la laisse faire.
    const geoPage = await geoSeoPage(pathname);
    const html = injectSeoHead(await indexFile.text(), pathname, {
      origin: env.PUBLIC_ORIGIN,
      googleVerification: env.GOOGLE_SITE_VERIFICATION,
      bingVerification: env.BING_SITE_VERIFICATION,
      page: geoPage ?? undefined,
    });
    const htmlBytes = new TextEncoder().encode(html);

    // L'ETag porte le chemin (voir `spaFallbackEtag`) : un validateur partagé
    // entre deux pages ferait servir la mauvaise sur un `If-None-Match`.
    const indexEtag = spaFallbackEtag(indexFile.size, indexFile.lastModified, pathname);
    const currentIndexVary = set.headers.Vary;
    const indexVary = appendVary(
      typeof currentIndexVary === 'string' ? currentIndexVary : null,
      'accept-encoding',
    );

    if (headers['if-none-match'] === indexEtag) {
      return new Response(null, {
        status: 304,
        headers: { ...SECURITY_HEADERS, ETag: indexEtag, Vary: indexVary },
      });
    }

    const indexEncoding =
      request.method === 'HEAD' ? null : negotiateEncoding(headers['accept-encoding'] ?? null);

    if (
      indexEncoding &&
      isCompressibleType(HTML_TYPE) &&
      htmlBytes.byteLength >= COMPRESSION_MIN_BYTES
    ) {
      // Même raison que pour les assets : `Vary: Origin` du CORS n'atteint pas
      // cette Response, la dimension est donc réintégrée ici.
      const indexVaryWithOrigin = appendVary(
        typeof currentIndexVary === 'string' ? currentIndexVary : null,
        'origin',
      );
      const indexCompressedVary = appendVary(indexVaryWithOrigin, 'accept-encoding');

      // La clé de cache porte le chemin : deux pages partagent le même fichier,
      // la même taille, le même mtime et le même encodage, mais pas le même
      // corps. Sans le chemin, le cache servirait la page A pour la page B.
      const cacheKey = `${compressionCacheKey(
        indexAbsolute,
        indexFile.size,
        indexFile.lastModified,
        indexEncoding,
      )}\0${pathname}`;

      const body = cachedCompression(cacheKey, () => compressBytes(htmlBytes, indexEncoding));

      return new Response(body, {
        status: 200,
        headers: {
          ...SECURITY_HEADERS,
          'Content-Type': HTML_TYPE,
          'Cache-Control': cacheControlFor('index.html'),
          ETag: indexEtag,
          'Content-Encoding': indexEncoding,
          Vary: indexCompressedVary,
          'Content-Length': String(body.byteLength),
        },
      });
    }

    const identityHeaders: Record<string, string> = {
      ...SECURITY_HEADERS,
      'Content-Type': HTML_TYPE,
      'Cache-Control': cacheControlFor('index.html'),
      ETag: indexEtag,
      Vary: indexVary,
      'Content-Length': String(htmlBytes.byteLength),
    };

    // Une réponse HEAD annonce la longueur et les métadonnées, jamais le corps.
    return new Response(request.method === 'HEAD' ? null : htmlBytes, {
      status: 200,
      headers: identityHeaders,
    });
  });
