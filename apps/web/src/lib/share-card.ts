/**
 * La carte partagée publique (`GET /api/v1/share/cards/:cardId`).
 *
 * Lecture sans session : la réponse est une projection en liste blanche, sans
 * identifiant de propriétaire ni donnée privée. La page reste `noindex` et son
 * image Open Graph est servie par l'API (`cardOgImagePath`).
 */

import { queryOptions } from '@tanstack/react-query';
import { FALLBACK_MESSAGE } from '../content/messages';
import { api } from './api';
import { isApiErrorValue } from './tickets';

const SHARE_CARD_NOT_FOUND_MESSAGE = 'Cette carte partagée est introuvable.';

export class ShareCardApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'ShareCardApiError';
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
  return { code: null, message: FALLBACK_MESSAGE };
}

function throwShareCardError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new ShareCardApiError(info.message, info.code);
}

export const shareCardQueryKey = (cardId: string) => ['share', 'card', cardId] as const;

async function fetchShareCard(cardId: string) {
  const { data, error } = await api.api.v1.share.cards({ cardId }).get();
  if (error) throwShareCardError(error);
  if (data && typeof data === 'object' && 'card' in data) {
    return data.card;
  }
  throwShareCardError(data);
}

export type SharedCard = Awaited<ReturnType<typeof fetchShareCard>>;

export function shareCardQueryOptions(cardId: string) {
  return queryOptions({
    queryKey: shareCardQueryKey(cardId),
    queryFn: () => fetchShareCard(cardId),
    staleTime: 30_000,
    retry: false,
  });
}

export function shareCardErrorMessage(error: unknown): string {
  if (error instanceof ShareCardApiError) {
    if (error.code === 'SHARE_CARD_NOT_FOUND') {
      return SHARE_CARD_NOT_FOUND_MESSAGE;
    }
    return FALLBACK_MESSAGE;
  }
  return FALLBACK_MESSAGE;
}
