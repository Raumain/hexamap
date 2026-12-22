import {
  CIRCLE_EMBLEM_MAX_LENGTH,
  CIRCLE_MAX_MEMBERS,
  CIRCLE_NAME_MAX_LENGTH,
  CIRCLE_WEEKLY_REWARD_ECUS,
  CIRCLE_WEEKLY_TARGET,
  CIRCLE_WEEKLY_TIERS,
  type CircleLeaderboardEntry,
  type CircleLeaderboardView,
  type CircleMemberState,
  type CircleMyView,
  type CircleRarityCounts,
  type CircleRewardView,
  type CircleState,
  type CircleTierId,
  circleTierReached,
  circleTiersReachedCount,
  generateCircleCode,
  isCircleTierId,
  validateCircleEmblem,
  validateCircleName,
  weekStartParis,
} from '@hexamap/shared';
import { sql } from 'kysely';
import { db } from '../db';
import { challengeNow } from '../lib/challenge-clock';
import { HttpError } from '../lib/http-error';
import { readCirclesConfig } from './config';
import type { Executor } from './draw';
import { type Rng, secureRng } from './rng';

/**
 * Les Cercles de cartographes.
 *
 * Toutes les mutations critiques verrouillent `"user"` puis le cercle
 * (`FOR UPDATE`), ce qui sérialise création, adhésion, départ et réclamation
 * d'un même joueur ou d'un même cercle. La progression hebdomadaire ne compte
 * que les références distinctes `(category, ref_code)` acquises depuis le lundi
 * 00:00 Europe/Paris, borne calculée par PostgreSQL.
 */

const UNIQUE_VIOLATION = '23505';

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const code = (error as { code?: unknown }).code;
  return code === UNIQUE_VIOLATION;
}

function circlesDisabled(): HttpError {
  return new HttpError(503, 'CIRCLES_DISABLED', 'Les cercles de cartographes sont désactivés.');
}

function alreadyMember(): HttpError {
  return new HttpError(409, 'CIRCLE_ALREADY_MEMBER', 'Vous appartenez déjà à un cercle.');
}

function circleFull(): HttpError {
  return new HttpError(409, 'CIRCLE_FULL', 'Ce cercle est complet.');
}

function circleNotFound(): HttpError {
  return new HttpError(404, 'CIRCLE_NOT_FOUND', 'Vous n’appartenez à aucun cercle.');
}

function codeNotFound(): HttpError {
  return new HttpError(404, 'CIRCLE_CODE_NOT_FOUND', 'Code d’invitation introuvable.');
}

function invalidName(): HttpError {
  return new HttpError(
    422,
    'CIRCLE_INVALID_NAME',
    `Le nom du cercle doit compter entre 3 et ${CIRCLE_NAME_MAX_LENGTH} caractères.`,
  );
}

function invalidEmblem(): HttpError {
  return new HttpError(
    422,
    'CIRCLE_INVALID_EMBLEM',
    `L’emblème doit compter entre 1 et ${CIRCLE_EMBLEM_MAX_LENGTH} caractères.`,
  );
}

function goalNotReached(): HttpError {
  return new HttpError(
    409,
    'CIRCLE_GOAL_NOT_REACHED',
    'La cible hebdomadaire du cercle n’est pas encore atteinte.',
  );
}

function rewardAlreadyClaimed(): HttpError {
  return new HttpError(
    409,
    'CIRCLE_REWARD_ALREADY_CLAIMED',
    'La récompense de la semaine a déjà été réclamée.',
  );
}

function weekNotActive(): HttpError {
  return new HttpError(
    409,
    'CIRCLE_WEEK_NOT_ACTIVE',
    'Cette semaine n’est pas la semaine en cours.',
  );
}

function tierUnknown(): HttpError {
  return new HttpError(422, 'CIRCLE_TIER_UNKNOWN', 'Ce palier de cercle est inconnu.');
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

interface WeekWindow {
  weekStart: string;
  /** `($1::date)::timestamp at time zone 'Europe/Paris'` : lundi 00:00 Paris. */
  startBoundary: ReturnType<typeof sql<Date>>;
  endBoundary: ReturnType<typeof sql<Date>>;
}

function weekWindow(weekStart: string): WeekWindow {
  return {
    weekStart,
    startBoundary: sql<Date>`(${weekStart}::date::timestamp at time zone 'Europe/Paris')`,
    endBoundary: sql<Date>`(((${weekStart}::date + 7)::timestamp) at time zone 'Europe/Paris')`,
  };
}

function resolveWeek(now: Date, requested?: string): WeekWindow {
  const current = weekStartParis(now);
  if (requested !== undefined && requested !== current) {
    throw weekNotActive();
  }
  return weekWindow(current);
}

interface WeeklyProgress {
  distinctCards: number;
  rarityCounts: CircleRarityCounts;
}

/**
 * Progression hebdomadaire du cercle : cartes différentes
 * `(category, ref_code)` et exemplaires par rareté, hors `MONUMENT`.
 */
async function loadWeeklyProgress(
  exec: Executor,
  circleId: string,
  window: WeekWindow,
): Promise<WeeklyProgress> {
  const distinctRow = await exec
    .selectFrom('user_cards as uc')
    .innerJoin('circle_members as cm', 'cm.user_id', 'uc.user_id')
    .select(sql<number>`count(distinct (uc.category, uc.ref_code))`.as('count'))
    .where('cm.circle_id', '=', circleId)
    .where(sql<boolean>`uc.category <> 'MONUMENT'`)
    .where(sql<boolean>`uc.acquired_at >= ${window.startBoundary}`)
    .where(sql<boolean>`uc.acquired_at < ${window.endBoundary}`)
    .executeTakeFirst();

  const rarityRows = await exec
    .selectFrom('user_cards as uc')
    .innerJoin('circle_members as cm', 'cm.user_id', 'uc.user_id')
    .select(['uc.rarity', (eb) => eb.fn.countAll<string>().as('count')])
    .where('cm.circle_id', '=', circleId)
    .where('uc.rarity', 'in', ['EPIQUE', 'LEGENDAIRE', 'MYTHIQUE'])
    .where(sql<boolean>`uc.category <> 'MONUMENT'`)
    .where(sql<boolean>`uc.acquired_at >= ${window.startBoundary}`)
    .where(sql<boolean>`uc.acquired_at < ${window.endBoundary}`)
    .groupBy('uc.rarity')
    .execute();

  const rarityCounts: CircleRarityCounts = { epiques: 0, legendaires: 0, mythiques: 0 };
  for (const row of rarityRows) {
    const count = Number(row.count ?? 0);
    if (row.rarity === 'EPIQUE') rarityCounts.epiques = count;
    else if (row.rarity === 'LEGENDAIRE') rarityCounts.legendaires = count;
    else if (row.rarity === 'MYTHIQUE') rarityCounts.mythiques = count;
  }

  return { distinctCards: Number(distinctRow?.count ?? 0), rarityCounts };
}

interface RankedCircleRow {
  rank: number;
  id: string;
  name: string;
  emblem: string;
  members: number;
  distinct_cards: number;
  epiques: number;
  legendaires: number;
  mythiques: number;
}

function leaderboardCte(window: WeekWindow) {
  return sql`
    with weekly as (
      select cm.circle_id,
             (count(distinct (uc.category, uc.ref_code))
                filter (where uc.category <> 'MONUMENT'))::int as distinct_cards,
             (count(*) filter (
                where uc.category <> 'MONUMENT' and uc.rarity = 'EPIQUE'
             ))::int as epiques,
             (count(*) filter (
                where uc.category <> 'MONUMENT' and uc.rarity = 'LEGENDAIRE'
             ))::int as legendaires,
             (count(*) filter (
                where uc.category <> 'MONUMENT' and uc.rarity = 'MYTHIQUE'
             ))::int as mythiques
      from circle_members cm
      join user_cards uc on uc.user_id = cm.user_id
      where uc.acquired_at >= ${window.startBoundary}
        and uc.acquired_at < ${window.endBoundary}
      group by cm.circle_id
    ),
    member_counts as (
      select circle_id, count(*)::int as members
      from circle_members
      group by circle_id
    ),
    ranked as (
      select c.id,
             c.name,
             c.emblem,
             coalesce(mc.members, 0)::int as members,
             coalesce(w.distinct_cards, 0)::int as distinct_cards,
             coalesce(w.epiques, 0)::int as epiques,
             coalesce(w.legendaires, 0)::int as legendaires,
             coalesce(w.mythiques, 0)::int as mythiques,
             row_number() over (
               order by coalesce(w.distinct_cards, 0) desc,
                        coalesce(mc.members, 0) desc,
                        c.id asc
             )::int as "rank"
      from circles c
      left join weekly w on w.circle_id = c.id
      left join member_counts mc on mc.circle_id = c.id
    )
  `;
}

function toLeaderboardEntry(row: RankedCircleRow): CircleLeaderboardEntry {
  const distinctCards = Number(row.distinct_cards);
  const rarityCounts: CircleRarityCounts = {
    epiques: Number(row.epiques ?? 0),
    legendaires: Number(row.legendaires ?? 0),
    mythiques: Number(row.mythiques ?? 0),
  };
  return {
    rank: Number(row.rank),
    id: row.id,
    name: row.name,
    emblem: row.emblem,
    members: Number(row.members),
    distinctCards,
    rarityCounts,
    tiersReached: circleTiersReachedCount({ distinctCards, rarityCounts }),
    target: CIRCLE_WEEKLY_TARGET,
  };
}

async function loadRankedCircle(
  exec: Executor,
  window: WeekWindow,
  circleId: string,
): Promise<CircleLeaderboardEntry | null> {
  const result = await sql<RankedCircleRow>`
    ${leaderboardCte(window)}
    select r."rank", r.id, r.name, r.emblem, r.members, r.distinct_cards,
           r.epiques, r.legendaires, r.mythiques
    from ranked r
    where r.id = ${circleId}::bigint
  `.execute(exec);
  const row = result.rows[0];
  return row ? toLeaderboardEntry(row) : null;
}

async function loadCircleState(
  exec: Executor,
  circleId: string,
  viewerId: string,
  window: WeekWindow,
): Promise<CircleState> {
  const circle = await exec
    .selectFrom('circles')
    .selectAll()
    .where('id', '=', circleId)
    .executeTakeFirst();
  if (!circle) throw circleNotFound();

  const memberRows = await exec
    .selectFrom('circle_members as cm')
    .innerJoin('user as u', 'u.id', 'cm.user_id')
    .select(['cm.user_id', 'u.pseudo', 'cm.role', 'cm.joined_at'])
    .where('cm.circle_id', '=', circleId)
    .execute();

  const members: CircleMemberState[] = memberRows
    .map((row) => ({
      id: row.user_id,
      pseudo: row.pseudo,
      role: row.role,
      joinedAt: toIso(row.joined_at),
      joinedMs: row.joined_at instanceof Date ? row.joined_at.getTime() : Date.parse(row.joined_at),
    }))
    .sort((left, right) => {
      if (left.role !== right.role) return left.role === 'OWNER' ? -1 : 1;
      if (left.joinedMs !== right.joinedMs) return left.joinedMs - right.joinedMs;
      return left.id.localeCompare(right.id);
    })
    .map(({ joinedMs: _joinedMs, ...member }) => member);

  const progress = await loadWeeklyProgress(exec, circleId, window);
  const claimRows = await exec
    .selectFrom('circle_weekly_claims')
    .select('tier')
    .where('circle_id', '=', circleId)
    .where('week_start', '=', window.weekStart)
    .where('user_id', '=', viewerId)
    .execute();
  const claimedTiers = new Set<CircleTierId>(claimRows.map((row) => row.tier as CircleTierId));

  const tiers = CIRCLE_WEEKLY_TIERS.map((definition) => {
    const reached = circleTierReached(definition, progress);
    const claimed = claimedTiers.has(definition.id);
    return {
      id: definition.id,
      label: definition.label,
      distinctCards: definition.distinctCards,
      epiques: definition.epiques,
      legendaires: definition.legendaires,
      mythiques: definition.mythiques,
      rewardEcus: definition.rewardEcus,
      reached,
      claimed,
      claimable: reached && !claimed,
    };
  });
  const rewardEcus = tiers.reduce((total, tier) => total + tier.rewardEcus, 0);

  return {
    id: circle.id,
    name: circle.name,
    emblem: circle.emblem,
    inviteCode: circle.invite_code,
    ownerId: circle.owner_id,
    members,
    weekly: {
      weekStart: window.weekStart,
      distinctCards: progress.distinctCards,
      rarityCounts: progress.rarityCounts,
      target: CIRCLE_WEEKLY_TARGET,
      claimable: tiers.some((tier) => tier.claimable),
      claimed: tiers.every((tier) => tier.claimed),
      rewardEcus,
      tiers,
    },
  };
}

async function lockUser(exec: Executor, userId: string): Promise<void> {
  const locked = await exec
    .selectFrom('user')
    .select('id')
    .where('id', '=', userId)
    .forUpdate()
    .executeTakeFirst();
  if (!locked) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Compte introuvable.');
  }
}

async function membershipOf(
  exec: Executor,
  userId: string,
): Promise<{ circle_id: string; role: 'OWNER' | 'MEMBER' } | undefined> {
  return exec
    .selectFrom('circle_members')
    .select(['circle_id', 'role'])
    .where('user_id', '=', userId)
    .executeTakeFirst();
}

/** `GET /circles/me` : cercle du joueur, membres, progression et rang. */
export async function getMyCircle(
  exec: Executor,
  userId: string,
  now: Date = challengeNow(),
  options: { weekStart?: string } = {},
): Promise<CircleMyView> {
  const config = await readCirclesConfig(exec);
  if (!config.enabled) {
    return {
      enabled: false,
      circle: null,
      leaderboardRank: null,
      maxMembers: CIRCLE_MAX_MEMBERS,
    };
  }

  const window = resolveWeek(now, options.weekStart);
  const membership = await membershipOf(exec, userId);
  if (!membership) {
    return {
      enabled: true,
      circle: null,
      leaderboardRank: null,
      maxMembers: CIRCLE_MAX_MEMBERS,
    };
  }

  const circle = await loadCircleState(exec, membership.circle_id, userId, window);
  const ranked = await loadRankedCircle(exec, window, membership.circle_id);

  return {
    enabled: true,
    circle,
    leaderboardRank: ranked?.rank ?? null,
    maxMembers: CIRCLE_MAX_MEMBERS,
  };
}

/** `POST /circles` : crée un cercle et son propriétaire, code unique réessayé. */
export async function createCircle(
  exec: Executor,
  userId: string,
  input: { name: string; emblem: string },
  now: Date = challengeNow(),
  rng: Rng = secureRng,
): Promise<{ circle: CircleState }> {
  const config = await readCirclesConfig(exec);
  if (!config.enabled) throw circlesDisabled();

  const nameValidation = validateCircleName(input.name);
  if (!nameValidation.ok) throw invalidName();
  const emblemValidation = validateCircleEmblem(input.emblem);
  if (!emblemValidation.ok) throw invalidEmblem();

  await lockUser(exec, userId);
  if (await membershipOf(exec, userId)) throw alreadyMember();

  let circle:
    | { id: string; name: string; emblem: string; invite_code: string; owner_id: string }
    | undefined;
  for (let attempt = 0; attempt < 16 && !circle; attempt += 1) {
    const inviteCode = generateCircleCode(rng);
    circle = await exec
      .insertInto('circles')
      .values({
        name: nameValidation.name,
        emblem: emblemValidation.emblem,
        invite_code: inviteCode,
        owner_id: userId,
        created_at: now,
      })
      .onConflict((oc) => oc.column('invite_code').doNothing())
      .returning(['id', 'name', 'emblem', 'invite_code', 'owner_id'])
      .executeTakeFirst();
  }
  if (!circle) {
    throw new HttpError(
      503,
      'CIRCLE_CODE_EXHAUSTED',
      'Impossible de générer un code d’invitation unique.',
    );
  }

  try {
    await exec
      .insertInto('circle_members')
      .values({
        circle_id: circle.id,
        user_id: userId,
        role: 'OWNER',
        joined_at: now,
      })
      .execute();
  } catch (error) {
    if (isUniqueViolation(error)) throw alreadyMember();
    throw error;
  }

  const window = weekWindow(weekStartParis(now));
  const state = await loadCircleState(exec, circle.id, userId, window);
  return { circle: state };
}

/** `POST /circles/join` : adhère par code, capacité 10 vérifiée sous verrou. */
export async function joinCircle(
  exec: Executor,
  userId: string,
  inviteCodeInput: string,
  now: Date = challengeNow(),
): Promise<{ circle: CircleState }> {
  const config = await readCirclesConfig(exec);
  if (!config.enabled) throw circlesDisabled();

  const inviteCode = inviteCodeInput.trim().toUpperCase();
  await lockUser(exec, userId);
  if (await membershipOf(exec, userId)) throw alreadyMember();

  const circle = await exec
    .selectFrom('circles')
    .select(['id', 'invite_code'])
    .where('invite_code', '=', inviteCode)
    .forUpdate()
    .executeTakeFirst();
  if (!circle) throw codeNotFound();

  const countRow = await exec
    .selectFrom('circle_members')
    .select((eb) => eb.fn.countAll<string>().as('count'))
    .where('circle_id', '=', circle.id)
    .executeTakeFirst();
  if (Number(countRow?.count ?? 0) >= CIRCLE_MAX_MEMBERS) throw circleFull();

  try {
    await exec
      .insertInto('circle_members')
      .values({
        circle_id: circle.id,
        user_id: userId,
        role: 'MEMBER',
        joined_at: now,
      })
      .execute();
  } catch (error) {
    if (isUniqueViolation(error)) throw alreadyMember();
    throw error;
  }

  const window = weekWindow(weekStartParis(now));
  const state = await loadCircleState(exec, circle.id, userId, window);
  return { circle: state };
}

/** `POST /circles/leave` : quitte le cercle, transmet la propriété ou supprime le cercle vide. */
export async function leaveCircle(
  exec: Executor,
  userId: string,
  _now: Date = challengeNow(),
): Promise<{ left: true }> {
  const config = await readCirclesConfig(exec);
  if (!config.enabled) throw circlesDisabled();

  await lockUser(exec, userId);
  const membership = await membershipOf(exec, userId);
  if (!membership) throw circleNotFound();

  const circle = await exec
    .selectFrom('circles')
    .select(['id', 'owner_id'])
    .where('id', '=', membership.circle_id)
    .forUpdate()
    .executeTakeFirst();
  if (!circle) throw circleNotFound();

  const isOwner = membership.role === 'OWNER' || circle.owner_id === userId;
  if (isOwner) {
    const heir = await exec
      .selectFrom('circle_members')
      .select('user_id')
      .where('circle_id', '=', circle.id)
      .where('user_id', '<>', userId)
      .orderBy('joined_at', 'asc')
      .orderBy('user_id', 'asc')
      .limit(1)
      .executeTakeFirst();

    if (!heir) {
      await exec.deleteFrom('circles').where('id', '=', circle.id).execute();
      return { left: true };
    }

    await exec
      .updateTable('circle_members')
      .set({ role: 'OWNER' })
      .where('circle_id', '=', circle.id)
      .where('user_id', '=', heir.user_id)
      .execute();
    await exec
      .updateTable('circles')
      .set({ owner_id: heir.user_id })
      .where('id', '=', circle.id)
      .execute();
  }

  await exec
    .deleteFrom('circle_members')
    .where('circle_id', '=', circle.id)
    .where('user_id', '=', userId)
    .execute();

  return { left: true };
}

/** `GET /circles/leaderboard` : classement hebdomadaire paginé des cercles. */
export async function getLeaderboard(
  exec: Executor,
  userId: string,
  limit: number,
  offset: number,
  now: Date = challengeNow(),
): Promise<CircleLeaderboardView> {
  const config = await readCirclesConfig(exec);
  if (!config.enabled) {
    return { enabled: false, circle: null, leaderboard: [] };
  }

  const window = weekWindow(weekStartParis(now));
  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 50);
  const safeOffset = Math.max(Math.trunc(offset), 0);

  const result = await sql<RankedCircleRow>`
    ${leaderboardCte(window)}
    select r."rank", r.id, r.name, r.emblem, r.members, r.distinct_cards,
           r.epiques, r.legendaires, r.mythiques
    from ranked r
    order by r."rank" asc
    limit ${safeLimit} offset ${safeOffset}
  `.execute(exec);

  const leaderboard = result.rows.map((row) => toLeaderboardEntry(row));

  const membership = await membershipOf(exec, userId);
  const viewerCircle = membership
    ? await loadRankedCircle(exec, window, membership.circle_id)
    : null;

  return { enabled: true, circle: viewerCircle, leaderboard };
}

interface ChosenTier {
  id: CircleTierId;
  rewardEcus: number;
}

function chooseTierToClaim(
  progress: WeeklyProgress,
  claimedTiers: ReadonlySet<string>,
  requestedTierId: CircleTierId | undefined,
): ChosenTier {
  const tiers = CIRCLE_WEEKLY_TIERS.map((definition) => ({
    definition,
    reached: circleTierReached(definition, progress),
    claimed: claimedTiers.has(definition.id),
  }));

  if (requestedTierId !== undefined) {
    const match = tiers.find((tier) => tier.definition.id === requestedTierId);
    if (!match) throw tierUnknown();
    if (match.claimed) throw rewardAlreadyClaimed();
    if (!match.reached) throw goalNotReached();
    return { id: match.definition.id, rewardEcus: match.definition.rewardEcus };
  }

  const available = tiers.find((tier) => tier.reached && !tier.claimed);
  if (available) {
    return { id: available.definition.id, rewardEcus: available.definition.rewardEcus };
  }
  if (tiers.some((tier) => tier.reached)) throw rewardAlreadyClaimed();
  throw goalNotReached();
}

/** `POST /circles/weekly/claim` : récompense unique par membre, semaine et palier. */
export async function claimWeeklyReward(
  exec: Executor,
  userId: string,
  now: Date = challengeNow(),
  options: { weekStart?: string; tierId?: string } = {},
): Promise<CircleRewardView> {
  const config = await readCirclesConfig(exec);
  if (!config.enabled) throw circlesDisabled();

  const requestedTier = options.tierId;
  if (requestedTier !== undefined && !isCircleTierId(requestedTier)) throw tierUnknown();
  const requestedTierId: CircleTierId | undefined = requestedTier;

  const window = resolveWeek(now, options.weekStart);
  await lockUser(exec, userId);
  const membership = await membershipOf(exec, userId);
  if (!membership) throw circleNotFound();

  const progress = await loadWeeklyProgress(exec, membership.circle_id, window);
  const claimRows = await exec
    .selectFrom('circle_weekly_claims')
    .select('tier')
    .where('circle_id', '=', membership.circle_id)
    .where('week_start', '=', window.weekStart)
    .where('user_id', '=', userId)
    .execute();
  const claimedTiers = new Set<string>(claimRows.map((row) => row.tier));

  const { id: tierId, rewardEcus } = chooseTierToClaim(progress, claimedTiers, requestedTierId);

  const inserted = await exec
    .insertInto('circle_weekly_claims')
    .values({
      circle_id: membership.circle_id,
      week_start: window.weekStart,
      user_id: userId,
      tier: tierId,
      claimed_at: now,
    })
    .onConflict((oc) => oc.columns(['circle_id', 'week_start', 'user_id', 'tier']).doNothing())
    .returning('user_id')
    .executeTakeFirst();
  if (!inserted) throw rewardAlreadyClaimed();

  await exec
    .insertInto('currency_ledger')
    .values({
      user_id: userId,
      delta: rewardEcus,
      reason: `CIRCLE_WEEKLY:${membership.circle_id}:${window.weekStart}:${tierId}`,
    })
    .execute();
  const updated = await exec
    .updateTable('user')
    .set({ currency: sql<number>`coalesce(currency, 0) + ${rewardEcus}` })
    .where('id', '=', userId)
    .returning('currency')
    .executeTakeFirstOrThrow();

  return {
    claimed: true,
    tierId,
    rewardEcus,
    balance: Number(updated.currency ?? 0),
  };
}

/**
 * Avant suppression d'un compte : transmet chaque cercle possédé au membre
 * restant le plus ancien, sinon supprime le cercle. Supprime aussi
 * l'appartenance du joueur aux cercles d'autrui. À appeler dans une transaction.
 */
export async function releaseCirclesBeforeAccountDeletion(
  exec: Executor,
  userId: string,
): Promise<void> {
  const owned = await exec
    .selectFrom('circles')
    .select('id')
    .where('owner_id', '=', userId)
    .orderBy('id', 'asc')
    .forUpdate()
    .execute();

  for (const circle of owned) {
    const heir = await exec
      .selectFrom('circle_members')
      .select('user_id')
      .where('circle_id', '=', circle.id)
      .where('user_id', '<>', userId)
      .orderBy('joined_at', 'asc')
      .orderBy('user_id', 'asc')
      .limit(1)
      .executeTakeFirst();

    if (heir) {
      await exec
        .updateTable('circle_members')
        .set({ role: 'OWNER' })
        .where('circle_id', '=', circle.id)
        .where('user_id', '=', heir.user_id)
        .execute();
      await exec
        .updateTable('circles')
        .set({ owner_id: heir.user_id })
        .where('id', '=', circle.id)
        .execute();
    } else {
      await exec.deleteFrom('circles').where('id', '=', circle.id).execute();
    }
  }

  await exec.deleteFrom('circle_members').where('user_id', '=', userId).execute();
}

/** Valeurs par défaut semées, exposées pour les tests de configuration. */
export const CIRCLE_DEFAULT_CONFIG = {
  weeklyTarget: CIRCLE_WEEKLY_TARGET,
  weeklyRewardEcus: CIRCLE_WEEKLY_REWARD_ECUS,
} as const;

/** Cercle du joueur pour la route. */
export async function getMyCircleForUser(
  userId: string,
  options: { weekStart?: string } = {},
): Promise<CircleMyView> {
  return getMyCircle(db, userId, undefined, options);
}

/** Création de cercle pour la route, dans sa transaction. */
export async function createCircleForUser(
  userId: string,
  input: { name: string; emblem: string },
): Promise<{ circle: CircleState }> {
  return db.transaction().execute((trx) => createCircle(trx, userId, input));
}

/** Adhésion à un cercle pour la route, dans sa transaction. */
export async function joinCircleForUser(
  userId: string,
  inviteCodeInput: string,
): Promise<{ circle: CircleState }> {
  return db.transaction().execute((trx) => joinCircle(trx, userId, inviteCodeInput));
}

/** Départ d'un cercle pour la route, dans sa transaction. */
export async function leaveCircleForUser(userId: string): Promise<{ left: true }> {
  return db.transaction().execute((trx) => leaveCircle(trx, userId));
}

/** Classement des cercles pour la route. */
export async function getLeaderboardForUser(
  userId: string,
  limit: number,
  offset: number,
): Promise<CircleLeaderboardView> {
  return getLeaderboard(db, userId, limit, offset);
}

/** Réclamation hebdomadaire pour la route, dans sa transaction. */
export async function claimWeeklyRewardForUser(
  userId: string,
  options: { weekStart?: string; tierId?: string } = {},
): Promise<CircleRewardView> {
  return db.transaction().execute((trx) => claimWeeklyReward(trx, userId, undefined, options));
}
