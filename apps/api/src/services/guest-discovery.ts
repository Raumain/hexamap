import { createHmac, timingSafeEqual } from 'node:crypto';
import { DAY_MS } from '@hexamap/shared';
import { sql } from 'kysely';
import { db } from '../db';
import { env } from '../env';
import { isGuestAccount } from '../lib/guest-account';
import { HttpError } from '../lib/http-error';
import { invalidatePlayerSeoCache } from '../lib/seo-body';
import { readGuestDiscoveryConfig } from './config';
import type { Executor } from './draw';
import {
  expireStaleTicket,
  type GenerateTicketOptions,
  generateTicket,
  loadMaskedTicket,
  type MaskedTicket,
  touchGuestState,
} from './ticket';

export { touchGuestState };

/** Cookie HttpOnly portant la réclamation d'un invité (signé HMAC, 72 h). */
export const GUEST_CLAIM_COOKIE = 'hexamap_guest_claim';
export const GUEST_CLAIM_COOKIE_TTL_MS = 3 * DAY_MS;
export const GUEST_INACTIVE_TTL_MS = 3 * DAY_MS;

const COOKIE_DOMAIN_SEPARATION = 'hexamap:guest-claim:v1:';

export interface GuestState {
  enabled: boolean;
  isGuest: boolean;
  ticketsCreated: number;
  ticketsRemaining: number;
  cardsCount: number;
  claimable: boolean;
}

export interface GuestClaimResult {
  claimed: boolean;
  alreadyClaimed: boolean;
  cardsTransferred: number;
}

function signPayload(payload: string): string {
  return createHmac('sha256', env.BETTER_AUTH_SECRET)
    .update(`${COOKIE_DOMAIN_SEPARATION}${payload}`)
    .digest('base64url');
}

/** Construit le jeton signé `v1.<userId>.<expSecondes>.<hmac>`. */
export function signGuestClaimToken(guestUserId: string, expiresAt: Date | number): string {
  const expiresMs = typeof expiresAt === 'number' ? expiresAt : expiresAt.getTime();
  const expiration = Math.floor(expiresMs / 1000);
  const payload = `v1.${guestUserId}.${expiration}`;
  return `${payload}.${signPayload(payload)}`;
}

/** Vérifie signature et expiration ; rend `null` pour tout jeton invalide. */
export function verifyGuestClaimToken(
  token: string | null | undefined,
  now: number = Date.now(),
): { guestUserId: string; expiresAt: Date } | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;
  const guestUserId = parts[1];
  const expirationRaw = parts[2];
  const signature = parts[3];
  if (!guestUserId || !expirationRaw || !signature) return null;
  const expiration = Number(expirationRaw);
  if (!Number.isInteger(expiration) || expiration * 1000 <= now) return null;
  const payload = `v1.${guestUserId}.${expirationRaw}`;
  const expected = signPayload(payload);
  const given = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null;
  return { guestUserId, expiresAt: new Date(expiration * 1000) };
}

function useSecureCookies(): boolean {
  return env.AUTH_COOKIE_SECURE ?? env.NODE_ENV === 'production';
}

/** Sérialise le cookie de réclamation ; `maxAgeSeconds: 0` l'efface. */
export function serializeGuestClaimCookie(
  token: string,
  options: { maxAgeSeconds?: number } = {},
): string {
  const maxAge = options.maxAgeSeconds ?? Math.floor(GUEST_CLAIM_COOKIE_TTL_MS / 1000);
  const parts = [
    `${GUEST_CLAIM_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, maxAge)}`,
  ];
  if (useSecureCookies()) parts.push('Secure');
  return parts.join('; ');
}

export function clearGuestClaimCookieHeader(): string {
  return serializeGuestClaimCookie('', { maxAgeSeconds: 0 });
}

/** Extrait la valeur brute du cookie de réclamation d'un en-tête Cookie. */
export function extractGuestClaimCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    const name = part.slice(0, separator).trim();
    if (name !== GUEST_CLAIM_COOKIE) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

async function countCards(exec: Executor, userId: string): Promise<number> {
  const row = await exec
    .selectFrom('user_cards')
    .select(exec.fn.countAll().as('total'))
    .where('user_id', '=', userId)
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

/** État de la découverte : quota, cartes et éligibilité à la récupération. */
export async function getGuestState(
  exec: Executor,
  userId: string,
  now: Date = new Date(),
): Promise<GuestState> {
  const config = await readGuestDiscoveryConfig(exec);
  const isGuest = await isGuestAccount(exec, userId);
  const cardsCount = await countCards(exec, userId);

  if (!isGuest) {
    return {
      enabled: config.enabled,
      isGuest: false,
      ticketsCreated: 0,
      ticketsRemaining: 0,
      cardsCount,
      claimable: false,
    };
  }

  const { ticketsCreated } = await touchGuestState(exec, userId, now);
  const limit = Math.max(0, Math.trunc(config.tickets));
  const ticketsRemaining = config.enabled ? Math.max(0, limit - ticketsCreated) : 0;

  return {
    enabled: config.enabled,
    isGuest: true,
    ticketsCreated,
    ticketsRemaining,
    cardsCount,
    claimable: config.enabled && cardsCount > 0,
  };
}

/**
 * Crée un ticket invité : quota global par compte invité, expiration à
 * `GUEST_DISCOVERY_TICKET_TTL_HOURS`, aucune charge consommée. Le verrou sur
 * `guest_discovery_state` sérialise deux créations concurrentes.
 */
export async function createGuestTicket(
  exec: Executor,
  userId: string,
  options: Omit<GenerateTicketOptions, 'expiresAt'> = {},
  now: Date = new Date(),
): Promise<{ ticketId: string; expiresAt: Date }> {
  if (!(await isGuestAccount(exec, userId))) {
    throw new HttpError(403, 'GUEST_NOT_REGISTERED', 'Créez un compte pour accéder à cette salle.');
  }

  const config = await readGuestDiscoveryConfig(exec);
  if (!config.enabled) {
    throw new HttpError(
      503,
      'GUEST_DISCOVERY_DISABLED',
      'La découverte sans compte est momentanément indisponible.',
    );
  }

  await expireStaleTicket(exec, userId);

  await exec
    .insertInto('guest_discovery_state')
    .values({ user_id: userId, created_at: now, last_seen_at: now })
    .onConflict((oc) => oc.column('user_id').doNothing())
    .execute();

  const state = await exec
    .selectFrom('guest_discovery_state')
    .select('tickets_created')
    .where('user_id', '=', userId)
    .forUpdate()
    .executeTakeFirstOrThrow();

  const limit = Math.max(0, Math.trunc(config.tickets));
  if (state.tickets_created >= limit) {
    throw new HttpError(409, 'GUEST_TICKET_LIMIT_REACHED', 'Vous avez épuisé vos tickets d’essai.');
  }

  const active = await exec
    .selectFrom('tickets')
    .select('id')
    .where('user_id', '=', userId)
    .where('status', '=', 'ACTIVE')
    .executeTakeFirst();
  if (active) {
    throw new HttpError(409, 'TICKET_ALREADY_ACTIVE', 'Un ticket est déjà en cours.');
  }

  const expiresAt = new Date(now.getTime() + Math.max(0, config.ticketTtlHours) * 60 * 60 * 1000);

  await exec
    .updateTable('guest_discovery_state')
    .set({ tickets_created: state.tickets_created + 1, last_seen_at: now })
    .where('user_id', '=', userId)
    .execute();

  const { ticketId } = await generateTicket(exec, userId, { ...options, expiresAt });
  return { ticketId, expiresAt };
}

function alreadyClaimed(cardsTransferred: number): GuestClaimResult {
  return { claimed: false, alreadyClaimed: true, cardsTransferred };
}

/**
 * Réclame les cartes d'un invité pour un compte enregistré, dans sa
 * transaction. Les deux utilisateurs sont verrouillés dans l'ordre des ids ;
 * la cible unique de `guest_discovery_claims` empêche un second rattachement.
 * Les tickets de l'invité ne sont jamais transférés ; la suppression de
 * l'invité les efface en cascade ainsi que sessions et état.
 */
export async function claimGuest(
  trx: Executor,
  guestUserId: string,
  targetUserId: string,
  now: Date = new Date(),
): Promise<GuestClaimResult> {
  const userIds = [...new Set([guestUserId, targetUserId])].sort();
  const locked = await trx
    .selectFrom('user')
    .select(['id', 'isAnonymous'])
    .where('id', 'in', userIds)
    .orderBy('id')
    .forUpdate()
    .execute();

  const guest = locked.find((row) => row.id === guestUserId);
  const target = locked.find((row) => row.id === targetUserId);

  if (!target) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Compte introuvable.');
  }
  if (target.isAnonymous === true) {
    throw new HttpError(403, 'GUEST_NOT_REGISTERED', 'Créez un compte pour accéder à cette salle.');
  }

  const existing = await trx
    .selectFrom('guest_discovery_claims')
    .select(['guest_user_id', 'target_user_id', 'cards_transferred'])
    .where((eb) =>
      eb.or([eb('guest_user_id', '=', guestUserId), eb('target_user_id', '=', targetUserId)]),
    )
    .execute();

  const same = existing.find(
    (row) => row.guest_user_id === guestUserId && row.target_user_id === targetUserId,
  );
  if (same) {
    return alreadyClaimed(same.cards_transferred);
  }
  if (existing.length > 0) {
    throw new HttpError(
      409,
      'GUEST_ALREADY_CLAIMED',
      'Cette découverte a déjà été rattachée à un compte.',
    );
  }

  if (guest?.isAnonymous !== true) {
    throw new HttpError(404, 'GUEST_SESSION_NOT_FOUND', 'Session d’essai introuvable ou expirée.');
  }

  const moved = await trx
    .updateTable('user_cards')
    .set({ user_id: targetUserId })
    .where('user_id', '=', guestUserId)
    .returning('id')
    .execute();
  const cardsTransferred = moved.length;

  try {
    await trx
      .insertInto('guest_discovery_claims')
      .values({
        guest_user_id: guestUserId,
        target_user_id: targetUserId,
        cards_transferred: cardsTransferred,
        created_at: now,
      })
      .execute();
  } catch (error) {
    const pgCode = (error as { code?: string }).code;
    if (pgCode === '23505') {
      throw new HttpError(
        409,
        'GUEST_ALREADY_CLAIMED',
        'Cette découverte a déjà été rattachée à un compte.',
      );
    }
    throw error;
  }

  await trx
    .deleteFrom('user')
    .where('id', '=', guestUserId)
    .where('isAnonymous', '=', true)
    .execute();

  // Les cartes réclamées ont changé de propriétaire : l'appelant doit vider le
  // cache SEO après le commit de sa transaction, jamais avant (sinon une
  // résolution concurrente relirait l'ancien propriétaire et le recacherait).
  return { claimed: true, alreadyClaimed: false, cardsTransferred };
}

/**
 * Supprime les invités sans activité depuis plus de 72 h. La cascade emporte
 * sessions, cartes, tickets et état ; les réclamations déjà écrites ne
 * référencent que des cibles enregistrées.
 */
export async function cleanupInactiveGuests(
  exec: Executor,
  now: Date = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - GUEST_INACTIVE_TTL_MS);
  const result = await sql<{ id: string }>`
    delete from "user" u
    where u."isAnonymous" = true
      and coalesce(
        (select s.last_seen_at from guest_discovery_state s where s.user_id = u.id),
        u."createdAt"
      ) < ${cutoff}
    returning u.id
  `.execute(exec);
  // La cascade emporte les cartes des invités supprimés : leurs pages partagées
  // ne doivent plus être servies depuis le cache. L'invalidation est post-commit
  // tant qu'on passe `db` (autocommit) ; avec une transaction ouverte, ce serait
  // à l'appelant de vider le cache après validation.
  if (result.rows.length > 0) invalidatePlayerSeoCache();
  return result.rows.length;
}

/** État de la découverte du joueur courant. */
export async function getGuestStateForUser(
  userId: string,
  now: Date = new Date(),
): Promise<GuestState> {
  return getGuestState(db, userId, now);
}

/** Création invité : quota + TTL, aucune charge. */
export async function createTicketForGuest(userId: string): Promise<MaskedTicket> {
  const { ticketId } = await db.transaction().execute((trx) => createGuestTicket(trx, userId));
  return loadMaskedTicket(db, ticketId, userId);
}

/** Réclame les cartes d'un invité dans sa propre transaction. */
export async function claimGuestForUser(
  guestUserId: string,
  targetUserId: string,
  now: Date = new Date(),
): Promise<GuestClaimResult> {
  return db.transaction().execute((trx) => claimGuest(trx, guestUserId, targetUserId, now));
}
