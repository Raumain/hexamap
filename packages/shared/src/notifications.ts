/**
 * Domaine des notifications du Guichet.
 *
 * `kind` est une liste **fermée validée dans le code** : aucune contrainte `CHECK`
 * ne la porte en base, pour que la phase 40 puisse émettre `TRADE_*` sans migration.
 * `TRADE_OFFER`, `TRADE_ACCEPTED`, `TRADE_DECLINED` et `TRADE_EXPIRED` sont déclarés
 * ici et rendus par la salle, mais émis par la phase 40.
 */
import { DAY_MS } from './time';

export const NOTIFICATION_KINDS = [
  'FRIEND_REQUEST',
  'FRIEND_ACCEPTED',
  'ACHIEVEMENT',
  'MARKET_SOLD',
  'MARKET_BOUGHT',
  'TRADE_OFFER',
  'TRADE_ACCEPTED',
  'TRADE_DECLINED',
  'TRADE_EXPIRED',
  'REFERRAL_REWARDED',
  'DAILY_REWARD',
  'WISHLIST_MATCH',
  'COMPLETION_REWARD',
  'REFERRAL_MILESTONE',
  'AUCTION_WON',
  'AUCTION_SOLD',
  'DUEL_RECEIVED',
  'FEEDBACK_ISSUE',
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

const NOTIFICATION_KIND_SET: ReadonlySet<string> = new Set(NOTIFICATION_KINDS);

export function isNotificationKind(value: unknown): value is NotificationKind {
  return typeof value === 'string' && NOTIFICATION_KIND_SET.has(value);
}

/** Familles de rangement du Guichet : la salle filtre par famille, jamais par `kind`. */
export const NOTIFICATION_FAMILIES = ['SOCIAL', 'MARKET', 'TRADE', 'REWARD', 'SYSTEM'] as const;

export type NotificationFamily = (typeof NOTIFICATION_FAMILIES)[number];

export const NOTIFICATION_FAMILY: Record<NotificationKind, NotificationFamily> = {
  FRIEND_REQUEST: 'SOCIAL',
  FRIEND_ACCEPTED: 'SOCIAL',
  ACHIEVEMENT: 'REWARD',
  MARKET_SOLD: 'MARKET',
  MARKET_BOUGHT: 'MARKET',
  TRADE_OFFER: 'TRADE',
  TRADE_ACCEPTED: 'TRADE',
  TRADE_DECLINED: 'TRADE',
  TRADE_EXPIRED: 'TRADE',
  REFERRAL_REWARDED: 'REWARD',
  DAILY_REWARD: 'REWARD',
  WISHLIST_MATCH: 'MARKET',
  COMPLETION_REWARD: 'REWARD',
  REFERRAL_MILESTONE: 'REWARD',
  AUCTION_WON: 'MARKET',
  AUCTION_SOLD: 'MARKET',
  DUEL_RECEIVED: 'SOCIAL',
  FEEDBACK_ISSUE: 'SYSTEM',
};

const NOTIFICATION_FAMILY_SET: ReadonlySet<string> = new Set(NOTIFICATION_FAMILIES);

export function isNotificationFamily(value: unknown): value is NotificationFamily {
  return typeof value === 'string' && NOTIFICATION_FAMILY_SET.has(value);
}

/**
 * Clé d'idempotence lisible : `<kind>:<référence>`.
 * `ACHIEVEMENT:<clé>`, `MARKET_SOLD:<listing>`, `FRIEND_REQUEST:<demandeur>`.
 * L'unicité `(user_id, dedupe_key)` porte le rejeu : deux émissions du même
 * événement au même destinataire n'écrivent qu'une ligne.
 */
export function notificationDedupeKey(kind: NotificationKind, ref: string): string {
  return `${kind}:${ref}`;
}

/** Rétention : au-delà, la notification est balayée à la lecture de la salle. */
export const NOTIFICATION_RETENTION_DAYS = 90;
export const NOTIFICATION_RETENTION_MS = NOTIFICATION_RETENTION_DAYS * DAY_MS;
