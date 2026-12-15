import type { WelcomeClaimResult, WelcomeState } from '@hexamap/shared';
import { type QueryClient, queryOptions } from '@tanstack/react-query';
import { welcomeErrorMessageForCode } from '../content/welcome';
import { api } from './api';
import { chargesQueryKey } from './charges';
import { notificationsQueryKey, unreadQueryKey } from './notifications';
import { sessionQueryKey } from './session';
import { isApiErrorValue } from './tickets';

export const welcomeQueryKey = ['welcome'] as const;

/** Clé de session : « Plus tard » ne vaut que pour l'onglet ouvert. */
const WELCOME_DISMISSED_KEY = 'hexamap.welcome.dismissed';

class WelcomeApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'WelcomeApiError';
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
  return { code: null, message: welcomeErrorMessageForCode(null) };
}

function throwWelcomeError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new WelcomeApiError(info.message, info.code);
}

async function fetchWelcome(): Promise<WelcomeState> {
  const { data, error } = await api.api.v1.welcome.get();
  if (error) throwWelcomeError(error);
  if (data && typeof data === 'object' && 'eligible' in data) return data;
  throwWelcomeError(data);
}

export const welcomeQueryOptions = queryOptions({
  queryKey: welcomeQueryKey,
  queryFn: fetchWelcome,
  staleTime: 15_000,
  retry: false,
});

export async function claimWelcomeGift(): Promise<WelcomeClaimResult> {
  const { data, error } = await api.api.v1.welcome.claim.post();
  if (error) throwWelcomeError(error);
  if (data && typeof data === 'object' && 'granted' in data) return data;
  throwWelcomeError(data);
}

/**
 * Après réclamation, tout ce que le serveur a touché se relit : le carnet, la
 * session (bourse), les charges et le Guichet (liste et compteur non lu).
 */
export function invalidateWelcomeQueries(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: welcomeQueryKey });
  void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
  void queryClient.invalidateQueries({ queryKey: chargesQueryKey });
  void queryClient.invalidateQueries({ queryKey: notificationsQueryKey });
  void queryClient.invalidateQueries({ queryKey: unreadQueryKey });
}

export function isWelcomeGiftDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(WELCOME_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissWelcomeGift(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(WELCOME_DISMISSED_KEY, '1');
  } catch {
    // Stockage indisponible (navigation privée verrouillée) : la modale se
    // ferme quand même pour ce montage.
  }
}

export function welcomeErrorMessage(error: unknown): string {
  if (error instanceof WelcomeApiError) {
    return welcomeErrorMessageForCode(error.code);
  }
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return welcomeErrorMessageForCode(null);
}
