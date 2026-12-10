import { type Category, RARITY, type Rarity } from './rarity';
import { scoreBaseMatch } from './renovation-bases';
import { renovationBonus } from './scoring';

/**
 * Rattrapage des scores de rénovation.
 *
 * Les cartes COMMUNE et RUE révélées **avant** le correctif du 2026-12-07
 * portent `score_base` alors que leur rareté a déjà été élevée d'un palier :
 * `resolveCardMeta` ne leur a jamais appliqué `renovationBonus`. Le domaine
 * décide, carte par carte, si l'écart est une rénovation oubliée (corrigeable),
 * un état déjà à jour, ou une ambiguïté qu'il vaut mieux signaler que toucher.
 *
 * Deux lectures, jamais une heuristique :
 * 1. **référentielle** — quand la base n'a pas bougé, `score_base` tranche ;
 * 2. **par le barème inversé** — quand la base a bougé, `scoreBaseMatch` dit de
 *    quel palier le score est la base, et la rénovation laisse le score au
 *    palier inférieur.
 *
 * Aucune base, aucun temps : une fonction pure, verrouillée par la spec.
 */

export interface RenovationBackfillCard {
  category: Category;
  refCode: string;
  rarity: Rarity;
  score: number;
  /** `CardSource` de la base ; `'CRAFT'` désigne une carte de L'Atelier, hors barème. */
  source: string;
}

export interface RenovationBackfillReference {
  /** Rareté intrinsèque du lieu dans le référentiel (`ref_communes` / `ref_odonymes`). */
  rarete: Rarity;
  /** Score de base du lieu, sans rénovation. */
  scoreBase: number;
}

/** Motifs d'ambiguïté d'une carte laissée intacte (jamais devinée). */
export type RenovationBackfillAmbiguousReason = 'TIER_GAP' | 'BOUNDARY' | 'NOT_A_BASE';

export type RenovationBackfillVerdict =
  | {
      kind: 'CORRECT';
      delta: number;
      newScore: number;
      origin: 'REFERENCE' | 'INVERSION';
    }
  | {
      kind: 'NONE';
      reason: 'NOT_LOCAL' | 'CRAFT' | 'REFERENCE_MISSING' | 'UP_TO_DATE' | 'ALREADY_CORRECTED';
    }
  | { kind: 'AMBIGUOUS'; reason: RenovationBackfillAmbiguousReason };

/** Palier immédiatement inférieur, `null` pour `COMMUNE` (aucun palier en dessous). */
function previousRarity(rarity: Rarity): Rarity | null {
  const index = RARITY.indexOf(rarity);
  return index > 0 ? (RARITY[index - 1] ?? null) : null;
}

/** Échelle de la décision : écart de paliers, palier inférieur, bonus d'un palier. */
interface RenovationScale {
  /** Écart de paliers entre la rareté de la carte et celle du référentiel. */
  gap: number;
  /** Palier immédiatement inférieur à la carte, `null` pour la rareté la plus basse. */
  prev: Rarity | null;
  /** Rénovation attendue d'un palier, `0` quand il n'y a pas de palier inférieur. */
  bonus: number;
}

function scaleOf(
  card: RenovationBackfillCard,
  reference: RenovationBackfillReference,
): RenovationScale {
  const prev = previousRarity(card.rarity);
  return {
    gap: RARITY.indexOf(card.rarity) - RARITY.indexOf(reference.rarete),
    prev,
    bonus: prev === null ? 0 : renovationBonus(prev, card.rarity),
  };
}

/** Correction : la carte gagne le différentiel du barème, son palier ne bouge pas. */
function corrected(
  score: number,
  bonus: number,
  origin: 'REFERENCE' | 'INVERSION',
): RenovationBackfillVerdict {
  return { kind: 'CORRECT', delta: bonus, newScore: score + bonus, origin };
}

/**
 * 1. Voie référentielle, exacte et prioritaire : la base n'a pas bougé, et la
 *    rénovation attendue est exactement celle qu'annonce la rareté de la carte.
 */
function referenceVerdict(
  card: RenovationBackfillCard,
  reference: RenovationBackfillReference,
  scale: RenovationScale,
): RenovationBackfillVerdict | null {
  if (scale.prev === null || reference.rarete !== scale.prev) return null;

  if (card.score === reference.scoreBase) {
    return corrected(card.score, scale.bonus, 'REFERENCE');
  }

  if (card.score === reference.scoreBase + scale.bonus) {
    return { kind: 'NONE', reason: 'ALREADY_CORRECTED' };
  }

  return null;
}

/**
 * 2. Comportement historique sur le base nu : la carte n'est pas rénovée, ou son
 *    écart de palier n'est pas celui d'une rénovation.
 */
function bareBaseVerdict(
  card: RenovationBackfillCard,
  reference: RenovationBackfillReference,
  gap: number,
): RenovationBackfillVerdict | null {
  if (card.score !== reference.scoreBase) return null;

  return gap === 0
    ? { kind: 'NONE', reason: 'UP_TO_DATE' }
    : { kind: 'AMBIGUOUS', reason: 'TIER_GAP' };
}

/**
 * 3. Voie du barème inversé : la base du référentiel a bougé, le score, lui, dit
 *    encore de quel palier il est la base.
 */
function inversionVerdict(
  card: RenovationBackfillCard,
  category: 'COMMUNE' | 'RUE',
  scale: RenovationScale,
): RenovationBackfillVerdict {
  const m2 = scoreBaseMatch(category, card.score);
  const m1 = scale.prev === null ? null : scoreBaseMatch(category, card.score - scale.bonus);

  if (m2.kind === 'BASE' && m2.rarity === card.rarity) {
    return { kind: 'NONE', reason: 'UP_TO_DATE' };
  }

  if (scale.prev !== null && m2.kind === 'BASE' && m2.rarity === scale.prev) {
    return corrected(card.score, scale.bonus, 'INVERSION');
  }

  if (scale.prev !== null && m1 !== null && m1.kind === 'BASE' && m1.rarity === scale.prev) {
    return { kind: 'NONE', reason: 'ALREADY_CORRECTED' };
  }

  if (m1?.kind === 'AMBIGUOUS' || m2.kind === 'AMBIGUOUS') {
    return { kind: 'AMBIGUOUS', reason: 'BOUNDARY' };
  }

  return { kind: 'AMBIGUOUS', reason: 'NOT_A_BASE' };
}

/**
 * Décide du sort d'une carte.
 *
 * L'ordre des décisions est normatif : une carte de L'Atelier ou une région ne
 * sont jamais « ambiguës », ce sont des exclusions franches. Le rejeu d'une
 * carte déjà corrigée (`score = base + bonus` à `+1` palier) répond
 * `ALREADY_CORRECTED`, jamais `AMBIGUOUS` : un second passage ne réécrit rien.
 */
export function evaluateRenovationBackfill(
  card: RenovationBackfillCard,
  reference: RenovationBackfillReference | null,
): RenovationBackfillVerdict {
  if (reference === null) {
    return { kind: 'NONE', reason: 'REFERENCE_MISSING' };
  }

  if (card.category !== 'COMMUNE' && card.category !== 'RUE') {
    return { kind: 'NONE', reason: 'NOT_LOCAL' };
  }

  if (card.source === 'CRAFT') {
    return { kind: 'NONE', reason: 'CRAFT' };
  }

  const scale = scaleOf(card, reference);

  return (
    referenceVerdict(card, reference, scale) ??
    bareBaseVerdict(card, reference, scale.gap) ??
    inversionVerdict(card, card.category, scale)
  );
}
