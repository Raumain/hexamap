import type { NotificationFamily } from '@hexamap/shared';
import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api } from './api';
import { isApiErrorValue } from './tickets';

const FALLBACK_MESSAGE = 'Une erreur est survenue. Réessayez.';

/** Taille de page demandée au serveur ; le curseur porte la suite. */
const NOTIFICATIONS_PAGE_SIZE = 30;

class NotificationsApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'NotificationsApiError';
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

function throwNotificationsError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new NotificationsApiError(info.message, info.code);
}

export const notificationsQueryKey = ['notifications'] as const;
export const unreadQueryKey = ['notifications', 'unread'] as const;

/** Filtre serveur : ce que la salle envoie, jamais ce qu'elle recoupe après coup. */
export interface NotificationsFilter {
  family?: NotificationFamily;
  unread?: boolean;
}

interface FetchNotificationsInput {
  limit?: number;
  cursor?: string | null;
  filter?: NotificationsFilter;
}

async function fetchNotifications(input: FetchNotificationsInput) {
  const limit = input.limit ?? NOTIFICATIONS_PAGE_SIZE;
  const cursor = input.cursor ?? null;
  const filter = input.filter ?? {};

  // Le curseur absent ne s'envoie pas : `?cursor=` vide serait un curseur invalide.
  const query: {
    limit: number;
    cursor?: string;
    family?: NotificationFamily;
    unread?: 'true';
  } = { limit };
  if (cursor) query.cursor = cursor;
  if (filter.family) query.family = filter.family;
  if (filter.unread) query.unread = 'true';

  const { data, error } = await api.api.v1.notifications.get({ query });
  if (error) throwNotificationsError(error);
  if (data && typeof data === 'object' && 'items' in data) {
    return data;
  }
  throwNotificationsError(data);
}

export type NotificationsPage = NonNullable<Awaited<ReturnType<typeof fetchNotifications>>>;
export type NotificationItem = NotificationsPage['items'][number];

async function fetchUnreadCount() {
  const { data, error } = await api.api.v1.notifications['unread-count'].get();
  if (error) throwNotificationsError(error);
  if (data && typeof data === 'object' && 'unread' in data) {
    return data;
  }
  throwNotificationsError(data);
}

export async function markRead(id: string) {
  const { data, error } = await api.api.v1.notifications({ id }).read.post();
  if (error) throwNotificationsError(error);
  if (data && typeof data === 'object' && 'item' in data) {
    return data;
  }
  throwNotificationsError(data);
}

export async function markAllRead() {
  const { data, error } = await api.api.v1.notifications['read-all'].post();
  if (error) throwNotificationsError(error);
  if (data && typeof data === 'object' && 'marked' in data) {
    return data;
  }
  throwNotificationsError(data);
}

/**
 * La salle et la cloche lisent le même compteur serveur : aucun décrément local
 * n'est possible. Toute mutation de lecture invalide les deux clés.
 *
 * Fabrique : la clé porte le filtre courant (`['notifications', 'list', filter]`)
 * pour que chaque filtre ait sa propre pagination. Le préfixe `['notifications']`
 * reste la clé d'invalidation, il attrape donc toutes les variantes.
 *
 * `placeholderData: keepPreviousData` garde la page précédente pendant le
 * chargement du nouveau filtre : la liste ne s'effondre pas en une ligne de
 * chargement, donc la hauteur du document reste stable et le navigateur n'a
 * aucune raison de recaler le défilement.
 */
export function notificationsInfiniteQueryOptions(filter: NotificationsFilter = {}) {
  return infiniteQueryOptions({
    queryKey: [...notificationsQueryKey, 'list', filter] as const,
    queryFn: ({ pageParam }) => fetchNotifications({ cursor: pageParam, filter }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
}

export const unreadCountQueryOptions = queryOptions({
  queryKey: unreadQueryKey,
  queryFn: fetchUnreadCount,
  staleTime: 15_000,
  refetchInterval: 60_000,
  refetchOnWindowFocus: true,
  retry: false,
});

export function notificationsErrorMessage(error: unknown): string {
  if (error instanceof NotificationsApiError) {
    switch (error.code) {
      case 'NOTIFICATION_CURSOR_INVALID':
        return 'La suite de la liste n’a pas pu être chargée. Rechargez la salle.';
      case 'NOTIFICATION_NOT_FOUND':
        return 'Cette notification n’existe plus.';
      case 'NOTIFICATION_KIND_UNKNOWN':
        return 'Ce type de notification est inconnu.';
      default:
        break;
    }
  }
  return error instanceof Error ? error.message : FALLBACK_MESSAGE;
}
