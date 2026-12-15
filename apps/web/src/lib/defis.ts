import type { GeoQuestionAnswer } from '@hexamap/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { DEFIS_ERRORS } from '../content/defis';
import { api } from './api';
import { sessionQueryKey } from './session';
import { isApiErrorValue } from './tickets';

const challengesDailyQueryKey = ['challenges', 'daily'] as const;
const challengesDuelsQueryKey = ['challenges', 'duels'] as const;
const challengeDuelQueryKey = (id: string) => ['challenges', 'duels', 'detail', id] as const;
const duelPreviewQueryKey = (opponentId: string) =>
  ['challenges', 'duels', 'preview', opponentId] as const;

class DefisApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'DefisApiError';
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
  return { code: null, message: DEFIS_ERRORS.fallback };
}

function throwDefisError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new DefisApiError(info.message, info.code);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAnswerList(value: unknown): value is GeoQuestionAnswer[] {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) =>
        isRecord(entry) &&
        typeof entry.questionId === 'string' &&
        typeof entry.optionId === 'string',
    )
  );
}

function isDuelReview(value: unknown): value is GeoDuelReview {
  if (!isRecord(value)) return false;
  const { questions, correctAnswers, challengerAnswers, opponentAnswers } = value;
  return (
    Array.isArray(questions) &&
    isRecord(correctAnswers) &&
    Object.values(correctAnswers).every((answer) => typeof answer === 'string') &&
    isAnswerList(challengerAnswers) &&
    (opponentAnswers === null || isAnswerList(opponentAnswers))
  );
}

async function fetchDaily() {
  const { data, error } = await api.api.v1.challenges.daily.get();
  if (error) throwDefisError(error);
  if (data && typeof data === 'object' && 'enabled' in data && 'day' in data) return data;
  throwDefisError(data);
}

async function fetchDuels() {
  const { data, error } = await api.api.v1.challenges.duels.get();
  if (error) throwDefisError(error);
  if (data && typeof data === 'object' && 'duels' in data && 'enabled' in data) return data;
  throwDefisError(data);
}

async function fetchDuel(id: string) {
  const { data, error } = await api.api.v1.challenges.duels({ id }).get();
  if (error) throwDefisError(error);
  if (
    data &&
    typeof data === 'object' &&
    'duel' in data &&
    'questions' in data &&
    'review' in data &&
    Array.isArray(data.questions) &&
    (data.review === null || isDuelReview(data.review))
  ) {
    return data;
  }
  throwDefisError(data);
}

async function fetchDuelPreview(opponentId: string) {
  const { data, error } = await api.api.v1.challenges['duel-preview'].get({
    query: { opponentId },
  });
  if (error) throwDefisError(error);
  if (
    data &&
    typeof data === 'object' &&
    'questions' in data &&
    'token' in data &&
    Array.isArray(data.questions) &&
    typeof data.token === 'string' &&
    data.token.length > 0
  ) {
    return data;
  }
  throwDefisError(data);
}

type DailyData = Awaited<ReturnType<typeof fetchDaily>>;
type DuelsData = Awaited<ReturnType<typeof fetchDuels>>;
type DuelData = Awaited<ReturnType<typeof fetchDuel>>;
type CreatedDuelData = Awaited<ReturnType<typeof createDuel>>;

export type GeoDailyResult = NonNullable<DailyData['result']>;
export type GeoQuestion = DailyData['questions'][number];
export type GeoDuel = DuelsData['duels'][number];
export type GeoDuelReview = NonNullable<DuelData['review']>;
export type GeoDuelCreated = CreatedDuelData;

export const dailyChallengeQueryOptions = queryOptions({
  queryKey: challengesDailyQueryKey,
  queryFn: fetchDaily,
  staleTime: 10_000,
  retry: false,
});

export const duelsQueryOptions = queryOptions({
  queryKey: challengesDuelsQueryKey,
  queryFn: fetchDuels,
  staleTime: 10_000,
  retry: false,
});

export function duelQueryOptions(id: string) {
  return queryOptions({
    queryKey: challengeDuelQueryKey(id),
    queryFn: () => fetchDuel(id),
    staleTime: 0,
    retry: false,
  });
}

export function duelPreviewQueryOptions(opponentId: string | null) {
  return queryOptions({
    queryKey: duelPreviewQueryKey(opponentId ?? ''),
    queryFn: () => fetchDuelPreview(opponentId ?? ''),
    enabled: opponentId !== null,
    // L'aperçu porte un seed signé par le serveur : un refetch ou un remontage
    // changerait les questions sous les yeux du créateur. Il survit donc aux
    // changements d'onglet et de focus jusqu'à l'envoi du défi (qui l'invalide)
    // ou à son expiration côté serveur (15 minutes).
    staleTime: Infinity,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    retry: false,
  });
}

async function submitDaily(answers: GeoQuestionAnswer[]) {
  const { data, error } = await api.api.v1.challenges.daily.post({ answers });
  if (error) throwDefisError(error);
  if (data && typeof data === 'object' && 'rewardEcus' in data && 'correctAnswers' in data) {
    return data;
  }
  throwDefisError(data);
}

export interface CreateDuelInput {
  readonly opponentId: string;
  readonly answers: GeoQuestionAnswer[];
  readonly previewToken: string;
}

async function createDuel(input: CreateDuelInput) {
  const { data, error } = await api.api.v1.challenges.duels.post({
    opponentId: input.opponentId,
    answers: input.answers,
    previewToken: input.previewToken,
  });
  if (error) throwDefisError(error);
  if (
    data &&
    typeof data === 'object' &&
    'duel' in data &&
    'review' in data &&
    isDuelReview(data.review)
  ) {
    return data;
  }
  throwDefisError(data);
}

export interface PlayDuelInput {
  readonly duelId: string;
  readonly answers: GeoQuestionAnswer[];
}

async function playDuel(input: PlayDuelInput) {
  const { data, error } = await api.api.v1.challenges.duels({ id: input.duelId }).play.post({
    answers: input.answers,
  });
  if (error) throwDefisError(error);
  if (
    data &&
    typeof data === 'object' &&
    'outcome' in data &&
    'duel' in data &&
    'rewardEcus' in data &&
    'review' in data &&
    typeof data.rewardEcus === 'number' &&
    isDuelReview(data.review)
  ) {
    return data;
  }
  throwDefisError(data);
}

async function declineDuel(duelId: string) {
  const { data, error } = await api.api.v1.challenges.duels({ id: duelId }).decline.post();
  if (error) throwDefisError(error);
  if (data && typeof data === 'object' && 'duel' in data) return data;
  throwDefisError(data);
}

export function useSubmitDailyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (answers: GeoQuestionAnswer[]) => submitDaily(answers),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: challengesDailyQueryKey });
      void queryClient.invalidateQueries({ queryKey: challengesDuelsQueryKey });
      if (result.rewardEcus > 0) {
        void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
      }
    },
  });
}

export function useCreateDuelMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateDuelInput) => createDuel(input),
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({ queryKey: challengesDuelsQueryKey });
      void queryClient.invalidateQueries({ queryKey: duelPreviewQueryKey(input.opponentId) });
    },
  });
}

export function usePlayDuelMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PlayDuelInput) => playDuel(input),
    onSuccess: (result, input) => {
      void queryClient.invalidateQueries({ queryKey: challengesDuelsQueryKey });
      void queryClient.invalidateQueries({ queryKey: challengeDuelQueryKey(input.duelId) });
      if (result.rewardEcus > 0) {
        void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
      }
    },
  });
}

export function useDeclineDuelMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (duelId: string) => declineDuel(duelId),
    onSuccess: (_result, duelId) => {
      void queryClient.invalidateQueries({ queryKey: challengesDuelsQueryKey });
      void queryClient.invalidateQueries({ queryKey: challengeDuelQueryKey(duelId) });
    },
  });
}

/** Message français par code stable ; le message serveur reste le repli. */
export function defisErrorMessage(error: unknown): string {
  if (error instanceof DefisApiError) {
    const codes: Record<string, string> = DEFIS_ERRORS.codes;
    const mapped = error.code ? codes[error.code] : undefined;
    if (mapped) return mapped;
    return error.message;
  }
  if (error instanceof Error) return DEFIS_ERRORS.unreachable;
  return DEFIS_ERRORS.fallback;
}
