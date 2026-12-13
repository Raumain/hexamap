import { craftedScore, nextCraftRarity } from './atelier';
import { RARITY, type Rarity } from './rarity';
import { departementPopulationBonus, editionScore, renovationBonus } from './scoring';

/**
 * Le dictionnaire local — la lecture complète d'une entité du référentiel.
 *
 * Cette page n'existe qu'en développement : elle sert à vérifier les barèmes, pas
 * à jouer. Les formules ne sont jamais recopiées ici, elles sont appelées.
 */

export type DictionaryCategory = 'REGION' | 'DEPARTEMENT' | 'COMMUNE' | 'RUE';

export const DICTIONARY_CATEGORIES: readonly DictionaryCategory[] = [
  'REGION',
  'DEPARTEMENT',
  'COMMUNE',
  'RUE',
];

export interface DictionaryRarityRow {
  rarity: Rarity;
  score: number;
  origin: 'TIRAGE' | 'RENOVATION';
  fusion: { target: Rarity; score: number } | null;
}

export interface DictionaryRarityInput {
  category: DictionaryCategory;
  baseRarity?: Rarity | null;
  baseScore?: number | null;
  population?: number | null;
}

/**
 * Seules la commune et la rue portent une rareté de base stockée : elles passent
 * par le tirage, donc par la rénovation. La région et le département n'ont pas de
 * ligne au référentiel : leur rareté est tirée à l'acquisition, sur le barème.
 */
const RENOVABLE: ReadonlySet<DictionaryCategory> = new Set<DictionaryCategory>(['COMMUNE', 'RUE']);

function withFusion(row: Omit<DictionaryRarityRow, 'fusion'>): DictionaryRarityRow {
  const target = nextCraftRarity(row.rarity);
  if (target === null) return { ...row, fusion: null };
  return {
    ...row,
    fusion: { target, score: craftedScore(target, [row.score, row.score, row.score]) },
  };
}

export function buildRarityRows(input: DictionaryRarityInput): DictionaryRarityRow[] {
  if (RENOVABLE.has(input.category)) {
    const baseRarity = input.baseRarity ?? null;
    if (baseRarity === null) return [];
    const baseScore = input.baseScore ?? editionScore(baseRarity);
    const startIndex = RARITY.indexOf(baseRarity);
    const rows: DictionaryRarityRow[] = [];
    for (const rarity of RARITY.slice(startIndex)) {
      const atBase = rarity === baseRarity;
      rows.push(
        withFusion({
          rarity,
          score: baseScore + renovationBonus(baseRarity, rarity),
          origin: atBase ? 'TIRAGE' : 'RENOVATION',
        }),
      );
    }
    return rows;
  }

  const population = input.population ?? 0;
  const populationBonus =
    input.category === 'DEPARTEMENT' ? departementPopulationBonus(population) : 0;
  return RARITY.map((rarity) =>
    withFusion({
      rarity,
      score: editionScore(rarity) + populationBonus,
      origin: 'TIRAGE',
    }),
  );
}
