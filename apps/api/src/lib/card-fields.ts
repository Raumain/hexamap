import type { Rarity } from '@hexamap/db';

/**
 * Les quatre catégories de jeu portent toujours une rareté et un score
 * (`0044` : seuls les `MONUMENT` ont `NULL`). Les services qui manipulent des
 * cartes hors monuments passent par ces gardes plutôt que d'inventer une
 * valeur ; une ligne corrompue lève au lieu de contaminer un score.
 */
export function requireRarity(rarity: Rarity | null): Rarity {
  if (rarity === null) {
    throw new Error('Carte de jeu sans rareté (MONUMENT attendu NULL).');
  }
  return rarity;
}

export function requireScore(score: number | null): number {
  if (score === null) {
    throw new Error('Carte de jeu sans score (MONUMENT attendu NULL).');
  }
  return score;
}

export function requireGameCardFields<T extends { rarity: Rarity | null; score: number | null }>(
  row: T,
): T & { rarity: Rarity; score: number } {
  return { ...row, rarity: requireRarity(row.rarity), score: requireScore(row.score) };
}
