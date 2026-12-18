import type { CircleTierId } from '@hexamap/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { CERCLES_ERRORS } from '../content/cercles';
import { api } from './api';
import { sessionQueryKey } from './session';
import { isApiErrorValue } from './tickets';

const circleMeQueryKey = ['circles', 'me'] as const;
const circleLeaderboardQueryKey = (limit: number, offset: number) =>
  ['circles', 'leaderboard', limit, offset] as const;

class CircleApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'CircleApiError';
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
  return { code: null, message: CERCLES_ERRORS.fallback };
}

function throwCircleError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new CircleApiError(info.message, info.code);
}

async function fetchMyCircle() {
  const { data, error } = await api.api.v1.circles.me.get();
  if (error) throwCircleError(error);
  if (data && typeof data === 'object' && 'enabled' in data && 'circle' in data) return data;
  throwCircleError(data);
}

async function fetchLeaderboard(limit: number, offset: number) {
  const { data, error } = await api.api.v1.circles.leaderboard.get({ query: { limit, offset } });
  if (error) throwCircleError(error);
  if (data && typeof data === 'object' && 'enabled' in data && 'leaderboard' in data) return data;
  throwCircleError(data);
}

type CircleMeData = Awaited<ReturnType<typeof fetchMyCircle>>;
export type CircleState = NonNullable<CircleMeData['circle']>;
export type CircleMember = CircleState['members'][number];
export type CircleLeaderboardData = Awaited<ReturnType<typeof fetchLeaderboard>>;
export type CircleLeaderboardEntry = CircleLeaderboardData['leaderboard'][number];

export const circleMeQueryOptions = queryOptions({
  queryKey: circleMeQueryKey,
  queryFn: fetchMyCircle,
  staleTime: 10_000,
  retry: false,
});

export function circleLeaderboardQueryOptions(limit: number, offset: number) {
  return queryOptions({
    queryKey: circleLeaderboardQueryKey(limit, offset),
    queryFn: () => fetchLeaderboard(limit, offset),
    staleTime: 10_000,
    retry: false,
  });
}

export interface CreateCircleInput {
  readonly name: string;
  readonly emblem: string;
}

async function createCircle(input: CreateCircleInput) {
  const { data, error } = await api.api.v1.circles.post(input);
  if (error) throwCircleError(error);
  if (data && typeof data === 'object' && 'circle' in data) return data;
  throwCircleError(data);
}

async function joinCircle(inviteCode: string) {
  const { data, error } = await api.api.v1.circles.join.post({ inviteCode });
  if (error) throwCircleError(error);
  if (data && typeof data === 'object' && 'circle' in data) return data;
  throwCircleError(data);
}

async function leaveCircle() {
  const { data, error } = await api.api.v1.circles.leave.post();
  if (error) throwCircleError(error);
  if (data && typeof data === 'object' && 'left' in data) return data;
  throwCircleError(data);
}

async function claimWeeklyReward(tierId?: CircleTierId) {
  const { data, error } = await api.api.v1.circles.weekly.claim.post(tierId ? { tierId } : {});
  if (error) throwCircleError(error);
  if (data && typeof data === 'object' && 'claimed' in data && 'balance' in data) return data;
  throwCircleError(data);
}

export function useCreateCircleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCircleInput) => createCircle(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: circleMeQueryKey });
      void queryClient.invalidateQueries({ queryKey: ['circles', 'leaderboard'] });
    },
  });
}

export function useJoinCircleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (inviteCode: string) => joinCircle(inviteCode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: circleMeQueryKey });
      void queryClient.invalidateQueries({ queryKey: ['circles', 'leaderboard'] });
    },
  });
}

export function useLeaveCircleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => leaveCircle(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: circleMeQueryKey });
      void queryClient.invalidateQueries({ queryKey: ['circles', 'leaderboard'] });
    },
  });
}

export function useClaimWeeklyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tierId?: CircleTierId) => claimWeeklyReward(tierId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: circleMeQueryKey });
      void queryClient.invalidateQueries({ queryKey: ['circles', 'leaderboard'] });
      void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
    },
  });
}

/** Message français par code stable ; le message serveur reste le repli. */
export function circleErrorMessage(error: unknown): string {
  if (error instanceof CircleApiError) {
    const codes: Record<string, string> = CERCLES_ERRORS.codes;
    const mapped = error.code ? codes[error.code] : undefined;
    if (mapped) return mapped;
    return error.message;
  }
  if (error instanceof Error) return CERCLES_ERRORS.unreachable;
  return CERCLES_ERRORS.fallback;
}
