import { Elysia } from 'elysia';
import {
  classifyRequest,
  createRateLimitStore,
  IN_PROCESS_RATE_LIMIT_MULTIPLIER,
  RATE_LIMITED_BODY,
  type RateLimitBudgets,
  rateLimitHeaders,
  resolveClientIp,
  scaleBudgets,
  type TrustedProxy,
} from '../lib/rate-limit';

export interface RateLimitPluginConfig {
  windowMs: number;
  budgets: RateLimitBudgets;
  // Proxy de confiance compilés depuis `TRUSTED_PROXIES` (IP ou CIDR séparés
  // par des virgules). Sans proxy de confiance, `X-Forwarded-For` est ignoré
  // et l'IP de socket fait foi : un client direct ne peut pas se forger une clé.
  trustedProxies: readonly TrustedProxy[];
  maxEntries?: number;
  // Élargit les budgets des requêtes in-process (`app.handle`, sans socket)
  // pour ne pas épuiser le quota partagé des specs existantes.
  multiplyInProcess: boolean;
}

function readIdentifier(value: unknown): string | null {
  if (value === null || typeof value !== 'object' || !('id' in value)) return null;
  const id = value.id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/**
 * Récupère l'identifiant de session dérivé par `authPlugin` sur les routes
 * protégées. Sans session valide (cookie absent ou illisible), le limiteur
 * replie sur l'IP.
 */
function resolveSessionIdentifier(context: unknown): string | null {
  if (context === null || typeof context !== 'object') return null;
  if ('session' in context) {
    const sessionId = readIdentifier(context.session);
    if (sessionId !== null) return sessionId;
  }
  if ('user' in context) return readIdentifier(context.user);
  return null;
}

function buildIdentifier(
  bucket: ReturnType<typeof classifyRequest>,
  clientIp: string | null,
  sessionId: string | null,
): string {
  const fallbackIp = `ip:${clientIp ?? 'inconnue'}`;
  if (bucket === 'publicRead' || sessionId === null) return fallbackIp;
  return `session:${sessionId}`;
}

export function rateLimitPlugin(config: RateLimitPluginConfig) {
  const store = createRateLimitStore({ windowMs: config.windowMs, maxEntries: config.maxEntries });

  return new Elysia({ name: 'rate-limit' }).onBeforeHandle({ as: 'global' }, (context) => {
    const { request, set, server } = context;
    const pathname = new URL(request.url).pathname;
    const bucket = classifyRequest(request.method, pathname);
    if (bucket === null) return;

    const remoteAddress = server?.requestIP(request)?.address ?? null;
    const clientIp = resolveClientIp({
      headers: request.headers,
      remoteAddress,
      trustedProxies: config.trustedProxies,
    });
    const identifier = buildIdentifier(bucket, clientIp, resolveSessionIdentifier(context));
    const budgets =
      remoteAddress === null && config.multiplyInProcess
        ? scaleBudgets(config.budgets, IN_PROCESS_RATE_LIMIT_MULTIPLIER)
        : config.budgets;

    const decision = store.check(bucket, identifier, budgets);
    for (const [name, value] of Object.entries(rateLimitHeaders(decision))) {
      set.headers[name] = value;
    }
    if (decision.allowed) return;

    // Le limiteur court-circuite le handler : on repose l'en-tête d'indexation
    // que le hook global d'`app.ts` ne verrait pas forcément sur ce retour.
    if (pathname.startsWith('/api/')) set.headers['x-robots-tag'] = 'noindex';
    set.status = 429;
    return { ...RATE_LIMITED_BODY };
  });
}
