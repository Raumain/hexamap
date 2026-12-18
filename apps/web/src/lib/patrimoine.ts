import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { PATRIMOINE_ERRORS } from '../content/patrimoine';
import { api } from './api';
import { collectionQueryKey } from './collection';
import { collectionStatsQueryKey, isApiErrorValue } from './tickets';

const patrimoineQueryKey = ['patrimoine', 'monuments'] as const;
/** Alias explicite pour les invalidations centrées sur le catalogue. */
const monumentsQueryKey = patrimoineQueryKey;

class PatrimoineApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'PatrimoineApiError';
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
  return { code: null, message: PATRIMOINE_ERRORS.fallback };
}

function throwPatrimoineError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new PatrimoineApiError(info.message, info.code);
}

async function fetchPatrimoine() {
  const { data, error } = await api.api.v1.monuments.get();
  if (error) throwPatrimoineError(error);
  if (
    data &&
    typeof data === 'object' &&
    'enabled' in data &&
    'fragments' in data &&
    'drawCost' in data &&
    'monuments' in data
  ) {
    return data;
  }
  throwPatrimoineError(data);
}

type PatrimoineData = NonNullable<Awaited<ReturnType<typeof fetchPatrimoine>>>;
export type PatrimoineState = PatrimoineData;
export type MonumentView = PatrimoineData['monuments'][number];

export const patrimoineQueryOptions = queryOptions({
  queryKey: patrimoineQueryKey,
  queryFn: fetchPatrimoine,
  staleTime: 10_000,
  retry: false,
});

async function drawMonument() {
  const { data, error } = await api.api.v1.monuments.draw.post();
  if (error) throwPatrimoineError(error);
  if (
    data &&
    typeof data === 'object' &&
    'monument' in data &&
    'fragments' in data &&
    'cardId' in data
  ) {
    return data;
  }
  throwPatrimoineError(data);
}

export function useDrawPatrimoineMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => drawMonument(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: patrimoineQueryKey });
      void queryClient.invalidateQueries({ queryKey: monumentsQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionStatsQueryKey });
    },
  });
}

/** Message français par code stable ; le message serveur reste le repli. */
export function patrimoineErrorMessage(error: unknown): string {
  if (error instanceof PatrimoineApiError) {
    const codes: Record<string, string> = PATRIMOINE_ERRORS.codes;
    const mapped = error.code ? codes[error.code] : undefined;
    if (mapped) return mapped;
    return error.message;
  }
  if (error instanceof Error) return PATRIMOINE_ERRORS.unreachable;
  return PATRIMOINE_ERRORS.fallback;
}
