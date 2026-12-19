import { RARITY, type Rarity } from './rarity';

/**
 * Fonte des doublons (`.docs/02-database.md` §4.26).
 *
 * Règles pures uniquement : nombre d'exemplaires nécessaires, plafond
 * journalier par défaut, éligibilité par groupe et sélection déterministe des
 * exemplaires consommés. Aucune dépendance à la base, au réseau ou au temps
 * courant.
 */

/** Nombre d'exemplaires éligibles nécessaires pour une fonte (équilibrage `0045`). */
export const MELT_SIZE = 5;

/** Plafond journalier : semé par `0041`, mis à jour par `0045`. */
export const MELT_DAILY_CAP_DEFAULT = 4;

/** Raretés fondables, dans l'ordre de `RARITY` : les six paliers du jeu. */
export const MELT_RARITIES = RARITY;

export type MeltRarity = (typeof MELT_RARITIES)[number];

/** État éligible d'une rareté, tel que rendu par `GET /atelier/melt`. */
export interface MeltRarityState {
  rarity: Rarity;
  eligible: number;
  required: number;
  canMelt: boolean;
}

/** État complet de la fonte pour un joueur. */
export interface MeltState {
  enabled: boolean;
  dailyCap: number;
  usedToday: number;
  remainingToday: number;
  rarities: MeltRarityState[];
}

/** Résultat d'une fonte consommée. */
export interface MeltResult {
  melted: number;
  rarity: Rarity;
  chargesGranted: number;
  remainingEligible: number;
  remainingToday: number;
}

/** Un exemplaire candidat à la fonte, déjà limité aux exemplaires libres. */
export interface MeltCandidate {
  id: string;
  category: string;
  refCode: string;
  rarity: Rarity;
  acquiredAt: Date | string;
}

/** Vrai si la valeur est une rareté de jeu fondable. */
export function isMeltRarity(value: unknown): value is Rarity {
  return typeof value === 'string' && (MELT_RARITIES as readonly string[]).includes(value);
}

/** Clé de groupe de la fonte : même catégorie, même référence, même rareté. */
export function meltGroupKey(card: { category: string; refCode: string; rarity: Rarity }): string {
  return `${card.category}:${card.refCode}:${card.rarity}`;
}

/**
 * Contingent éligible d'une collection de groupes : pour chaque groupe, le
 * premier exemplaire (le plus ancien) est protégé, donc seuls les exemplaires
 * au-delà du premier comptent.
 */
export function eligibleCounts(
  copiesByGroup: ReadonlyMap<string, number> | Readonly<Record<string, number>>,
): number {
  const counts =
    copiesByGroup instanceof Map ? [...copiesByGroup.values()] : Object.values(copiesByGroup);
  let eligible = 0;
  for (const copies of counts) {
    eligible += Math.max(0, copies - 1);
  }
  return eligible;
}

function timestampOf(value: Date | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

/** Ordre canonique des exemplaires : `(acquiredAt, id)`, jamais l'inverse. */
export function compareMeltCandidates(a: MeltCandidate, b: MeltCandidate): number {
  const byTime = timestampOf(a.acquiredAt) - timestampOf(b.acquiredAt);
  if (byTime !== 0) return byTime;
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

/**
 * Choisit les exemplaires consommés parmi les exemplaires **libres** fournis.
 *
 * Dans chaque groupe `(category, refCode, rarity)`, l'exemplaire libre le plus
 * ancien `(acquiredAt, id)` est protégé et jamais retenu. Les autres
 * exemplaires éligibles sont triés globalement par `(acquiredAt, id)` croissant,
 * puis on en prend au plus `size`.
 */
export function selectMeltCards<T extends MeltCandidate>(
  cards: readonly T[],
  size: number = MELT_SIZE,
): T[] {
  if (size <= 0 || cards.length === 0) return [];

  const groups = new Map<string, T[]>();
  for (const card of cards) {
    const key = meltGroupKey(card);
    const group = groups.get(key);
    if (group) group.push(card);
    else groups.set(key, [card]);
  }

  const eligible: T[] = [];
  for (const group of groups.values()) {
    group.sort(compareMeltCandidates);
    // Le premier exemplaire libre du groupe est le dernier exemplaire protégé.
    for (let index = 1; index < group.length; index += 1) {
      const card = group[index];
      if (card) eligible.push(card);
    }
  }

  eligible.sort(compareMeltCandidates);
  return eligible.slice(0, size);
}
