import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Elysia } from 'elysia';
import { env } from '../env';
import {
  appendVary,
  COMPRESSION_MIN_BYTES,
  compressBytes,
  type Encoding,
  isCompressibleType,
  negotiateEncoding,
} from '../lib/compression';
import { cachedCompression, compressionCacheKey } from '../lib/compression-cache';
import { applySecurityHeaders, securityHeaders } from '../lib/security-headers';

// Racine du volume Docker `blasons`, monté sur /data/blasons. Les fichiers SVG
// y sont produits hors ligne par le pipeline d'import : l'API ne fait que les
// lire, jamais d'appel réseau sortant. La racine est injectable pour que la
// spécification puisse servir des fixtures sans toucher au volume réel.
const notFound = {
  code: 'BLASON_NOT_FOUND',
  message: 'Blason introuvable.',
};

// Formats écrits par le pipeline d'import : SVG assaini, ou raster converti en
// WebP 320 px. L'extension du fichier détermine le type servi.
const CONTENT_TYPES: Record<string, string> = {
  svg: 'image/svg+xml',
  webp: 'image/webp',
};

/** Segments qu'aucun nom de fichier de blason ne peut porter. */
const FORBIDDEN_SEGMENTS: readonly string[] = ['', '.'];

const CACHE_CONTROL = 'public, max-age=3600, must-revalidate';

/** Le `Vary` courant peut être absent, multiple ou calculé par un autre handler. */
function headerValue(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

interface BlasonAsset {
  absolute: string;
  contentType: string;
}

/**
 * Résout un chemin de blason sous la racine servie, ou rend `null` quand la
 * demande sort de la racine ou vise une extension non produite par l'import.
 */
function resolveBlasonAsset(blasonsRoot: string, relative: string): BlasonAsset | null {
  // Refuse tout chemin dangereux : `..`, backslash, segment vide ou `.`,
  // chemin absolu. Seules les extensions connues sont servies.
  const segments = relative.split('/');
  const lastSegment = segments[segments.length - 1] ?? '';
  const dotIndex = lastSegment.lastIndexOf('.');
  const extension = dotIndex > 0 ? lastSegment.slice(dotIndex + 1).toLowerCase() : '';
  const contentType = CONTENT_TYPES[extension];

  const escapesRoot =
    relative.includes('..') ||
    relative.includes('\\') ||
    relative.startsWith('/') ||
    segments.some((segment) => FORBIDDEN_SEGMENTS.includes(segment));

  if (escapesRoot || contentType === undefined) return null;

  // Résolution sous blasonsRoot : toute évasion de répertoire est rejetée.
  const absolute = resolve(blasonsRoot, relative);
  if (absolute !== blasonsRoot && !absolute.startsWith(`${blasonsRoot}/`)) return null;

  return { absolute, contentType };
}

/**
 * Charge le fichier de blason résolu, ou rend `null` quand la demande vise un
 * chemin interdit ou un fichier absent.
 */
async function loadBlasonAsset(blasonsRoot: string, relative: string) {
  const asset = resolveBlasonAsset(blasonsRoot, relative);
  if (!asset) return null;

  const file = Bun.file(asset.absolute);
  if (!(await file.exists())) return null;

  return { ...asset, file };
}

/**
 * Réponse compressée d'un blason, lue depuis le volume et mise en cache par
 * `compressionCacheKey`. Le SVG se compresse, le WebP jamais : c'est le type
 * qui décide, pas l'extension.
 */
function compressedBlasonResponse(input: {
  absolute: string;
  size: number;
  lastModified: number;
  contentType: string;
  etag: string;
  encoding: Encoding;
  currentVary: string | null;
  request: Request;
  production: boolean;
}): Response {
  // CORS reflète l'origine et pose `Vary: Origin` dans son propre
  // onAfterHandle, qui n'atteint pas une Response construite ici : la
  // dimension est réintégrée explicitement, sans quoi un cache partagé
  // servirait la variante d'une origine à une autre.
  const varyWithOrigin = appendVary(input.currentVary, 'origin');
  const compressedVary = appendVary(varyWithOrigin, 'accept-encoding');

  const body = cachedCompression(
    compressionCacheKey(input.absolute, input.size, input.lastModified, input.encoding),
    () => compressBytes(new Uint8Array(readFileSync(input.absolute)), input.encoding),
  );

  return new Response(body, {
    status: 200,
    headers: {
      ...securityHeaders(input.request, { production: input.production }),
      'Content-Type': input.contentType,
      'Cache-Control': CACHE_CONTROL,
      ETag: input.etag,
      'Content-Encoding': input.encoding,
      Vary: compressedVary,
      'Content-Length': String(body.byteLength),
    },
  });
}

export const blasonRoutes = (
  root: string = env.BLASONS_DIR,
  production = env.NODE_ENV === 'production',
) => {
  const blasonsRoot = resolve(root);

  return new Elysia({ name: 'routes.blasons' }).get(
    '/blasons/*',
    async ({ params, set, headers, request }) => {
      applySecurityHeaders(set.headers, request, { production });
      const found = await loadBlasonAsset(blasonsRoot, params['*'] ?? '');
      if (!found) {
        set.status = 404;
        return notFound;
      }

      const { file, contentType } = found;

      // Validateur faible : identité, gzip et br sont trois représentations
      // sémantiquement équivalentes du même blason ; un validateur fort ne
      // désignerait qu'une seule d'entre elles.
      const etag = `W/"${file.size}-${file.lastModified}"`;
      const currentVary = headerValue(set.headers.Vary);
      const vary = appendVary(currentVary, 'accept-encoding');

      if (headers['if-none-match'] === etag) {
        return new Response(null, {
          status: 304,
          headers: {
            ...securityHeaders(request, { production }),
            ETag: etag,
            Vary: vary,
          },
        });
      }

      // Une réponse HEAD n'a pas de corps à encoder, et la branche compressée
      // retourne avant toute écriture dans `set.headers`.
      const encoding =
        request.method === 'HEAD' ? null : negotiateEncoding(headers['accept-encoding'] ?? null);
      const compressible =
        encoding !== null && isCompressibleType(contentType) && file.size >= COMPRESSION_MIN_BYTES;

      if (compressible && encoding !== null) {
        return compressedBlasonResponse({
          absolute: found.absolute,
          size: file.size,
          lastModified: file.lastModified,
          contentType,
          etag,
          encoding,
          currentVary,
          request,
          production,
        });
      }

      set.headers['Content-Type'] = contentType;
      set.headers['Cache-Control'] = CACHE_CONTROL;
      set.headers.ETag = etag;
      set.headers.Vary = vary;
      return file;
    },
  );
};
