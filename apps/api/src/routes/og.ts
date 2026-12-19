import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { DEFAULT_OG_IMAGE_PATH } from '@hexamap/shared';
import { Elysia, t } from 'elysia';
import { env } from '../env';
import { securityHeaders } from '../lib/security-headers';
import {
  getCardOgImage,
  getDepartementOgImage,
  getPlayerOgImage,
  getRegionOgImage,
} from '../services/og-image';

const GEO_CACHE_CONTROL = 'public, max-age=86400, immutable';
/**
 * Images joueur/carte : le contenu dépend de `profile_public` et des données du joueur,
 * qu'`invalidatePlayerSeoCache` ne propage pas aux caches HTTP. `private` interdit le
 * partage par les proxys, `no-cache` force la revalidation (ETag/304) avant réutilisation.
 */
const DYNAMIC_CACHE_CONTROL = 'private, no-cache';
/**
 * Un 404 peut devenir un 200 (vitrine repassée publique, carte apparue) :
 * interdire tout stockage évite qu'un proxy ou navigateur le serve ensuite.
 */
const NOT_FOUND_CACHE_CONTROL = 'private, no-store';

const notFound = {
  code: 'OG_IMAGE_NOT_FOUND',
  message: 'Image de partage introuvable.',
};

export interface OgRoutesOptions {
  blasonsDir?: string;
  production?: boolean;
}

interface ResolvedOptions {
  blasonsDir: string;
  production: boolean;
}

/** Validateur fort : le contenu de l'image, pas le fichier qui l'a produite. */
function strongEtag(buffer: Buffer): string {
  const digest = createHash('sha256').update(buffer).digest('hex').slice(0, 32);
  return `"og-${digest}"`;
}

function etagMatches(header: string | null, etag: string): boolean {
  if (header === null) return false;
  const strip = (value: string): string => value.trim().replace(/^W\//, '');
  const expected = strip(etag);
  return header.split(',').some((token) => {
    const candidate = strip(token);
    return candidate === '*' || candidate === expected;
  });
}

function security(production: boolean, request: Request): Record<string, string> {
  return {
    ...securityHeaders(request, { production }),
    'X-Robots-Tag': 'noindex',
  };
}

function imageResponse(
  request: Request,
  buffer: Buffer,
  cacheControl: string,
  production: boolean,
): Response {
  const etag = strongEtag(buffer);
  const headers: Record<string, string> = {
    ...security(production, request),
    'Content-Type': 'image/jpeg',
    'Cache-Control': cacheControl,
    ETag: etag,
  };
  if (etagMatches(request.headers.get('if-none-match'), etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: { ...headers, 'Content-Length': String(buffer.byteLength) },
  });
}

function notFoundResponse(request: Request, production: boolean): Response {
  return Response.json(notFound, {
    status: 404,
    headers: {
      ...security(production, request),
      'Cache-Control': NOT_FOUND_CACHE_CONTROL,
    },
  });
}

/** Repli quand le rendu échoue : l'image de marque reste servie par le SPA. */
function fallbackResponse(request: Request, production: boolean): Response {
  return new Response(null, {
    status: 302,
    headers: {
      ...security(production, request),
      Location: DEFAULT_OG_IMAGE_PATH,
      'Cache-Control': 'no-store',
    },
  });
}

async function respondOg(
  request: Request,
  options: ResolvedOptions,
  cacheControl: string,
  load: () => Promise<Buffer | null>,
): Promise<Response> {
  try {
    const buffer = await load();
    if (buffer === null) return notFoundResponse(request, options.production);
    return imageResponse(request, buffer, cacheControl, options.production);
  } catch (error) {
    console.warn('[og] rendu d’image indisponible', error);
    return fallbackResponse(request, options.production);
  }
}

export const ogRoutes = (options: OgRoutesOptions = {}) => {
  const resolved: ResolvedOptions = {
    blasonsDir: resolve(options.blasonsDir ?? env.BLASONS_DIR),
    production: options.production ?? env.NODE_ENV === 'production',
  };

  return new Elysia({ name: 'routes.og' })
    .get(
      '/og/regions/:code',
      ({ params, request }) =>
        respondOg(request, resolved, GEO_CACHE_CONTROL, () =>
          getRegionOgImage(params.code, resolved.blasonsDir),
        ),
      { params: t.Object({ code: t.String() }) },
    )
    .get(
      '/og/departements/:code',
      ({ params, request }) =>
        respondOg(request, resolved, GEO_CACHE_CONTROL, () =>
          getDepartementOgImage(params.code, resolved.blasonsDir),
        ),
      { params: t.Object({ code: t.String() }) },
    )
    .get(
      '/og/cartes/:cardId',
      ({ params, request }) =>
        respondOg(request, resolved, DYNAMIC_CACHE_CONTROL, () =>
          getCardOgImage(params.cardId, resolved.blasonsDir),
        ),
      { params: t.Object({ cardId: t.String() }) },
    )
    .get(
      '/og/joueurs/:playerId',
      ({ params, request }) =>
        respondOg(request, resolved, DYNAMIC_CACHE_CONTROL, () =>
          getPlayerOgImage(params.playerId, resolved.blasonsDir),
        ),
      { params: t.Object({ playerId: t.String() }) },
    );
};
