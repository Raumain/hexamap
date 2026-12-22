import { hasConstrainingSelection, type TableauGeography, type TableauSlot } from '@hexamap/shared';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import {
  assertSlotsMatch,
  filledSlots,
  indexCards,
  intersectCodes,
  ownsAll,
  requestedSlots,
  type SlotIds,
  selectionOf,
  singleCode,
} from '../lib/tableau-validation';
import { loadOwnedCardRows } from './tableau-cards';
import { resolveTableauGeography } from './tableau-geography';

/** Départements d'une région ; ensemble vide si la région est inconnue. */
async function departementCodesOfRegion(regionCode: string | null): Promise<Set<string>> {
  if (regionCode === null) {
    return new Set<string>();
  }
  const rows = await db
    .selectFrom('ref_departements')
    .select('code')
    .where('code_region', '=', regionCode)
    .execute();
  return new Set(rows.map((row) => row.code));
}

/** Communes d'un département ; ensemble vide si le département est inconnu. */
async function communeCodesOfDepartement(departementCode: string | null): Promise<Set<string>> {
  if (departementCode === null) {
    return new Set<string>();
  }
  const rows = await db
    .selectFrom('ref_communes')
    .select('code_insee')
    .where('code_departement', '=', departementCode)
    .execute();
  return new Set(rows.map((row) => row.code_insee));
}

/** Communes où une rue est présente ; ensemble vide si l'odonyme est inconnu. */
async function communeCodesOfOdonyme(odonymeId: string | null): Promise<Set<string>> {
  if (odonymeId === null) {
    return new Set<string>();
  }
  const rows = await db
    .selectFrom('commune_odonymes')
    .select('code_insee')
    .where('odonyme_id', '=', odonymeId)
    .execute();
  return new Set(rows.map((row) => row.code_insee));
}

/** Odonymes d'une commune ; ensemble vide si la commune est inconnue. */
async function odonymeIdsOfCommune(communeInsee: string | null): Promise<Set<string>> {
  if (communeInsee === null) {
    return new Set<string>();
  }
  const rows = await db
    .selectFrom('commune_odonymes')
    .select('odonyme_id')
    .where('code_insee', '=', communeInsee)
    .execute();
  return new Set(rows.map((row) => String(row.odonyme_id)));
}

/** Contrainte imposée au slot REGION par le département déjà posé. */
function regionConstraints(
  filled: ReadonlySet<TableauSlot>,
  geography: TableauGeography,
): Set<string>[] {
  return filled.has('DEPARTEMENT') ? [singleCode(geography.departementRegionCode)] : [];
}

/** Contraintes imposées au slot DEPARTEMENT par la région et la commune posées. */
async function departementConstraints(
  filled: ReadonlySet<TableauSlot>,
  geography: TableauGeography,
): Promise<Set<string>[]> {
  const constraints: Set<string>[] = [];
  if (filled.has('REGION')) {
    constraints.push(await departementCodesOfRegion(geography.regionCode));
  }
  if (filled.has('COMMUNE')) {
    constraints.push(singleCode(geography.communeDepartementCode));
  }
  return constraints;
}

/** Contraintes imposées au slot COMMUNE par le département et la rue posés. */
async function communeConstraints(
  filled: ReadonlySet<TableauSlot>,
  geography: TableauGeography,
): Promise<Set<string>[]> {
  const constraints: Set<string>[] = [];
  if (filled.has('DEPARTEMENT')) {
    constraints.push(await communeCodesOfDepartement(geography.departementCode));
  }
  if (filled.has('RUE')) {
    constraints.push(await communeCodesOfOdonyme(geography.rueOdonymeId));
  }
  return constraints;
}

/** Contrainte imposée au slot RUE par la commune posée. */
async function rueConstraints(
  filled: ReadonlySet<TableauSlot>,
  geography: TableauGeography,
): Promise<Set<string>[]> {
  return filled.has('COMMUNE') ? [await odonymeIdsOfCommune(geography.communeInsee)] : [];
}

/** Contraintes de `ref_code` qu'un emplacement rempli impose au tiroir visé. */
async function loadCandidateConstraints(
  slot: TableauSlot,
  filled: ReadonlySet<TableauSlot>,
  geography: TableauGeography,
): Promise<Set<string>[]> {
  if (slot === 'REGION') {
    return regionConstraints(filled, geography);
  }
  if (slot === 'DEPARTEMENT') {
    return departementConstraints(filled, geography);
  }
  if (slot === 'COMMUNE') {
    return communeConstraints(filled, geography);
  }
  return rueConstraints(filled, geography);
}

/** Identifiants des cartes du joueur compatibles avec les codes autorisés. */
async function loadCandidateCardIds(
  userId: string,
  slot: TableauSlot,
  refCodes: readonly string[],
): Promise<string[]> {
  const candidates = await db
    .selectFrom('user_cards')
    .select('id')
    .where('user_id', '=', userId)
    .where('category', '=', slot)
    .where('ref_code', 'in', [...refCodes])
    .execute();
  return candidates.map((row) => row.id);
}

/**
 * Cas d'usage `GET /tableaux/candidates` : cartes du joueur compatibles avec
 * les emplacements déjà posés, pour le tiroir d'un slot.
 */
export async function loadTableauCandidates(
  userId: string,
  slot: TableauSlot,
  query: SlotIds,
): Promise<{ slot: TableauSlot; considered: boolean; cardIds: string[] }> {
  // L'identifiant fourni pour l'emplacement visé est ignoré : le tiroir sert
  // aussi à remplacer une carte déjà posée, qui ne doit pas se contraindre
  // elle-même. L'objet reçu n'est jamais muté.
  const idsBySlot: SlotIds = { ...query };
  idsBySlot[slot] = undefined;

  const ids = requestedSlots(idsBySlot).map(([, id]) => id);
  const byId = indexCards(await loadOwnedCardRows(userId, ids));

  if (!ownsAll(ids, byId)) {
    throw new HttpError(403, 'CARD_NOT_OWNED', 'Carte introuvable dans votre collection.');
  }

  const cards = selectionOf(byId, idsBySlot);
  assertSlotsMatch(cards);

  const filled = filledSlots(cards);
  if (!hasConstrainingSelection(slot, filled)) {
    return { slot, considered: false, cardIds: [] };
  }

  const geography = await resolveTableauGeography(cards);
  const allowed = intersectCodes(await loadCandidateConstraints(slot, filled, geography));

  // Une valeur géographique absente (ligne de référence manquante) rend la
  // comparaison impossible : l'ensemble est vide, mais `considered` reste vrai.
  if (allowed === null || allowed.size === 0) {
    return { slot, considered: true, cardIds: [] };
  }

  // Aucun filtre sur `locked` : cet endpoint décrit la compatibilité,
  // l'éligibilité (verrou, emplacement) reste au client.
  const cardIds = await loadCandidateCardIds(userId, slot, [...allowed]);

  return { slot, considered: true, cardIds };
}
