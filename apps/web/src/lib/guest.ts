import { type QueryClient, queryOptions } from '@tanstack/react-query';
import { guestClaimErrorMessage, guestStartErrorMessage } from '../content/decouverte';
import { api } from './api';
import { signInAnonymously } from './auth';
import { chargesQueryKey } from './charges';
import { collectionQueryKey } from './collection';
import { notificationsQueryKey, unreadQueryKey } from './notifications';
import { sessionQueryKey } from './session';
import { isApiErrorValue, ticketQueryKey } from './tickets';
import { welcomeQueryKey } from './welcome';

export const guestStateQueryKey = ['guest', 'state'] as const;

/** Marqueur de session : la réclamation invité reste due pour cet onglet. */
const GUEST_CLAIM_STORAGE_KEY = 'hexamap.guest.claim-pending';

export interface GuestState {
  enabled: boolean;
  isGuest: boolean;
  ticketsCreated: number;
  ticketsRemaining: number;
  cardsCount: number;
  claimable: boolean;
}

export type GuestClaimOutcome =
  | { kind: 'none' }
  | { kind: 'success'; cardsTransferred: number; alreadyClaimed: boolean }
  | { kind: 'error'; message: string };

export class GuestApiError extends Error {
  readonly code: string | null;
  readonly status: number | null;

  constructor(message: string, code: string | null, status: number | null) {
    super(message);
    this.name = 'GuestApiError';
    this.code = code;
    this.status = status;
  }
}

function toApiErrorInfo(value: unknown): {
  code: string | null;
  message: string | null;
  status: number | null;
} {
  let status: number | null = null;
  let body: unknown = value;
  if (typeof value === 'object' && value !== null) {
    if ('status' in value && typeof value.status === 'number') {
      status = value.status;
    }
    if ('value' in value) {
      body = value.value;
    }
  }
  if (isApiErrorValue(body)) {
    return { code: body.code, message: body.message, status };
  }
  return { code: null, message: null, status };
}

export function markGuestClaimPending(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(GUEST_CLAIM_STORAGE_KEY, '1');
  } catch {
    // Stockage bloqué : le cookie reste la seule source de vérité serveur.
  }
}

function hasPendingGuestClaim(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(GUEST_CLAIM_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function clearPendingGuestClaim(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(GUEST_CLAIM_STORAGE_KEY);
  } catch {
    // Rien à effacer.
  }
}

async function fetchGuestState(): Promise<GuestState> {
  const { data, error } = await api.api.v1.guest.state.get();
  if (error) {
    const info = toApiErrorInfo(error);
    throw new GuestApiError(
      guestClaimErrorMessage(info.code, info.message),
      info.code,
      info.status,
    );
  }
  if (
    data &&
    typeof data === 'object' &&
    'isGuest' in data &&
    'ticketsRemaining' in data &&
    'cardsCount' in data
  ) {
    return data;
  }
  throw new GuestApiError('État de découverte invalide.', null, null);
}

export const guestStateQueryOptions = queryOptions({
  queryKey: guestStateQueryKey,
  queryFn: fetchGuestState,
  staleTime: 5_000,
  retry: false,
});

/** Ouvre la session Better Auth anonyme puis lit l'état invité (qui pose le cookie). */
export async function startGuestDiscovery(queryClient: QueryClient): Promise<GuestState> {
  const result = await signInAnonymously();
  if (result.error) {
    const info = toApiErrorInfo(result.error);
    throw new GuestApiError(guestStartErrorMessage(info.code), info.code, info.status);
  }
  await queryClient.invalidateQueries({ queryKey: sessionQueryKey });
  await queryClient.refetchQueries({ queryKey: sessionQueryKey });
  const state = await queryClient.fetchQuery(guestStateQueryOptions);
  if (state.isGuest) {
    markGuestClaimPending();
  }
  return state;
}

function invalidateGuestQueries(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: guestStateQueryKey });
  void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
  void queryClient.invalidateQueries({ queryKey: collectionQueryKey });
  void queryClient.invalidateQueries({ queryKey: welcomeQueryKey });
  void queryClient.invalidateQueries({ queryKey: ticketQueryKey });
  void queryClient.invalidateQueries({ queryKey: chargesQueryKey });
  void queryClient.invalidateQueries({ queryKey: notificationsQueryKey });
  void queryClient.invalidateQueries({ queryKey: unreadQueryKey });
}

let claimInFlight: Promise<GuestClaimOutcome> | null = null;

/**
 * Réclame les cartes une seule fois par onglet : deux appels concurrents
 * partagent la même promesse. Un échec conserve le marqueur et le cookie pour
 * un nouvel essai ; un 404 (cookie absent/expiré) solde simplement l'attente.
 * Ne lève jamais : la connexion ne doit pas être bloquée par la récupération.
 */
export function claimPendingGuestDiscovery(queryClient: QueryClient): Promise<GuestClaimOutcome> {
  if (!hasPendingGuestClaim()) return Promise.resolve({ kind: 'none' });
  if (claimInFlight) return claimInFlight;

  claimInFlight = (async (): Promise<GuestClaimOutcome> => {
    try {
      const { data, error } = await api.api.v1.guest.claim.post();
      if (error) {
        const info = toApiErrorInfo(error);
        if (info.status === 404 || info.code === 'GUEST_SESSION_NOT_FOUND') {
          clearPendingGuestClaim();
          return { kind: 'none' };
        }
        return {
          kind: 'error',
          message: guestClaimErrorMessage(info.code, info.message),
        };
      }
      if (
        data &&
        typeof data === 'object' &&
        'claimed' in data &&
        'alreadyClaimed' in data &&
        'cardsTransferred' in data
      ) {
        clearPendingGuestClaim();
        invalidateGuestQueries(queryClient);
        return {
          kind: 'success',
          cardsTransferred: data.cardsTransferred,
          alreadyClaimed: data.alreadyClaimed,
        };
      }
      return { kind: 'error', message: guestClaimErrorMessage(null, null) };
    } catch {
      return { kind: 'error', message: guestClaimErrorMessage(null, null) };
    } finally {
      claimInFlight = null;
    }
  })();

  return claimInFlight;
}
