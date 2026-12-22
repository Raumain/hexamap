/**
 * L'infrastructure de cache borné et daté du corps prérendu : aucune
 * connaissance du domaine, des services, de la base ni du rendu.
 *
 * Une entrée expirée est relue comme absente et retirée à la lecture. Au-delà
 * de `maxEntries`, l'entrée la plus ancienne (ordre d'insertion) est évincée :
 * un cache non borné sur une URL paramétrable est une fuite.
 */

export interface TtlCache<T> {
  get(key: string): T | undefined;
  set(key: string, value: T): void;
  clear(): void;
}

export interface TtlCacheOptions {
  /** Durée de vie d'une entrée, en millisecondes. */
  ttlMs: number;
  /** Nombre maximal d'entrées conservées avant d'évincer la plus ancienne. */
  maxEntries: number;
  /** Horloge injectable, pour éprouver l'expiration sans attendre. */
  now?: () => number;
}

interface TtlEntry<T> {
  at: number;
  value: T;
}

export function createTtlCache<T>(options: TtlCacheOptions): TtlCache<T> {
  const now = options.now ?? Date.now;
  const entries = new Map<string, TtlEntry<T>>();

  return {
    get(key) {
      const entry = entries.get(key);
      if (entry === undefined) return undefined;
      if (now() - entry.at >= options.ttlMs) {
        entries.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key, value) {
      if (!entries.has(key) && entries.size >= options.maxEntries) {
        const oldest = entries.keys().next();
        if (!oldest.done) entries.delete(oldest.value);
      }
      // Réinsérer une clé existante la rajeunit dans l'ordre d'éviction.
      entries.delete(key);
      entries.set(key, { at: now(), value });
    },
    clear() {
      entries.clear();
    },
  };
}
