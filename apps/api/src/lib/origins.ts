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

/**
 * Origines de `TRUSTED_ORIGINS` applicables pour un environnement : les
 * origines exactes sont normalisées dans tous les cas ; les motifs à wildcard
 * ne sont conservés qu'hors production.
 */
export function trustedOriginsForEnv(raw: string, nodeEnv: string | undefined): string[] {
  const patterns = parseOriginPatterns(raw);
  return nodeEnv === 'production' ? patterns.filter((pattern) => !pattern.includes('*')) : patterns;
}

const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;
// Un hôte de motif fait uniquement de chiffres, points et wildcards
// (`192.168.*.*`, `10.*`) désigne une plage IPv4 : seule une IPv4 valide est
// admise, pour empêcher `192.168.attacker.com` de passer (anti DNS-rebinding).
const IP_WILDCARD_HOST_PATTERN = /^(?=.*\d)[\d*?.]+$/;
const IPV4_OCTET_PATTERN = /^(?:0|[1-9]\d{0,2})$/;

function authorityOf(value: string): string | null {
  const schemeEnd = value.indexOf('://');
  if (schemeEnd === -1) return null;
  const rest = value.slice(schemeEnd + 3);
  const authorityEnd = rest.search(/[/?#]/);
  return (authorityEnd === -1 ? rest : rest.slice(0, authorityEnd)).toLowerCase();
}

function hostOf(authority: string): string {
  return authority.split(':')[0] ?? '';
}

function isIPv4Host(host: string): boolean {
  const octets = host.split('.');
  if (octets.length !== 4) return false;
  return octets.every((octet) => IPV4_OCTET_PATTERN.test(octet) && Number(octet) <= 255);
}

function isAllowedWildcardHost(patternAuthority: string, originAuthority: string): boolean {
  const patternHost = hostOf(patternAuthority);
  if (!IP_WILDCARD_HOST_PATTERN.test(patternHost)) return true;
  return isIPv4Host(hostOf(originAuthority));
}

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
  if (!compilePattern(pattern).test(origin)) return false;
  const patternAuthority = authorityOf(pattern);
  const originAuthority = authorityOf(origin);
  if (patternAuthority === null || originAuthority === null) return false;
  return isAllowedWildcardHost(patternAuthority, originAuthority);
}

export function isOriginAllowed(
  origin: string,
  exactOrigins: ReadonlySet<string>,
  patterns: readonly string[],
): boolean {
  if (exactOrigins.has(origin)) return true;
  return patterns.some((pattern) => matchesOriginPattern(origin, pattern));
}
