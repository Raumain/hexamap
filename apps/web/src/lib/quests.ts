import type { DailyQuestKey } from '@hexamap/shared';
import { type QueryClient, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { questErrorMessageForCode } from '../content/quetes';
import { api } from './api';
import { chargesQueryKey } from './charges';
import { notificationsQueryKey, unreadQueryKey } from './notifications';
import { sessionQueryKey } from './session';
import { isApiErrorValue } from './tickets';

const questsQueryKey = ['quests', 'daily'] as const;

class QuestApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'QuestApiError';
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
  return { code: null, message: questErrorMessageForCode(null) };
}

function throwQuestError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new QuestApiError(info.message, info.code);
}

async function fetchDailyQuests() {
  const { data, error } = await api.api.v1.quests.daily.get();
  if (error) throwQuestError(error);
  if (data && typeof data === 'object' && 'enabled' in data) {
    return data;
  }
  throwQuestError(data);
}

export type DailyQuestsView = NonNullable<Awaited<ReturnType<typeof fetchDailyQuests>>>;
export type DailyQuestView = DailyQuestsView['quests'][number];

async function claimDailyQuest(key: DailyQuestKey) {
  const { data, error } = await api.api.v1.quests.daily({ key }).claim.post();
  if (error) throwQuestError(error);
  if (data && typeof data === 'object' && 'claimed' in data) {
    return data;
  }
  throwQuestError(data);
}

export function questsQueryOptions() {
  return queryOptions({
    queryKey: questsQueryKey,
    queryFn: fetchDailyQuests,
    staleTime: 15_000,
    retry: false,
  });
}

/**
 * Après une réclamation, tout ce que le serveur a touché se relit : les quêtes,
 * mais aussi le solde de la session, les charges et le Guichet (liste et
 * compteur non lu). Aucune mise à jour optimiste.
 */
function invalidateQuestQueries(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: questsQueryKey });
  void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
  void queryClient.invalidateQueries({ queryKey: chargesQueryKey });
  void queryClient.invalidateQueries({ queryKey: notificationsQueryKey });
  void queryClient.invalidateQueries({ queryKey: unreadQueryKey });
}

export function useClaimDailyQuest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (key: DailyQuestKey) => claimDailyQuest(key),
    onSettled: () => invalidateQuestQueries(queryClient),
  });
}

export function questsErrorMessage(error: unknown): string {
  if (error instanceof QuestApiError) {
    return questErrorMessageForCode(error.code);
  }
  return error instanceof Error ? error.message : questErrorMessageForCode(null);
}
