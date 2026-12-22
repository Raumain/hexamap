import {
  compositionEligible,
  currentWeekLabel,
  isTableauCategory,
  type SignatureCard,
  tableauSignature,
} from '@hexamap/shared';
import type { CardRow, SelectedCards } from '../lib/tableau-validation';
import { type PalmaresConfig, readPalmaresConfig } from './config';
import type { Executor } from './draw';

/** Éligibilité d'une composition pour la semaine courante. */
export interface TableauEligibility {
  eligible: boolean;
  retryFromPeriod: string | null;
}

/** Les quatre cartes dans l'ordre canonique des emplacements. */
function slotsOf(cards: SelectedCards): Array<CardRow | null> {
  return [cards.region, cards.departement, cards.commune, cards.rue];
}

/** Projette une carte de slot vers la forme signable ; un monument est exclu. */
function signatureCardOf(card: CardRow | null): SignatureCard | null {
  if (card === null || !isTableauCategory(card.category)) return null;
  return { category: card.category, ref_code: card.ref_code, rarity: card.rarity };
}

function signatureOfSlots(slots: Array<CardRow | null>): string {
  return tableauSignature(slots.map(signatureCardOf));
}

/**
 * Forme canonique d'une composition, par la fonction partagée. Aucun site
 * n'assemble la chaîne à la main : `tableauSignature` est seule autorité.
 */
export function signatureOfSelected(cards: SelectedCards): string {
  return signatureOfSlots(slotsOf(cards));
}

/**
 * Enregistre la composition du joueur courant, puis rend son éligibilité pour la
 * semaine courante. L'upsert ne touche ni `first_submitted_at` ni
 * `last_crowned_period` : une couronne posée par le règlement n'est jamais
 * effacée par une soumission.
 */
export async function registerComposition(
  exec: Executor,
  userId: string,
  cards: SelectedCards,
  now: Date = new Date(),
): Promise<TableauEligibility> {
  const slots = slotsOf(cards);
  const signature = signatureOfSlots(slots);
  const composition = {
    slots: slots.map((card) =>
      card === null || !isTableauCategory(card.category)
        ? null
        : { category: card.category, refCode: card.ref_code, rarity: card.rarity },
    ),
  };

  await exec
    .insertInto('tableau_compositions')
    .values({ user_id: userId, signature, composition })
    .onConflict((oc) =>
      oc.column('user_id').column('signature').doUpdateSet({ last_submitted_at: now }),
    )
    .execute();

  const config = await readPalmaresConfig(exec);
  const crowns = await loadCompositionCrowns(exec, userId);

  return eligibilityOf(crowns.get(signature) ?? null, currentWeekLabel(now), config);
}

/**
 * Les couronnes d'un joueur, indexées par signature. Toute lecture filtre
 * `user_id` : la couronne est strictement personnelle.
 */
export async function loadCompositionCrowns(
  exec: Executor,
  userId: string,
): Promise<Map<string, string>> {
  const rows = await exec
    .selectFrom('tableau_compositions')
    .select(['signature', 'last_crowned_period'])
    .where('user_id', '=', userId)
    .where('last_crowned_period', 'is not', null)
    .execute();

  const crowns = new Map<string, string>();
  for (const row of rows) {
    if (row.last_crowned_period !== null) {
      crowns.set(row.signature, row.last_crowned_period);
    }
  }
  return crowns;
}

/** Applique la règle du verrou à une couronne et une semaine cible. */
export function eligibilityOf(
  lastCrownedPeriod: string | null,
  targetWeekLabel: string,
  config: Pick<PalmaresConfig, 'compositionLockWeeks'>,
): TableauEligibility {
  return compositionEligible(lastCrownedPeriod, targetWeekLabel, config.compositionLockWeeks);
}
