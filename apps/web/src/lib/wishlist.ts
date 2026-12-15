import type { WishlistCategory } from '@hexamap/shared';
import { type QueryClient, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { wishlistErrorMessageForCode } from '../content/wishlist';
import { api } from './api';
import { isApiErrorValue } from './tickets';

const REFERENCE_SEARCH_LIMIT = 20;
const MATCHES_PAGE_SIZE = 50;
const MATCHES_MAX_PAGES = 10;

class WishlistApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'WishlistApiError';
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
  return { code: null, message: wishlistErrorMessageForCode(null) };
}

function throwWishlistError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new WishlistApiError(info.message, info.code);
}

const wishlistQueryKey = ['wishlist', 'list'] as const;
const wishlistMatchesQueryKey = ['wishlist', 'matches'] as const;

export interface WishlistIdentity {
  category: WishlistCategory;
  refCode: string;
}

export function wishlistEntryKey(category: string, refCode: string): string {
  return `${category}:${refCode}`;
}

export function isWished(
  items: ReadonlyArray<{ category: string; refCode: string }> | undefined,
  category: string,
  refCode: string,
): boolean {
  if (items === undefined) return false;
  return items.some((item) => item.category === category && item.refCode === refCode);
}

async function fetchWishlist() {
  const { data, error } = await api.api.v1.wishlist.get();
  if (error) throwWishlistError(error);
  if (data && typeof data === 'object' && 'items' in data && 'limit' in data) {
    return data;
  }
  throwWishlistError(data);
}

type WishlistView = NonNullable<Awaited<ReturnType<typeof fetchWishlist>>>;
export type WishlistItem = WishlistView['items'][number];

export function wishlistQueryOptions() {
  return queryOptions({
    queryKey: wishlistQueryKey,
    queryFn: fetchWishlist,
    staleTime: 15_000,
    retry: false,
  });
}

async function fetchWishlistMatchesPage(query: { limit: number; cursor?: string }) {
  const { data, error } = await api.api.v1.wishlist.matches.get({ query });
  if (error) throwWishlistError(error);
  if (data && typeof data === 'object' && 'items' in data && 'nextCursor' in data) {
    return data;
  }
  throwWishlistError(data);
}

type WishlistMatchesPage = NonNullable<Awaited<ReturnType<typeof fetchWishlistMatchesPage>>>;
type WishlistMatchItem = WishlistMatchesPage['items'][number];

async function fetchWishlistMatches() {
  const items: WishlistMatchItem[] = [];
  let cursor: string | null = null;

  for (let page = 0; page < MATCHES_MAX_PAGES; page += 1) {
    const query: { limit: number; cursor?: string } = { limit: MATCHES_PAGE_SIZE };
    if (cursor !== null) query.cursor = cursor;
    const result = await fetchWishlistMatchesPage(query);
    items.push(...result.items);
    cursor = result.nextCursor;
    if (cursor === null) break;
  }

  return { items };
}

export function wishlistMatchesQueryOptions() {
  return queryOptions({
    queryKey: wishlistMatchesQueryKey,
    queryFn: fetchWishlistMatches,
    staleTime: 15_000,
    retry: false,
  });
}

async function addWishlistItem(input: WishlistIdentity) {
  const { data, error } = await api.api.v1.wishlist.post({
    category: input.category,
    refCode: input.refCode,
  });
  if (error) throwWishlistError(error);
  if (data && typeof data === 'object' && 'added' in data && 'item' in data) {
    return data;
  }
  throwWishlistError(data);
}

async function removeWishlistItem(input: WishlistIdentity) {
  const { data, error } = await api.api.v1
    .wishlist({ category: input.category })({ refCode: input.refCode })
    .delete();
  if (error) throwWishlistError(error);
  if (data && typeof data === 'object' && 'removed' in data) {
    return data;
  }
  throwWishlistError(data);
}

function invalidateWishlistQueries(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: wishlistQueryKey });
  void queryClient.invalidateQueries({ queryKey: wishlistMatchesQueryKey });
}

export function useAddWishlistItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: addWishlistItem,
    onSettled: () => invalidateWishlistQueries(queryClient),
  });
}

export function useRemoveWishlistItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: removeWishlistItem,
    onSettled: () => invalidateWishlistQueries(queryClient),
  });
}

export function wishlistErrorMessage(error: unknown): string {
  if (error instanceof WishlistApiError) {
    return wishlistErrorMessageForCode(error.code);
  }
  return error instanceof Error ? error.message : wishlistErrorMessageForCode(null);
}

async function fetchRefRegions() {
  const { data, error } = await api.api.v1.ref.regions.get();
  if (error) throwWishlistError(error);
  if (data && typeof data === 'object' && 'items' in data) {
    return data;
  }
  throwWishlistError(data);
}

export function refRegionsQueryOptions() {
  return queryOptions({
    queryKey: ['ref', 'regions'] as const,
    queryFn: fetchRefRegions,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

async function fetchRefDepartements() {
  const { data, error } = await api.api.v1.ref.departements.get();
  if (error) throwWishlistError(error);
  if (data && typeof data === 'object' && 'items' in data) {
    return data;
  }
  throwWishlistError(data);
}

export function refDepartementsQueryOptions() {
  return queryOptions({
    queryKey: ['ref', 'departements'] as const,
    queryFn: fetchRefDepartements,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

async function fetchRefCommunes(q: string) {
  const { data, error } = await api.api.v1.ref.communes.get({
    query: { q, limit: REFERENCE_SEARCH_LIMIT },
  });
  if (error) throwWishlistError(error);
  if (data && typeof data === 'object' && 'items' in data) {
    return data;
  }
  throwWishlistError(data);
}

export function refCommunesQueryOptions(q: string) {
  return queryOptions({
    queryKey: ['ref', 'communes', q] as const,
    queryFn: () => fetchRefCommunes(q),
    enabled: q.length >= 2,
    staleTime: 60_000,
    retry: false,
  });
}

async function fetchRefOdonymes(q: string) {
  const { data, error } = await api.api.v1.ref.odonymes.get({
    query: { q, limit: REFERENCE_SEARCH_LIMIT },
  });
  if (error) throwWishlistError(error);
  if (data && typeof data === 'object' && 'items' in data) {
    return data;
  }
  throwWishlistError(data);
}

export function refOdonymesQueryOptions(q: string) {
  return queryOptions({
    queryKey: ['ref', 'odonymes', q] as const,
    queryFn: () => fetchRefOdonymes(q),
    enabled: q.length >= 2,
    staleTime: 60_000,
    retry: false,
  });
}
