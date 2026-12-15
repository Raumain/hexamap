import type { Category, Rarity } from '@hexamap/shared';
import {
  keepPreviousData,
  type QueryClient,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { AUCTION_ERRORS } from '../content/market';
import { api } from './api';
import { collectionQueryKey } from './collection';
import { marketListingsQueryKey, myListingsQueryKey } from './market';
import { sessionQueryKey } from './session';
import { collectionStatsQueryKey, isApiErrorValue } from './tickets';

class AuctionApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'AuctionApiError';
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
  return { code: null, message: AUCTION_ERRORS.fallback };
}

function throwAuctionError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new AuctionApiError(info.message, info.code);
}

const auctionsQueryKey = ['auctions'] as const;
const auctionsListQueryKey = ['auctions', 'list'] as const;
const myAuctionsQueryKey = ['auctions', 'mine'] as const;
const auctionDetailQueryKey = (id: string) => ['auctions', 'detail', id] as const;

export interface AuctionFilters {
  category?: Category;
  rarity?: Rarity;
  limit: number;
  offset: number;
}

async function fetchAuctions(filters: AuctionFilters) {
  const { data, error } = await api.api.v1.market.auctions.get({
    query: {
      limit: filters.limit,
      offset: filters.offset,
      category: filters.category,
      rarity: filters.rarity,
    },
  });
  if (error) throwAuctionError(error);
  if (data && typeof data === 'object' && 'enabled' in data && 'auctions' in data) {
    return data;
  }
  throwAuctionError(data);
}

async function fetchMyAuctions() {
  const { data, error } = await api.api.v1.market.auctions.mine.get();
  if (error) throwAuctionError(error);
  if (
    data &&
    typeof data === 'object' &&
    'enabled' in data &&
    'selling' in data &&
    'bidding' in data
  ) {
    return data;
  }
  throwAuctionError(data);
}

async function fetchAuctionDetail(id: string) {
  const { data, error } = await api.api.v1.market.auctions({ id }).get();
  if (error) throwAuctionError(error);
  if (data && typeof data === 'object' && 'auction' in data && 'bids' in data) {
    return data;
  }
  throwAuctionError(data);
}

type AuctionsResult = NonNullable<Awaited<ReturnType<typeof fetchAuctions>>>;
export type AuctionView = AuctionsResult['auctions'][number];

export function auctionsListQueryOptions(filters: AuctionFilters) {
  return queryOptions({
    queryKey: [...auctionsListQueryKey, filters],
    queryFn: () => fetchAuctions(filters),
    staleTime: 10_000,
    retry: false,
    placeholderData: keepPreviousData,
  });
}

export const myAuctionsQueryOptions = queryOptions({
  queryKey: myAuctionsQueryKey,
  queryFn: fetchMyAuctions,
  staleTime: 10_000,
  retry: false,
});

export function auctionDetailQueryOptions(id: string) {
  return queryOptions({
    queryKey: auctionDetailQueryKey(id),
    queryFn: () => fetchAuctionDetail(id),
    staleTime: 5_000,
    retry: false,
  });
}

export interface CreateAuctionInput {
  readonly userCardId: string;
  readonly startPrice: number;
  readonly minIncrement: number;
  readonly durationHours: number;
}

async function createAuction(input: CreateAuctionInput) {
  const { data, error } = await api.api.v1.market.auctions.post(input);
  if (error) throwAuctionError(error);
  if (data && typeof data === 'object' && 'auction' in data) {
    return data;
  }
  throwAuctionError(data);
}

async function placeBid(id: string, amount: number) {
  const { data, error } = await api.api.v1.market.auctions({ id }).bids.post({ amount });
  if (error) throwAuctionError(error);
  if (data && typeof data === 'object' && 'auction' in data && 'balance' in data) {
    return data;
  }
  throwAuctionError(data);
}

async function cancelAuction(id: string) {
  const { data, error } = await api.api.v1.market.auctions({ id }).delete();
  if (error) throwAuctionError(error);
  if (data && typeof data === 'object' && 'cancelled' in data) {
    return data;
  }
  throwAuctionError(data);
}

function invalidateAuctionData(
  queryClient: QueryClient,
  options: { detailId?: string; transfer?: boolean } = {},
) {
  void queryClient.invalidateQueries({ queryKey: auctionsQueryKey });
  void queryClient.invalidateQueries({ queryKey: myAuctionsQueryKey });
  void queryClient.invalidateQueries({ queryKey: marketListingsQueryKey });
  void queryClient.invalidateQueries({ queryKey: myListingsQueryKey });
  void queryClient.invalidateQueries({ queryKey: collectionQueryKey });
  void queryClient.invalidateQueries({ queryKey: collectionStatsQueryKey });
  void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
  if (options.detailId !== undefined) {
    void queryClient.invalidateQueries({ queryKey: auctionDetailQueryKey(options.detailId) });
  }
  if (options.transfer) {
    void queryClient.invalidateQueries({ queryKey: ['tableaux'] });
  }
}

export function useCreateAuctionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateAuctionInput) => createAuction(input),
    onSuccess: () => invalidateAuctionData(queryClient),
  });
}

export function usePlaceBidMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: { id: string; amount: number }) =>
      placeBid(variables.id, variables.amount),
    onSuccess: (_data, variables) => invalidateAuctionData(queryClient, { detailId: variables.id }),
  });
}

export function useCancelAuctionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => cancelAuction(id),
    onSuccess: (_data, id) => invalidateAuctionData(queryClient, { detailId: id }),
  });
}

/** Message français par code stable ; le message serveur reste le repli. */
export function auctionErrorMessage(error: unknown): string {
  if (error instanceof AuctionApiError) {
    const mapped = error.code
      ? (AUCTION_ERRORS.codes as Record<string, string | undefined>)[error.code]
      : undefined;
    if (mapped !== undefined) return mapped;
    return error.message || AUCTION_ERRORS.fallback;
  }
  if (error instanceof Error) return AUCTION_ERRORS.unreachable;
  return AUCTION_ERRORS.fallback;
}
