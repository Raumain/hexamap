import type {
  Category,
  Rarity,
  TableauAlignment,
  TableauGeography,
  TableauSlot,
} from '@hexamap/shared';
import { hasConstrainingSelection, TABLEAU_SLOTS } from '@hexamap/shared';
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api } from './api';
import type { CollectionCard } from './collection';
import type { UnlockedSecret } from './secrets';
import { isApiErrorValue } from './tickets';

const FALLBACK_MESSAGE = 'Une erreur est survenue. Réessayez.';

export class TableauApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'TableauApiError';
    this.code = code;
  }
}

function toApiErrorInfo(value: unknown): { code: string | null; message: string } {
  // Eden renvoie `error` sous la forme `{ status, value }` ; l'extraction suit.
  if (typeof value === 'object' && value !== null && 'value' in value) {
    const body = value.value;
    if (isApiErrorValue(body)) {
      return { code: body.code, message: body.message };
    }
  }
  if (isApiErrorValue(value)) {
    return { code: value.code, message: value.message };
  }
  return { code: null, message: FALLBACK_MESSAGE };
}

function throwTableauError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new TableauApiError(info.message, info.code);
}

export interface TableauPreviewIds {
  regionCardId: string | null;
  departementCardId: string | null;
  communeCardId: string | null;
  rueCardId: string | null;
}

export interface TableauPreview {
  geography: TableauGeography;
  alignment: TableauAlignment;
  total: number | null;
  complete: boolean;
}

export interface TableauSlotCard {
  id: string;
  category: Category;
  refCode: string;
  nom: string;
  rarity: Rarity;
  score: number;
  locked: boolean;
  slot: TableauSlot;
}

export interface TableauEligibility {
  eligible: boolean;
  retryFromPeriod: string | null;
}

export interface CreatedTableau {
  id: string;
  name: string;
  createdAt: string;
  eligibility: TableauEligibility;
  cards: {
    region: TableauSlotCard;
    departement: TableauSlotCard;
    commune: TableauSlotCard;
    rue: TableauSlotCard;
  };
  alignment: TableauAlignment;
  total: number;
  /** Les secrets débloqués par **cette** écriture ; vide si rien de neuf. */
  unlocked: UnlockedSecret[];
}

export interface CreateTableauInput {
  name?: string;
  regionCardId: string;
  departementCardId: string;
  communeCardId: string;
  rueCardId: string;
}

export function tableauPreviewQueryKey(ids: TableauPreviewIds) {
  return [
    'tableaux',
    'preview',
    ids.regionCardId ?? null,
    ids.departementCardId ?? null,
    ids.communeCardId ?? null,
    ids.rueCardId ?? null,
  ] as const;
}

export function selectionToPreviewIds(
  selection: Partial<Record<TableauSlot, CollectionCard>>,
): TableauPreviewIds {
  return {
    regionCardId: selection.REGION?.id ?? null,
    departementCardId: selection.DEPARTEMENT?.id ?? null,
    communeCardId: selection.COMMUNE?.id ?? null,
    rueCardId: selection.RUE?.id ?? null,
  };
}

export async function fetchTableauPreview(ids: TableauPreviewIds): Promise<TableauPreview> {
  const { data, error } = await api.api.v1.tableaux.preview.get({
    query: {
      regionCardId: ids.regionCardId ?? undefined,
      departementCardId: ids.departementCardId ?? undefined,
      communeCardId: ids.communeCardId ?? undefined,
      rueCardId: ids.rueCardId ?? undefined,
    },
  });
  if (error) throwTableauError(error);
  if (data && typeof data === 'object' && 'geography' in data) {
    return data;
  }
  throwTableauError(data);
}

export function tableauPreviewQueryOptions(
  selection: Partial<Record<TableauSlot, CollectionCard>>,
) {
  const ids = selectionToPreviewIds(selection);
  return queryOptions({
    queryKey: tableauPreviewQueryKey(ids),
    queryFn: () => fetchTableauPreview(ids),
    enabled:
      ids.regionCardId !== null ||
      ids.departementCardId !== null ||
      ids.communeCardId !== null ||
      ids.rueCardId !== null,
    staleTime: 10_000,
    retry: false,
    placeholderData: keepPreviousData,
  });
}

export interface TableauCandidates {
  slot: TableauSlot;
  considered: boolean;
  cardIds: string[];
}

/** Emplacement → champ d'identifiant correspondant dans `TableauPreviewIds`. */
export const SLOT_CARD_ID_KEYS: Record<TableauSlot, keyof TableauPreviewIds> = {
  REGION: 'regionCardId',
  DEPARTEMENT: 'departementCardId',
  COMMUNE: 'communeCardId',
  RUE: 'rueCardId',
};

export function tableauCandidatesQueryKey(slot: TableauSlot | null, ids: TableauPreviewIds) {
  return [
    'tableaux',
    'candidates',
    slot,
    ids.regionCardId ?? null,
    ids.departementCardId ?? null,
    ids.communeCardId ?? null,
    ids.rueCardId ?? null,
  ] as const;
}

export async function fetchTableauCandidates(
  slot: TableauSlot,
  ids: TableauPreviewIds,
): Promise<TableauCandidates> {
  const { data, error } = await api.api.v1.tableaux.candidates.get({
    query: {
      slot,
      regionCardId: ids.regionCardId ?? undefined,
      departementCardId: ids.departementCardId ?? undefined,
      communeCardId: ids.communeCardId ?? undefined,
      rueCardId: ids.rueCardId ?? undefined,
    },
  });
  if (error) throwTableauError(error);
  if (data && typeof data === 'object' && 'cardIds' in data) {
    return data;
  }
  throwTableauError(data);
}

/**
 * Candidats compatibles pour l'emplacement visé. L'identifiant de cet emplacement
 * est annulé avant l'appel : le tiroir sert aussi à remplacer une carte déjà
 * choisie, donc sa propre carte doit être comparée aux autres, pas à elle-même.
 * Aucun `placeholderData` : un `considered: false` doit être indiscutable.
 */
export function tableauCandidatesQueryOptions(
  slot: TableauSlot | null,
  selection: Partial<Record<TableauSlot, CollectionCard>>,
) {
  const ids = selectionToPreviewIds(selection);
  const target = slot;
  if (target !== null) {
    ids[SLOT_CARD_ID_KEYS[target]] = null;
  }
  const filled = new Set<TableauSlot>(
    TABLEAU_SLOTS.filter((entry) => ids[SLOT_CARD_ID_KEYS[entry]] !== null),
  );
  return queryOptions({
    queryKey: tableauCandidatesQueryKey(target, ids),
    queryFn: () => {
      if (target === null) {
        throw new Error('Aucun emplacement ouvert : les candidats ne sont pas calculables.');
      }
      return fetchTableauCandidates(target, ids);
    },
    enabled: target !== null && hasConstrainingSelection(target, filled),
    staleTime: 10_000,
    retry: false,
  });
}

export async function createTableau(input: CreateTableauInput): Promise<CreatedTableau> {
  const { data, error } = await api.api.v1.tableaux.post(input);
  if (error) throwTableauError(error);
  if (data && typeof data === 'object' && 'tableau' in data) {
    return data.tableau;
  }
  throwTableauError(data);
}

export interface UpdateTableauInput {
  name?: string;
  regionCardId?: string;
  departementCardId?: string;
  communeCardId?: string;
  rueCardId?: string;
}

export async function updateTableau(
  id: string,
  input: UpdateTableauInput,
): Promise<CreatedTableau> {
  const { data, error } = await api.api.v1.tableaux({ id }).patch(input);
  if (error) throwTableauError(error);
  if (data && typeof data === 'object' && 'tableau' in data) {
    return data.tableau;
  }
  throwTableauError(data);
}

export async function deleteTableau(id: string): Promise<void> {
  const { error } = await api.api.v1.tableaux({ id }).delete();
  if (error) throwTableauError(error);
}

export function tableauErrorMessage(error: unknown): string {
  if (error instanceof TableauApiError) {
    switch (error.code) {
      case 'CARD_NOT_OWNED':
        return 'Vous ne possédez plus ces cartes ou elles sont verrouillées.';
      case 'INVALID_CARD_SET':
        return 'Cette combinaison de cartes est invalide.';
      case 'TABLEAU_NOT_FOUND':
        return 'Ce tableau n’existe plus.';
      default:
        break;
    }
  }
  return error instanceof Error ? error.message : FALLBACK_MESSAGE;
}

export const tableauxListQueryKey = ['tableaux', 'list'] as const;

export async function fetchTableaux() {
  const { data, error } = await api.api.v1.tableaux.get();
  if (error) throwTableauError(error);
  if (data && typeof data === 'object' && 'items' in data) {
    return data;
  }
  throwTableauError(data);
}

export type TableauxListResult = NonNullable<Awaited<ReturnType<typeof fetchTableaux>>>;
export type TableauListItem = TableauxListResult['items'][number];

export const tableauxQueryOptions = queryOptions({
  queryKey: tableauxListQueryKey,
  queryFn: fetchTableaux,
  staleTime: 15_000,
  retry: false,
});
