/**
 * Limiteur de débit applicatif des routes `/api/v1`.
 *
 * Stockage **en mémoire du processus** : une `Map` bornée avec purge périodique
 * des fenêtres expirées. Le plafond est donc **par instance** (il n'est ni
 * partagé ni global derrière plusieurs conteneurs, et repart à zéro au
 * redémarrage). L'API doit donc rester en une seule instance en production :
 * ce prérequis de sécurité est documenté dans `docker-compose.prod.yml` ; un
 * passage multi-réplicas exige d'abord un stockage partagé (PostgreSQL/Redis).
 *
 * La clé porte un préfixe (`api:v1:<bucket>:<identifiant>`) pour rester lisible
 * et ne jamais entrer en collision avec les clés de Better Auth, qui vit dans sa
 * propre table `rateLimit`.
 */
import { isIP } from 'node:net';

export type RateLimitBucket = 'publicRead' | 'authRead' | 'authWrite';

export interface RateLimitBudgets {
  publicRead: number;
  authRead: number;
  authWrite: number;
}

export interface RateLimitOptions {
  // Fenêtre glissante fixe, en millisecondes.
  windowMs?: number;
  // Budgets par fenêtre ; partiels, les valeurs absentes reprennent les défauts.
  budgets?: Partial<RateLimitBudgets>;
  // Adresses ou CIDR des mandataires de confiance (liste déjà découpée ou chaîne
  // séparée par des virgules, comme `TRUSTED_PROXIES`).
  trustedProxies?: readonly string[] | string;
  // Plafond de la `Map` en mémoire (nombre de seaux simultanés).
  maxEntries?: number;
}

export const RATE_LIMIT_WINDOW_MS = 60_000;
export const DEFAULT_MAX_ENTRIES = 50_000;

// Budgets de production validés (fenêtre de 60 s) :
// - lectures publiques (géo, vitrines, archives du Palmarès) : par IP ;
// - lectures authentifiées (dont `/cards?limit=...`) : par session ;
// - écritures authentifiées : par session.
export const RATE_LIMIT_BUDGETS: RateLimitBudgets = {
  publicRead: 60,
  authRead: 60,
  authWrite: 30,
};

// En `NODE_ENV=test`, les suites martèlent l'API : les budgets par défaut sont
// élargis sans désactiver le middleware. Les budgets explicitement injectés via
// `createApp` ne sont jamais multipliés (les specs de 429 gardent leurs valeurs).
export const TEST_RATE_LIMIT_MULTIPLIER = 20;

/**
 * Facteur appliqué aux requêtes sans adresse de socket (appels `app.handle` des
 * spécifications) quand aucun budget n'a été injecté : hors production, ces
 * appels partagent un seau anonyme et ne doivent pas épuiser le quota des specs
 * existantes.
 */
export const IN_PROCESS_RATE_LIMIT_MULTIPLIER = 20;

export interface ParsedIp {
  family: 4 | 6;
  value: bigint;
}

export interface TrustedProxy {
  address: ParsedIp;
  prefix: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
  retryAfterSeconds: number;
}

export interface RateLimitStore {
  check(
    bucket: RateLimitBucket,
    identifier: string,
    budgets: RateLimitBudgets,
    now?: number,
  ): RateLimitDecision;
}

export const RATE_LIMITED_BODY = {
  code: 'RATE_LIMITED',
  message: 'Trop de requêtes. Réessayez dans quelques instants.',
} as const;

/**
 * Normalise une adresse IP textuelle (retire espaces, crochets, zone IPv6 et
 * préfixe IPv4-mappé `::ffff:`). Rend `null` si ce n'est pas une IP valide.
 */
export function normalizeIp(value: string): string | null {
  let candidate = value.trim();
  if (!candidate) return null;
  if (candidate.startsWith('[') && candidate.endsWith(']')) {
    candidate = candidate.slice(1, -1);
  }
  const zoneIndex = candidate.indexOf('%');
  if (zoneIndex !== -1) candidate = candidate.slice(0, zoneIndex);
  if (candidate.toLowerCase().startsWith('::ffff:')) {
    candidate = candidate.slice(7);
  }
  return isIP(candidate) === 0 ? null : candidate;
}

function parseIpv4(ip: string): bigint | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0n;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = (value << 8n) | BigInt(octet);
  }
  return value;
}

function expandIpv4Tail(ip: string): string | null {
  const lastColon = ip.lastIndexOf(':');
  if (lastColon === -1) return null;
  const tail = ip.slice(lastColon + 1);
  if (!tail.includes('.')) return ip;
  const ipv4 = parseIpv4(tail);
  if (ipv4 === null) return null;
  const high = ((ipv4 >> 16n) & 0xffffn).toString(16);
  const low = (ipv4 & 0xffffn).toString(16);
  return `${ip.slice(0, lastColon + 1)}${high}:${low}`;
}

function parseIpv6(ip: string): bigint | null {
  const expanded = expandIpv4Tail(ip.toLowerCase());
  if (expanded === null) return null;
  const halves = expanded.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  if (halves.length === 1 && left.length !== 8) return null;
  const missing = 8 - left.length - right.length;
  if (missing < 0) return null;
  if (halves.length === 2 && missing === 0) return null;
  const groups = [...left, ...Array<string>(missing).fill('0'), ...right];
  if (groups.length !== 8) return null;
  let value = 0n;
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
    value = (value << 16n) | BigInt(Number.parseInt(group, 16));
  }
  return value;
}

function parseIp(ip: string): ParsedIp | null {
  const normalized = normalizeIp(ip);
  if (normalized === null) return null;
  if (isIP(normalized) === 4) {
    const value = parseIpv4(normalized);
    return value === null ? null : { family: 4, value };
  }
  const value = parseIpv6(normalized);
  return value === null ? null : { family: 6, value };
}

function parseProxyEntry(entry: string): TrustedProxy | null {
  const trimmed = entry.trim();
  if (!trimmed) return null;
  const slash = trimmed.indexOf('/');
  const address = parseIp(slash === -1 ? trimmed : trimmed.slice(0, slash));
  if (address === null) return null;
  const bits = address.family === 4 ? 32 : 128;
  if (slash === -1) return { address, prefix: bits };
  const prefixText = trimmed.slice(slash + 1);
  if (!/^\d{1,3}$/.test(prefixText)) return null;
  const prefix = Number(prefixText);
  if (prefix > bits) return null;
  return { address, prefix };
}

/**
 * Découpe `TRUSTED_PROXIES` (adresses ou CIDR séparés par des virgules) en
 * entrées compilées. Les entrées invalides sont ignorées.
 */
export function parseTrustedProxies(raw: string | readonly string[]): TrustedProxy[] {
  const parts = typeof raw === 'string' ? raw.split(',') : raw;
  const proxies: TrustedProxy[] = [];
  for (const part of parts) {
    const parsed = parseProxyEntry(part);
    if (parsed !== null) proxies.push(parsed);
  }
  return proxies;
}

function isIpTrusted(ip: string, trustedProxies: readonly TrustedProxy[]): boolean {
  const parsed = parseIp(ip);
  if (parsed === null) return false;
  const bits = parsed.family === 4 ? 32 : 128;
  for (const proxy of trustedProxies) {
    if (proxy.address.family !== parsed.family) continue;
    if (proxy.prefix === 0) return true;
    const shift = BigInt(bits - proxy.prefix);
    if (parsed.value >> shift === proxy.address.value >> shift) return true;
  }
  return false;
}

export interface ClientIpInput {
  headers: Headers;
  remoteAddress: string | null;
  trustedProxies: readonly TrustedProxy[];
}

/**
 * Résout l'IP cliente. Un en-tête `X-Forwarded-For` n'est lu que si l'adresse
 * de socket appartient à `TRUSTED_PROXIES` ; dans ce cas la chaîne est parcourue
 * de droite à gauche et le premier saut non fiable devient l'IP cliente (un
 * client direct ne peut donc pas se forger une clé). Sans socket (appels
 * `app.handle` en spécifications), la fonction rend `null`.
 */
export function resolveClientIp(input: ClientIpInput): string | null {
  const remote = input.remoteAddress === null ? null : normalizeIp(input.remoteAddress);
  if (remote === null) return null;
  if (!isIpTrusted(remote, input.trustedProxies)) return remote;
  const forwarded = input.headers.get('x-forwarded-for');
  if (!forwarded) return remote;
  const chain: string[] = [];
  for (const part of forwarded.split(',')) {
    const candidate = normalizeIp(part);
    if (candidate !== null) chain.push(candidate);
  }
  for (let index = chain.length - 1; index >= 0; index -= 1) {
    const candidate = chain[index];
    if (candidate === undefined) continue;
    if (isIpTrusted(candidate, input.trustedProxies)) continue;
    return candidate;
  }
  return remote;
}

function isPublicReadPath(pathname: string): boolean {
  if (pathname === '/api/v1/geo' || pathname.startsWith('/api/v1/geo/')) return true;
  if (pathname.startsWith('/api/v1/players/')) return true;
  if (pathname === '/api/v1/archives/palmares') return true;
  return pathname.startsWith('/api/v1/archives/palmares/');
}

/**
 * Classe une requête dans un budget du limiteur, ou `null` si elle en est
 * exclue. Seules les routes `/api/v1/*` sont concernées : `/api/auth` (Better
 * Auth), `/api/docs`, les assets (`/blasons`, `/assets`), la SPA, `robots.txt`
 * et `sitemap.xml` ne passent jamais par ce limiteur. Les préflights `OPTIONS`,
 * les sondes de santé et le webhook Stripe (signé, susceptible de rafales) sont
 * également ignorés.
 */
export function classifyRequest(method: string, pathname: string): RateLimitBucket | null {
  if (!pathname.startsWith('/api/v1/')) return null;
  if (method === 'OPTIONS') return null;
  if (pathname === '/api/v1/health' || pathname.startsWith('/api/v1/health/')) return null;
  if (pathname === '/api/v1/shop/webhook') return null;
  if (method === 'GET' || method === 'HEAD') {
    return isPublicReadPath(pathname) ? 'publicRead' : 'authRead';
  }
  return 'authWrite';
}

export function rateLimitHeaders(decision: RateLimitDecision): Record<string, string> {
  const headers: Record<string, string> = {
    'RateLimit-Limit': String(decision.limit),
    'RateLimit-Remaining': String(decision.remaining),
    'RateLimit-Reset': String(decision.resetSeconds),
  };
  if (!decision.allowed) {
    headers['Retry-After'] = String(decision.retryAfterSeconds);
  }
  return headers;
}

export function scaleBudgets(budgets: RateLimitBudgets, factor: number): RateLimitBudgets {
  if (factor <= 1) return budgets;
  return {
    publicRead: budgets.publicRead * factor,
    authRead: budgets.authRead * factor,
    authWrite: budgets.authWrite * factor,
  };
}

interface CounterEntry {
  count: number;
  resetAt: number;
}

export interface RateLimitStoreOptions {
  windowMs: number;
  maxEntries?: number;
}

/**
 * Crée le compteur en mémoire. Une fenêtre dure `windowMs` à partir de la
 * première requête ; la `Map` est bornée et purgée périodiquement (minuterie
 * `unref` pour ne pas retenir le processus, plus élagage à l'insertion).
 */
export function createRateLimitStore(options: RateLimitStoreOptions): RateLimitStore {
  const entries = new Map<string, CounterEntry>();
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const windowMs = options.windowMs;

  const purgeExpired = (now: number): void => {
    for (const [key, entry] of entries) {
      if (entry.resetAt <= now) entries.delete(key);
    }
  };

  const timer = setInterval(() => purgeExpired(Date.now()), Math.max(windowMs, 1_000));
  timer.unref();

  const evictIfFull = (now: number): void => {
    if (entries.size < maxEntries) return;
    purgeExpired(now);
    if (entries.size < maxEntries) return;
    const oldest = entries.keys().next().value;
    if (oldest !== undefined) entries.delete(oldest);
  };

  return {
    check(bucket, identifier, budgets, now = Date.now()) {
      const limit = budgets[bucket];
      const key = `api:v1:${bucket}:${identifier}`;
      let entry = entries.get(key);
      if (entry === undefined || entry.resetAt <= now) {
        if (entry === undefined) evictIfFull(now);
        entry = { count: 0, resetAt: now + windowMs };
        entries.set(key, entry);
      }
      const exceeded = entry.count >= limit;
      if (!exceeded) entry.count += 1;
      const remaining = Math.max(0, limit - entry.count);
      const resetSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1_000));
      return {
        allowed: !exceeded,
        limit,
        remaining,
        resetSeconds,
        retryAfterSeconds: resetSeconds,
      };
    },
  };
}
