import { craftGroupKey } from './atelier';
import type { Rarity } from './rarity';

/** Carte minimale nécessaire au regroupement : ce que GET /cards rend déjà. */
export interface ExemplaireEntry {
  id: string;
  category: string;
  refCode: string;
  rarity: Rarity;
  acquiredAt?: string;
  score?: number;
}

/** Groupe d'exemplaires identiques : clé de fusion, représentant, nombre, rang d'apparition. */
export interface ExemplaireGroup<T extends ExemplaireEntry> {
  key: string;
  representative: T;
  count: number;
  rank: number;
}

/** Regroupe des cartes par `craftGroupKey` ; l'entrée n'est jamais mutée. */
export function groupExemplaires<T extends ExemplaireEntry>(
  cards: readonly T[],
): ExemplaireGroup<T>[] {
  const byKey = new Map<string, ExemplaireGroup<T>>();
  for (const card of cards) {
    const key = craftGroupKey({
      category: card.category,
      refCode: card.refCode,
      rarity: card.rarity,
    });
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { key, representative: card, count: 1, rank: byKey.size });
      continue;
    }
    existing.count += 1;
    if (isBetterRepresentative(card, existing.representative)) existing.representative = card;
  }
  return [...byKey.values()];
}

/**
 * Le représentant d'un groupe est le meilleur score ; à score égal, le plus
 * récent. Un exemplaire sans score ne bat jamais un exemplaire qui en a un ;
 * quand aucun n'en a, on retombe sur la seule date d'acquisition.
 */
function isBetterRepresentative(candidate: ExemplaireEntry, current: ExemplaireEntry): boolean {
  if (candidate.score !== undefined && current.score !== undefined) {
    if (candidate.score !== current.score) return candidate.score > current.score;
    return isMoreRecent(candidate, current);
  }
  if (candidate.score !== undefined) return true;
  if (current.score !== undefined) return false;
  return isMoreRecent(candidate, current);
}

function isMoreRecent(candidate: ExemplaireEntry, current: ExemplaireEntry): boolean {
  if (candidate.acquiredAt === undefined || current.acquiredAt === undefined) return false;
  return candidate.acquiredAt > current.acquiredAt;
}
