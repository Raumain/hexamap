import type { BadgeKey, PalmaresPeriodKind } from '@hexamap/db';
import {
  badgePeriodLabel,
  type CommuneOdonymeRef,
  type TableauGeography,
  type TableauSlot,
} from '@hexamap/shared';
import type { CardBadge } from '../services/card-detail';
import { cardNomKey } from '../services/draw';
import { buildTableauGeography } from '../services/tableau-geography';
import { type CardRow, type SelectedCards, slotCardCategory } from './tableau-validation';

/** Projette une carte résolue en carte de slot (nom via la map des noms). */
export function toSlotCard(noms: Map<string, string>, slot: TableauSlot, card: CardRow) {
  return {
    id: card.id,
    category: slotCardCategory(card),
    refCode: card.ref_code,
    nom: noms.get(cardNomKey(card.category, card.ref_code)) ?? '',
    rarity: card.rarity,
    score: card.score,
    locked: card.locked,
    slot,
  };
}

/** Une carte de tableau listé : la planche et son badge, jamais un tableau de badges. */
export function toListedSlotCard(
  noms: Map<string, string>,
  slot: TableauSlot,
  card: CardRow,
  badge: CardBadge | null,
) {
  return { ...toSlotCard(noms, slot, card), badge };
}

/** Badges de semaine d'un tableau listé, prêts pour la réponse API. */
export type WeekBadgeRow = {
  source_tableau_id: string | null;
  badge_key: BadgeKey;
  period_kind: PalmaresPeriodKind;
  period_label: string;
};

/** Premier badge de semaine par tableau : l'ordre décroissant d'obtention fait foi. */
export function badgesByTableau(rows: WeekBadgeRow[]): Map<string, CardBadge> {
  const badges = new Map<string, CardBadge>();
  for (const row of rows) {
    if (row.source_tableau_id !== null && !badges.has(row.source_tableau_id)) {
      badges.set(row.source_tableau_id, {
        key: row.badge_key,
        periodKind: row.period_kind,
        periodLabel: row.period_label,
        label: badgePeriodLabel(row.period_kind, row.period_label),
      });
    }
  }
  return badges;
}

/** Référentiels d'une liste de cartes, indexés pour la géographie. */
export type CardReferences = {
  regionByCode: Map<string, { code: string }>;
  departementByCode: Map<string, { code: string; code_region: string | null }>;
  communeByInsee: Map<string, { code_insee: string; code_departement: string | null }>;
  odonymeByCommune: Map<string, CommuneOdonymeRef[]>;
};

/** `ref_code` des cartes d'une catégorie. */
export function refCodesOf(cards: CardRow[], category: CardRow['category']): string[] {
  return cards.filter((card) => card.category === category).map((card) => card.ref_code);
}

/** Géographie d'une sélection à partir des référentiels indexés. */
export function geographyOf(cards: SelectedCards, refs: CardReferences): TableauGeography {
  return buildTableauGeography(cards, {
    region: cards.region ? (refs.regionByCode.get(cards.region.ref_code) ?? null) : null,
    departement: cards.departement
      ? (refs.departementByCode.get(cards.departement.ref_code) ?? null)
      : null,
    commune: cards.commune ? (refs.communeByInsee.get(cards.commune.ref_code) ?? null) : null,
    odonymes: cards.commune ? (refs.odonymeByCommune.get(cards.commune.ref_code) ?? []) : [],
  });
}

/** Planches d'une écriture listée, chacune avec son badge de concours. */
export function listedCards(
  cards: SelectedCards,
  noms: Map<string, string>,
  cardBadges: Map<string, CardBadge>,
) {
  const listed = (slot: TableauSlot, card: CardRow | null) =>
    card === null ? null : toListedSlotCard(noms, slot, card, cardBadges.get(card.id) ?? null);
  return {
    region: listed('REGION', cards.region),
    departement: listed('DEPARTEMENT', cards.departement),
    commune: listed('COMMUNE', cards.commune),
    rue: listed('RUE', cards.rue),
  };
}

/** Planches d'une écriture : les quatre emplacements sont garantis occupés. */
export function writtenCards(noms: Map<string, string>, cards: SelectedCards) {
  return {
    region: toSlotCard(noms, 'REGION', cards.region as CardRow),
    departement: toSlotCard(noms, 'DEPARTEMENT', cards.departement as CardRow),
    commune: toSlotCard(noms, 'COMMUNE', cards.commune as CardRow),
    rue: toSlotCard(noms, 'RUE', cards.rue as CardRow),
  };
}
