import { describe, expect, it } from 'bun:test';
import { createTtlCache } from '@hexamap/api/lib/seo-body-cache';

/**
 * L'infrastructure de cache du corps prérendu : expiration, borne d'entrées
 * et rajeunissement d'une clé réinsérée. Horloge injectée, aucun accès base.
 */
describe('seo-body-cache — cache borné et daté', () => {
  it('rend la valeur écrite tant que le TTL n’est pas atteint, puis l’oublie', () => {
    let at = 1_000;
    const cache = createTtlCache<string>({ ttlMs: 100, maxEntries: 4, now: () => at });

    cache.set('/regions', '<main>regions</main>');
    at = 1_099;
    expect(cache.get('/regions')).toBe('<main>regions</main>');

    at = 1_100;
    expect(cache.get('/regions')).toBeUndefined();
  });

  it('évince l’entrée la plus ancienne au-delà de la borne', () => {
    let at = 1_000;
    const cache = createTtlCache<string>({ ttlMs: 100, maxEntries: 2, now: () => at });

    cache.set('/a', 'A');
    at = 1_001;
    cache.set('/b', 'B');
    at = 1_002;
    cache.set('/c', 'C');

    expect(cache.get('/a')).toBeUndefined();
    expect(cache.get('/b')).toBe('B');
    expect(cache.get('/c')).toBe('C');
  });

  it('rajeunit la clé réinsérée sans évincer une autre entrée', () => {
    let at = 1_000;
    const cache = createTtlCache<string>({ ttlMs: 100, maxEntries: 2, now: () => at });

    cache.set('/a', 'A');
    at = 1_001;
    cache.set('/b', 'B');
    at = 1_002;
    cache.set('/a', 'A2');
    at = 1_003;
    cache.set('/c', 'C');

    expect(cache.get('/a')).toBe('A2');
    expect(cache.get('/b')).toBeUndefined();
    expect(cache.get('/c')).toBe('C');
  });

  it('vide toutes les entrées sur clear', () => {
    const cache = createTtlCache<string>({ ttlMs: 100, maxEntries: 2 });

    cache.set('/a', 'A');
    cache.clear();

    expect(cache.get('/a')).toBeUndefined();
  });
});
