import { createHash } from 'node:crypto';
import { env } from '../env';

// Umami est l'unique origine externe autorisée par la CSP : la décision
// d'activer la mesure d'audience a été prise explicitement.
const STATS_ORIGIN = 'https://stats.hexamap.fr';
const HSTS_VALUE = 'max-age=31536000; includeSubDomains';

const SCRIPT_TAG_PATTERN = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const SRC_ATTRIBUTE_PATTERN = /\bsrc\s*=/i;

interface SecurityHeaderOptions {
  production?: boolean;
  html?: string;
}

/**
 * Hashes SHA-256 des scripts inline d'un document HTML, au format CSP.
 * Un script portant `src=` n'est pas inline ; un contenu vide n'a rien à
 * hacher. Le motif est recréé à chaque appel pour repartir d'un état vierge.
 */
function inlineScriptHashes(html: string): string[] {
  const hashes = new Set<string>();
  const pattern = new RegExp(SCRIPT_TAG_PATTERN.source, SCRIPT_TAG_PATTERN.flags);
  for (const match of html.matchAll(pattern)) {
    const attributes = match[1] ?? '';
    const content = match[2] ?? '';
    if (SRC_ATTRIBUTE_PATTERN.test(attributes)) continue;
    if (content.trim().length === 0) continue;
    const digest = createHash('sha256').update(content, 'utf8').digest('base64');
    hashes.add(`'sha256-${digest}'`);
  }
  return [...hashes];
}

function contentSecurityPolicy(html: string | undefined): string {
  const hashes = html === undefined ? [] : inlineScriptHashes(html);
  const scriptSources = ["'self'", STATS_ORIGIN, ...hashes].join(' ');
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src ${scriptSources}`,
    // React pose des attributs `style=` dynamiques dans de nombreux composants
    // (virtualisation, largeurs de progression, sceaux et cartes) : retirer
    // `'unsafe-inline'` casserait ces styles.
    "style-src 'self' 'unsafe-inline'",
    // Grain CSS en `data:` dans `styles.css` et blobs SVG du partage/téléchargement.
    "img-src 'self' data: blob:",
    // Polices auto-hébergées servies depuis `/fonts/*.woff2`.
    "font-src 'self'",
    `connect-src 'self' ${STATS_ORIGIN}`,
    "manifest-src 'self'",
    // Service worker servi depuis `/sw.js`.
    "worker-src 'self'",
  ].join('; ');
}

function isHttpsRequest(request: Request): boolean {
  if (new URL(request.url).protocol === 'https:') return true;
  const forwarded = request.headers.get('x-forwarded-proto');
  const first = forwarded?.split(',')[0]?.trim().toLowerCase();
  return first === 'https';
}

/**
 * En-têtes de sécurité communs à toutes les réponses. La CSP porte les hashes
 * des scripts inline quand un document HTML final est fourni.
 */
export function securityHeaders(
  request: Request,
  options: SecurityHeaderOptions = {},
): Record<string, string> {
  const production = options.production ?? env.NODE_ENV === 'production';
  const headers: Record<string, string> = {
    'Content-Security-Policy': contentSecurityPolicy(options.html),
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };
  // HSTS n'est jamais émis sur HTTP de dev/test. Derrière le reverse proxy TLS,
  // `production` ou `X-Forwarded-Proto` assurent l'émission.
  if (production || isHttpsRequest(request)) {
    headers['Strict-Transport-Security'] = HSTS_VALUE;
  }
  return headers;
}

/** Pose les en-têtes de sécurité sur un `Headers` ou un `set.headers` Elysia. */
export function applySecurityHeaders(
  target: Headers | object,
  request: Request,
  options: SecurityHeaderOptions = {},
): void {
  const headers = securityHeaders(request, options);
  if (target instanceof Headers) {
    for (const [name, value] of Object.entries(headers)) {
      target.set(name, value);
    }
    return;
  }
  Object.assign(target, headers);
}

/**
 * Enveloppe une `Response` dont les en-têtes peuvent être immuables (résultat
 * d'un handler Better Auth, par exemple) en clonant les `Headers` au besoin.
 */
export function withSecurityHeaders(
  response: Response,
  request: Request,
  options: SecurityHeaderOptions = {},
): Response {
  const headers = securityHeaders(request, options);
  try {
    for (const [name, value] of Object.entries(headers)) {
      response.headers.set(name, value);
    }
    return response;
  } catch {
    const cloned = new Headers(response.headers);
    for (const [name, value] of Object.entries(headers)) {
      cloned.set(name, value);
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: cloned,
    });
  }
}
