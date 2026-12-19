import type { DisplayCategory, Rarity } from '@hexamap/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { meltErrorText } from '../content/atelier';
import { FALLBACK_MESSAGE } from '../content/messages';
import { api } from './api';
import { chargesQueryKey } from './charges';
import { collectionQueryKey } from './collection';
import { sessionQueryKey } from './session';
import { collectionStatsQueryKey, isApiErrorValue } from './tickets';

export const atelierQueryKey = ['atelier', 'groups'] as const;
const meltQueryKey = ['atelier', 'melt'] as const;

const UNREACHABLE_MESSAGE = 'Le cabinet n’a pas répondu. Réessayez.';

class AtelierApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'AtelierApiError';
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

function throwAtelierError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new AtelierApiError(info.message, info.code);
}

async function fetchAtelier() {
  const { data, error } = await api.api.v1.atelier.get();
  if (error) throwAtelierError(error);
  if (data && typeof data === 'object' && 'groups' in data) return data;
  throwAtelierError(data);
}

type AtelierResult = NonNullable<Awaited<ReturnType<typeof fetchAtelier>>>;
export type CraftGroup = AtelierResult['groups'][number];
export const atelierQueryOptions = queryOptions({
  queryKey: atelierQueryKey,
  queryFn: fetchAtelier,
  staleTime: 10_000,
  retry: false,
});

export interface CraftInput {
  readonly category: DisplayCategory;
  readonly refCode: string;
  readonly rarity: Rarity;
}

export async function craftCards(input: CraftInput) {
  const { data, error } = await api.api.v1.atelier.craft.post(input);
  if (error) throwAtelierError(error);
  if (data && typeof data === 'object' && 'craftedCard' in data) return data;
  throwAtelierError(data);
}

/**
 * La seule autorité sur un refus de fusion est le serveur : son message est rendu
 * tel quel (`CARD_ENGAGED` compris, qui dit combien de copies sont retenues et
 * pourquoi). Seuls les cas génériques — réseau coupé, échec sans corps — sont
 * réécrits ici.
 */
export function atelierErrorMessage(error: unknown): string {
  if (error instanceof AtelierApiError) return error.message;
  if (error instanceof Error) return UNREACHABLE_MESSAGE;
  return FALLBACK_MESSAGE;
}

async function fetchMelt() {
  const { data, error } = await api.api.v1.atelier.melt.get();
  if (error) throwAtelierError(error);
  if (data && typeof data === 'object' && 'enabled' in data && 'rarities' in data) {
    return data;
  }
  throwAtelierError(data);
}

type MeltStateResult = NonNullable<Awaited<ReturnType<typeof fetchMelt>>>;
export type MeltState = MeltStateResult;
export type MeltRarityState = MeltState['rarities'][number];

export const meltQueryOptions = queryOptions({
  queryKey: meltQueryKey,
  queryFn: fetchMelt,
  staleTime: 10_000,
  retry: false,
});

interface MeltInput {
  readonly rarity: Rarity;
}

async function meltDuplicates(input: MeltInput) {
  const { data, error } = await api.api.v1.atelier.melt.post(input);
  if (error) throwAtelierError(error);
  if (data && typeof data === 'object' && 'melted' in data && 'remainingEligible' in data) {
    return data;
  }
  throwAtelierError(data);
}

/** Traduit les refus de la fonte : le message serveur (chiffres réels) prime, sinon repli sur `content/atelier`. */
export function meltErrorMessage(error: unknown): string {
  if (error instanceof AtelierApiError) return meltErrorText(error.code, error.message);
  if (error instanceof Error) return UNREACHABLE_MESSAGE;
  return FALLBACK_MESSAGE;
}

export function useMeltDuplicatesMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: meltDuplicates,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: meltQueryKey });
      void queryClient.invalidateQueries({ queryKey: atelierQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionStatsQueryKey });
      void queryClient.invalidateQueries({ queryKey: chargesQueryKey });
      void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
    },
  });
}
