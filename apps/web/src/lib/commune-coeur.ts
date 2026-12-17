import { queryOptions } from '@tanstack/react-query';
import { COMMUNE_COEUR_ERRORS } from '../content/commune-coeur';
import { api } from './api';
import { isApiErrorValue } from './tickets';

export interface CommuneCoeur {
  readonly codeInsee: string;
  readonly nom: string;
}

export interface CommuneSearchItem {
  readonly codeInsee: string;
  readonly nom: string;
  readonly codeDepartement: string;
  readonly codeRegion: string;
  readonly population: number;
  readonly rarete: string;
}

class CommuneCoeurApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'CommuneCoeurApiError';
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
  return { code: null, message: COMMUNE_COEUR_ERRORS.fallback };
}

function throwCommuneCoeurError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new CommuneCoeurApiError(info.message, info.code);
}

/** Message français par code stable ; le message serveur reste le repli. */
export function communeCoeurErrorMessage(error: unknown): string {
  if (error instanceof CommuneCoeurApiError) {
    const codes: Record<string, string> = COMMUNE_COEUR_ERRORS.codes;
    const mapped = error.code ? codes[error.code] : undefined;
    if (mapped) return mapped;
    return error.message;
  }
  if (error instanceof Error && error.message.length > 0) return error.message;
  return COMMUNE_COEUR_ERRORS.unreachable;
}

async function searchCommunes(q: string): Promise<CommuneSearchItem[]> {
  const { data, error } = await api.api.v1.ref.communes.get({
    query: { q, limit: 20 },
  });
  if (error) throwCommuneCoeurError(error);
  if (data && typeof data === 'object' && 'items' in data) {
    return data.items;
  }
  throwCommuneCoeurError(data);
}

export function communeCoeurSearchQueryOptions(q: string) {
  const trimmed = q.trim();
  return queryOptions({
    queryKey: ['commune-coeur', 'communes', trimmed] as const,
    queryFn: () => searchCommunes(trimmed),
    enabled: trimmed.length >= 2,
    staleTime: 60_000,
    retry: false,
  });
}
