import type { PassportEntry, PassportResponse, PassportStats } from '@hexamap/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { PASSPORT_ERRORS } from '../content/passport';
import { api } from './api';
import { isApiErrorValue } from './tickets';

export interface CommuneCoeur {
  readonly codeInsee: string;
  readonly nom: string;
}

export interface PassportUpsertInput {
  readonly codeInsee: string;
  readonly visitedOn: string;
  readonly note?: string | null;
}

export interface PassportEntryResult {
  readonly entry: PassportEntry;
  readonly stats: PassportStats;
}

export interface PassportDeleteResult {
  readonly deleted: boolean;
  readonly stats: PassportStats;
}

export interface CommuneSearchItem {
  readonly codeInsee: string;
  readonly nom: string;
  readonly codeDepartement: string;
  readonly codeRegion: string;
  readonly population: number;
  readonly rarete: string;
}

class PassportApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'PassportApiError';
    this.code = code;
  }
}

function toApiErrorInfo(value: unknown): { code: string | null; message: string } {
  if (typeof value === 'object' && value !== null && 'value' in value) {
    const body = value.value;
    if (isApiErrorValue(body)) {
      return { code: body.code, message: body.message };
    }
  }
  if (isApiErrorValue(value)) {
    return { code: value.code, message: value.message };
  }
  return { code: null, message: PASSPORT_ERRORS.fallback };
}

function throwPassportError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new PassportApiError(info.message, info.code);
}

/** Message français par code stable ; le message serveur reste le repli. */
export function passportErrorMessage(error: unknown): string {
  if (error instanceof PassportApiError) {
    const codes: Record<string, string> = PASSPORT_ERRORS.codes;
    const mapped = error.code ? codes[error.code] : undefined;
    if (mapped) return mapped;
    return error.message;
  }
  if (error instanceof Error && error.message.length > 0) return error.message;
  return PASSPORT_ERRORS.unreachable;
}

const passportQueryKey = ['passport'] as const;

async function fetchPassport(): Promise<PassportResponse> {
  const { data, error } = await api.api.v1.passport.get();
  if (error) throwPassportError(error);
  if (
    data &&
    typeof data === 'object' &&
    'entries' in data &&
    'stats' in data &&
    'maxEntries' in data
  ) {
    return data;
  }
  throwPassportError(data);
}

export function passportQueryOptions() {
  return queryOptions({
    queryKey: passportQueryKey,
    queryFn: fetchPassport,
    staleTime: 15_000,
    retry: false,
  });
}

async function upsertPassportEntry(input: PassportUpsertInput): Promise<PassportEntryResult> {
  const { data, error } = await api.api.v1.passport.entries.post({
    codeInsee: input.codeInsee,
    visitedOn: input.visitedOn,
    note: input.note ?? null,
  });
  if (error) throwPassportError(error);
  if (data && typeof data === 'object' && 'entry' in data && 'stats' in data) {
    return data;
  }
  throwPassportError(data);
}

async function deletePassportEntry(codeInsee: string): Promise<PassportDeleteResult> {
  const { data, error } = await api.api.v1.passport.entries({ codeInsee }).delete();
  if (error) throwPassportError(error);
  if (data && typeof data === 'object' && 'deleted' in data && 'stats' in data) {
    return data;
  }
  throwPassportError(data);
}

export function useUpsertPassportEntryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PassportUpsertInput) => upsertPassportEntry(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: passportQueryKey });
    },
  });
}

export function useDeletePassportEntryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (codeInsee: string) => deletePassportEntry(codeInsee),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: passportQueryKey });
    },
  });
}

async function searchCommunes(q: string): Promise<CommuneSearchItem[]> {
  const { data, error } = await api.api.v1.ref.communes.get({
    query: { q, limit: 20 },
  });
  if (error) throwPassportError(error);
  if (data && typeof data === 'object' && 'items' in data) {
    return data.items;
  }
  throwPassportError(data);
}

export function passportCommuneSearchQueryOptions(q: string) {
  const trimmed = q.trim();
  return queryOptions({
    queryKey: ['passport', 'communes', trimmed] as const,
    queryFn: () => searchCommunes(trimmed),
    enabled: trimmed.length >= 2,
    staleTime: 60_000,
    retry: false,
  });
}
