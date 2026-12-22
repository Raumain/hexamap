import type { Rarity } from '@hexamap/db';
import {
  type Category,
  type DisplayCategory,
  isTableauCategory,
  slotMatchesCategory,
  TABLEAU_SLOTS,
  type TableauSlot,
} from '@hexamap/shared';
import { requireGameCardFields } from './card-fields';
import { HttpError } from './http-error';

export type CardRow = {
  id: string;
  category: DisplayCategory;
  ref_code: string;
  score: number;
  rarity: Rarity;
  locked: boolean;
};

export type SelectedCards = {
  region: CardRow | null;
  departement: CardRow | null;
  commune: CardRow | null;
  rue: CardRow | null;
};

/** Identifiants demandés par emplacement : la requête les nomme un par un. */
export type SlotIds = Record<TableauSlot, string | undefined>;

/** Corps d'une modification : tout champ absent vaut « inchangé ». */
export type PatchBody = {
  name?: string;
  regionCardId?: string;
  departementCardId?: string;
  communeCardId?: string;
  rueCardId?: string;
};

export type ExistingTableauSlots = {
  region_card_id: string | null;
  departement_card_id: string | null;
  commune_card_id: string | null;
  rue_card_id: string | null;
};

/** Une carte chargée pour un emplacement : un monument est un refus métier, pas une erreur. */
export function requireSlotCard(row: {
  id: string;
  category: CardRow['category'];
  ref_code: string;
  rarity: CardRow['rarity'] | null;
  score: CardRow['score'] | null;
  locked: boolean;
}): CardRow {
  if (!isTableauCategory(row.category)) {
    throw new HttpError(400, 'INVALID_CARD_SET', 'La carte ne correspond pas à son emplacement.');
  }
  return requireGameCardFields(row) as CardRow;
}

/** La catégorie d'une carte de slot : un monument n'a jamais sa place ici. */
export function slotCardCategory(card: CardRow): Category {
  if (!isTableauCategory(card.category)) {
    throw new HttpError(400, 'INVALID_CARD_SET', 'La carte ne correspond pas à son emplacement.');
  }
  return card.category;
}

/** Vérifie que chaque carte non nulle correspond à la catégorie de son slot. */
export function assertSlotsMatch(cards: SelectedCards): void {
  const checks: Array<[TableauSlot, CardRow | null]> = [
    ['REGION', cards.region],
    ['DEPARTEMENT', cards.departement],
    ['COMMUNE', cards.commune],
    ['RUE', cards.rue],
  ];
  for (const [slot, card] of checks) {
    if (card !== null && !slotMatchesCategory(slot, card.category)) {
      throw new HttpError(400, 'INVALID_CARD_SET', 'La carte ne correspond pas à son emplacement.');
    }
  }
}

/** Couples (emplacement, identifiant) renseignés, dans l'ordre région → rue. Une
 *  chaîne vide (`?regionCardId=`) vaut absent, comme avant le refactor. */
export function requestedSlots(ids: SlotIds): Array<[TableauSlot, string]> {
  return TABLEAU_SLOTS.flatMap((slot) => {
    const id = ids[slot];
    return id ? [[slot, id] as [TableauSlot, string]] : [];
  });
}

/** Index des cartes par identifiant. */
export function indexCards(rows: CardRow[]): Map<string, CardRow> {
  return new Map(rows.map((row) => [row.id, row]));
}

/** Vrai si chacune des cartes demandées a été trouvée dans la collection. */
export function ownsAll(ids: string[], byId: Map<string, CardRow>): boolean {
  return ids.every((id) => byId.has(id));
}

/** Sélection lue par identifiant ; un emplacement absent ou inconnu reste vide. */
export function selectionOf(byId: Map<string, CardRow>, ids: SlotIds): SelectedCards {
  const pick = (id: string | undefined): CardRow | null => (id ? (byId.get(id) ?? null) : null);
  return {
    region: pick(ids.REGION),
    departement: pick(ids.DEPARTEMENT),
    commune: pick(ids.COMMUNE),
    rue: pick(ids.RUE),
  };
}

const SLOT_FIELDS: Record<TableauSlot, keyof SelectedCards> = {
  REGION: 'region',
  DEPARTEMENT: 'departement',
  COMMUNE: 'commune',
  RUE: 'rue',
};

/** Emplacements effectivement occupés par une sélection. */
export function filledSlots(cards: SelectedCards): Set<TableauSlot> {
  return new Set(TABLEAU_SLOTS.filter((slot) => cards[SLOT_FIELDS[slot]] !== null));
}

/** Les quatre scores d'une sélection ; 0 pour un emplacement vide. */
export function scoresOf(cards: SelectedCards) {
  return {
    region: cards.region?.score ?? 0,
    departement: cards.departement?.score ?? 0,
    commune: cards.commune?.score ?? 0,
    rue: cards.rue?.score ?? 0,
  };
}

/** Vrai quand les quatre emplacements sont occupés. */
export function isComplete(cards: SelectedCards): boolean {
  return filledSlots(cards).size === TABLEAU_SLOTS.length;
}

/** Ensemble à un seul code, ou vide quand la valeur géographique manque. */
export function singleCode(value: string | null): Set<string> {
  return value === null ? new Set<string>() : new Set<string>([value]);
}

/** Rétrécit l'ensemble autorisé par chaque contrainte ; `null` si aucune. */
export function intersectCodes(
  constraints: ReadonlyArray<ReadonlySet<string>>,
): Set<string> | null {
  let allowed: Set<string> | null = null;
  for (const constraint of constraints) {
    if (allowed === null) {
      allowed = new Set(constraint);
      continue;
    }
    const narrowed = new Set<string>();
    for (const code of allowed) {
      if (constraint.has(code)) {
        narrowed.add(code);
      }
    }
    allowed = narrowed;
  }
  return allowed;
}

/** Refuse une composition qui répète une carte. */
export function assertDistinctCards(cardIds: readonly string[]): void {
  if (new Set(cardIds).size !== 4) {
    throw new HttpError(400, 'INVALID_CARD_SET', 'Les quatre cartes doivent être distinctes.');
  }
}

/** Refuse une modification qui ne fournit aucun champ. */
export function assertPatchChanges(body: PatchBody): void {
  if (
    body.name !== undefined ||
    body.regionCardId !== undefined ||
    body.departementCardId !== undefined ||
    body.communeCardId !== undefined ||
    body.rueCardId !== undefined
  ) {
    return;
  }
  throw new HttpError(400, 'INVALID_CARD_SET', 'Aucune modification fournie.');
}

/** Les quatre cartes à écrire : celles du corps, à défaut celles déjà posées. */
export function patchedCardIds(
  body: PatchBody,
  existing: ExistingTableauSlots,
): [string, string, string, string] {
  const regionCardId = body.regionCardId ?? existing.region_card_id;
  const departementCardId = body.departementCardId ?? existing.departement_card_id;
  const communeCardId = body.communeCardId ?? existing.commune_card_id;
  const rueCardId = body.rueCardId ?? existing.rue_card_id;
  if (
    regionCardId === null ||
    departementCardId === null ||
    communeCardId === null ||
    rueCardId === null
  ) {
    throw new HttpError(400, 'INVALID_CARD_SET', 'Les quatre cartes doivent être fournies.');
  }
  return [regionCardId, departementCardId, communeCardId, rueCardId];
}

/** Vrai quand le corps ne change aucun emplacement (renommage seul ou mêmes cartes). */
export function patchKeepsSlots(body: PatchBody, existing: ExistingTableauSlots): boolean {
  return (
    (body.regionCardId === undefined || body.regionCardId === existing.region_card_id) &&
    (body.departementCardId === undefined ||
      body.departementCardId === existing.departement_card_id) &&
    (body.communeCardId === undefined || body.communeCardId === existing.commune_card_id) &&
    (body.rueCardId === undefined || body.rueCardId === existing.rue_card_id)
  );
}
