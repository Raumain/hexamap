/**
 * Politique d'origines partagée par le middleware CORS (`app.ts`) et Better
 * Auth (`auth.ts`) : normalisation des origines exactes, motifs wildcard sûrs et
 * motifs LAN de développement.
 */

export function normalizeOrigin(value: string): string {
  return new URL(value).origin;
}

// Accès dev depuis le LAN : le web est servi sur 5174 et joint via l'IP de la
// machine. Better Auth accepte les motifs à wildcard ; `192.168.*.*` n'accepte
// que des adresses IPv4 (anti DNS-rebinding). Désactivé en production.
export const DEV_ORIGIN_PATTERNS = [
  'http://localhost:5174',
  'http://localhost:3000',
  'http://192.168.*.*:5174',
  'http://10.*.*.*:5174',
  'http://172.*.*.*:5174',
] as const;

export function devOriginPatterns(nodeEnv: string | undefined): readonly string[] {
  return nodeEnv === 'production' ? [] : DEV_ORIGIN_PATTERNS;
}

/**
 * Découpe une liste d'origines séparées par des virgules en normalisant les
 * origines exactes via `new URL`. Les motifs contenant `*` sont conservés tels
 * quels : `new URL` lèverait sur `http://192.168.*.*:5174`.
 */
export function parseOriginPatterns(raw: string): string[] {
  return raw
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => (value.includes('*') ? value : normalizeOrigin(value)));
}

const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

// Un `*` ne traverse ni un point ni une barre : `https://*.example.com` accepte
// `a.example.com` mais pas `a.b.example.com`.
function compilePattern(pattern: string): RegExp {
  const body = pattern
    .split('*')
    .map((part) => part.replace(REGEX_SPECIAL, '\\$&'))
    .join('[^./]+');
  return new RegExp(`^${body}$`);
}

export function matchesOriginPattern(origin: string, pattern: string): boolean {
  if (!pattern.includes('*')) return origin === pattern;
  return compilePattern(pattern).test(origin);
}

export function isOriginAllowed(
  origin: string,
  exactOrigins: ReadonlySet<string>,
  patterns: readonly string[],
): boolean {
  if (exactOrigins.has(origin)) return true;
  return patterns.some((pattern) => matchesOriginPattern(origin, pattern));
}
