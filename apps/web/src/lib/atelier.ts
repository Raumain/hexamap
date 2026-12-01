import type { Category, Rarity } from '@hexamap/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from './api';
import { isApiErrorValue } from './tickets';

export const atelierQueryKey = ['atelier', 'groups'] as const;

const FALLBACK_MESSAGE = 'Une erreur est survenue. Réessayez.';
const UNREACHABLE_MESSAGE = 'Le cabinet n’a pas répondu. Réessayez.';

export class AtelierApiError extends Error {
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

export async function fetchAtelier() {
  const { data, error } = await api.api.v1.atelier.get();
  if (error) throwAtelierError(error);
  if (data && typeof data === 'object' && 'groups' in data) return data;
  throwAtelierError(data);
}

export type AtelierResult = NonNullable<Awaited<ReturnType<typeof fetchAtelier>>>;
export type CraftGroup = AtelierResult['groups'][number];
export type CraftSummary = AtelierResult['summary'];

export const atelierQueryOptions = queryOptions({
  queryKey: atelierQueryKey,
  queryFn: fetchAtelier,
  staleTime: 10_000,
  retry: false,
});

export interface CraftInput {
  readonly category: Category;
  readonly refCode: string;
  readonly rarity: Rarity;
}

export async function craftCards(input: CraftInput) {
  const { data, error } = await api.api.v1.atelier.craft.post(input);
  if (error) throwAtelierError(error);
  if (data && typeof data === 'object' && 'craftedCard' in data) return data;
  throwAtelierError(data);
}

export type CraftResult = NonNullable<Awaited<ReturnType<typeof craftCards>>>;

/**
 * La seule autorité sur un refus de fonte est le serveur : son message est rendu
 * tel quel (`CARD_ENGAGED` compris, qui dit combien de copies sont retenues et
 * pourquoi). Seuls les cas génériques — réseau coupé, échec sans corps — sont
 * réécrits ici.
 */
export function atelierErrorMessage(error: unknown): string {
  if (error instanceof AtelierApiError) return error.message;
  if (error instanceof Error) return UNREACHABLE_MESSAGE;
  return FALLBACK_MESSAGE;
}
