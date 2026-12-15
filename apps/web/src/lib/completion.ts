import type { CompletionRewardsClaimResult, CompletionRewardsView } from '@hexamap/shared';
import { type QueryClient, queryOptions } from '@tanstack/react-query';
import { completionErrorMessageForCode } from '../content/completion';
import { api } from './api';
import { notificationsQueryKey, unreadQueryKey } from './notifications';
import { sessionQueryKey } from './session';
import { isApiErrorValue } from './tickets';

const completionRewardsQueryKey = ['completion', 'rewards'] as const;

class CompletionApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'CompletionApiError';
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
  return { code: null, message: completionErrorMessageForCode(null) };
}

function throwCompletionError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new CompletionApiError(info.message, info.code);
}

async function fetchCompletionRewards(): Promise<CompletionRewardsView> {
  const { data, error } = await api.api.v1.completion.rewards.get();
  if (error) throwCompletionError(error);
  if (
    data &&
    typeof data === 'object' &&
    'enabled' in data &&
    'eligible' in data &&
    'claimed' in data
  ) {
    return data;
  }
  throwCompletionError(data);
}

export function completionRewardsQueryOptions() {
  return queryOptions({
    queryKey: completionRewardsQueryKey,
    queryFn: fetchCompletionRewards,
    staleTime: 15_000,
    retry: false,
  });
}

export async function claimCompletionRewards(): Promise<CompletionRewardsClaimResult> {
  const { data, error } = await api.api.v1.completion.rewards.claim.post();
  if (error) throwCompletionError(error);
  if (data && typeof data === 'object' && 'claimed' in data && 'totalEcus' in data) {
    return data;
  }
  throwCompletionError(data);
}

/**
 * Après réclamation, tout ce que le serveur a touché se relit : les
 * récompenses, la session (bourse), le Guichet et son compteur non lu.
 */
export function invalidateCompletionRewardsQueries(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: completionRewardsQueryKey });
  void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
  void queryClient.invalidateQueries({ queryKey: notificationsQueryKey });
  void queryClient.invalidateQueries({ queryKey: unreadQueryKey });
}

export function completionErrorMessage(error: unknown): string {
  if (error instanceof CompletionApiError) {
    return completionErrorMessageForCode(error.code);
  }
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return completionErrorMessageForCode(null);
}
