import type { DictionaryCategory } from '@hexamap/shared';
import { queryOptions } from '@tanstack/react-query';
import { FALLBACK_MESSAGE } from '../content/messages';
import { api } from './api';
import { isApiErrorValue } from './tickets';

/**
 * Le dictionnaire local, lu par une route **de développement**. Aucune donnée de
 * joueur : le référentiel et ses liens, toujours paginés côté serveur.
 */

export interface DictionarySearchInput {
  category: DictionaryCategory;
  q: string;
  limit: number;
  offset: number;
}

export interface DictionaryEntityInput {
  category: DictionaryCategory;
  refCode: string;
}

export interface DictionaryLinksInput extends DictionaryEntityInput {
  q: string;
  limit: number;
  offset: number;
}

function messageOf(error: unknown): string {
  // Eden renvoie `error` sous la forme `{ status, value }` ; l'extraction suit.
  if (typeof error === 'object' && error !== null && 'value' in error) {
    const body = (error as { value: unknown }).value;
    if (isApiErrorValue(body)) return body.message;
  }
  if (isApiErrorValue(error)) return error.message;
  return FALLBACK_MESSAGE;
}

async function fetchDictionarySearch({ category, q, limit, offset }: DictionarySearchInput) {
  const { data, error } = await api.api.v1.dictionary.search.get({
    query: { category, q, limit, offset },
  });
  if (error) throw new Error(messageOf(error));
  if (data && typeof data === 'object' && 'items' in data) return data;
  throw new Error(FALLBACK_MESSAGE);
}

async function fetchDictionaryEntity({ category, refCode }: DictionaryEntityInput) {
  const { data, error } = await api.api.v1.dictionary({ category })({ refCode }).get();
  if (error) throw new Error(messageOf(error));
  if (data && typeof data === 'object' && 'entity' in data) return data;
  throw new Error(FALLBACK_MESSAGE);
}

async function fetchDictionaryLinks({ category, refCode, q, limit, offset }: DictionaryLinksInput) {
  const { data, error } = await api.api.v1
    .dictionary({ category })({ refCode })
    .links.get({ query: { q, limit, offset } });
  if (error) throw new Error(messageOf(error));
  if (data && typeof data === 'object' && 'items' in data) return data;
  throw new Error(FALLBACK_MESSAGE);
}

type DictionarySearchResult = Awaited<ReturnType<typeof fetchDictionarySearch>>;
export type DictionaryEntity = DictionarySearchResult['items'][number];

type DictionaryEntityResult = Awaited<ReturnType<typeof fetchDictionaryEntity>>;
export type DictionaryRarityRow = DictionaryEntityResult['rarityRows'][number];

export const DEFAULT_DICTIONNAIRE_SEARCH: {
  category: DictionaryCategory;
  q: string;
  offset: number;
} = { category: 'RUE', q: '', offset: 0 };

export const dictionarySearchQueryOptions = (input: DictionarySearchInput) =>
  queryOptions({
    queryKey: ['dictionary', 'search', input.category, input.q, input.limit, input.offset],
    queryFn: () => fetchDictionarySearch(input),
    staleTime: 30_000,
    retry: false,
  });

export const dictionaryEntityQueryOptions = (input: DictionaryEntityInput) =>
  queryOptions({
    queryKey: ['dictionary', 'entity', input.category, input.refCode],
    queryFn: () => fetchDictionaryEntity(input),
    staleTime: 30_000,
    retry: false,
  });

export const dictionaryLinksQueryOptions = (input: DictionaryLinksInput) =>
  queryOptions({
    queryKey: [
      'dictionary',
      'links',
      input.category,
      input.refCode,
      input.q,
      input.limit,
      input.offset,
    ],
    queryFn: () => fetchDictionaryLinks(input),
    staleTime: 30_000,
    retry: false,
  });

export function dictionaryErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : FALLBACK_MESSAGE;
}
