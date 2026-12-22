import {
  COMPLETION_REWARD_KINDS,
  COMPLETION_REWARD_TIERS,
  type CompletionRewardClaimed,
  type CompletionRewardEligible,
  type CompletionRewardKind,
  type CompletionRewardsClaimResult,
  type CompletionRewardsView,
  type CompletionRewardTier,
  completionLedgerReason,
  completionRewardCode,
  completionRewardCodeParts,
  completionRewardNotificationRef,
  completionTierReached,
} from '@hexamap/shared';
import { sql } from 'kysely';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { type CompletionRewardsConfig, readCompletionRewardsConfig } from './config';
import type { Executor } from './draw';
import { emitNotification } from './notifications';

interface EntityStats {
  kind: CompletionRewardKind;
  code: string;
  nom: string;
  totalCommunes: number;
  ownedCommunes: number;
}

interface EntityRow {
  code: string;
  nom: string;
  total: number;
  owned: number;
}

/**
 * Départements et régions du référentiel porteurs d'au moins une commune, avec
 * le nombre de communes `COMMUNE` distinctes possédées par le joueur. Un
 * département ou une région sans commune référencée n'atteint aucun palier.
 */
async function findEntityStats(exec: Executor, userId: string): Promise<EntityStats[]> {
  const result = await exec
    .selectNoFrom([
      sql<{
        departements: EntityRow[];
        regions: EntityRow[];
      }>`(
        with owned as (
          select distinct ref_code as code_insee
          from user_cards
          where user_id = ${userId} and category = 'COMMUNE'
        ),
        departement_stats as (
          select
            c.code_departement as code,
            coalesce(d.nom, c.code_departement) as nom,
            count(c.code_insee)::int as total_communes,
            count(c.code_insee) filter (where o.code_insee is not null)::int as owned_communes
          from ref_communes c
          left join ref_departements d on d.code = c.code_departement
          left join owned o on o.code_insee = c.code_insee
          group by c.code_departement, d.nom
        ),
        region_stats as (
          select
            c.code_region as code,
            coalesce(r.nom, c.code_region) as nom,
            count(c.code_insee)::int as total_communes,
            count(c.code_insee) filter (where o.code_insee is not null)::int as owned_communes
          from ref_communes c
          left join ref_regions r on r.code = c.code_region
          left join owned o on o.code_insee = c.code_insee
          group by c.code_region, r.nom
        )
        select json_build_object(
          'departements', coalesce((
            select json_agg(
              json_build_object(
                'code', code,
                'nom', nom,
                'total', total_communes,
                'owned', owned_communes
              )
              order by code
            )
            from departement_stats
            where total_communes > 0
          ), '[]'::json),
          'regions', coalesce((
            select json_agg(
              json_build_object(
                'code', code,
                'nom', nom,
                'total', total_communes,
                'owned', owned_communes
              )
              order by code
            )
            from region_stats
            where total_communes > 0
          ), '[]'::json)
        )
      )`.as('payload'),
    ])
    .executeTakeFirstOrThrow();

  const entities: EntityStats[] = [];
  for (const row of result.payload.departements) {
    entities.push({
      kind: 'DEPARTEMENT',
      code: row.code,
      nom: row.nom,
      totalCommunes: row.total,
      ownedCommunes: row.owned,
    });
  }
  for (const row of result.payload.regions) {
    entities.push({
      kind: 'REGION',
      code: row.code,
      nom: row.nom,
      totalCommunes: row.total,
      ownedCommunes: row.owned,
    });
  }
  return entities;
}

async function readClaimed(exec: Executor, userId: string): Promise<CompletionRewardClaimed[]> {
  const rows = await exec
    .selectFrom('completion_rewards')
    .select(['kind', 'code', 'reward_ecus', 'claimed_at'])
    .where('user_id', '=', userId)
    .execute();

  const parsed = rows.map((row) => {
    const parts = completionRewardCodeParts(row.code);
    // Une ligne historique sans suffixe de palier représente l'ancien 100 %.
    const tier: CompletionRewardTier = parts.tier ?? 100;
    return { row, entityCode: parts.entityCode, tier };
  });

  const deptCodes = [
    ...new Set(
      parsed.filter((entry) => entry.row.kind === 'DEPARTEMENT').map((entry) => entry.entityCode),
    ),
  ];
  const regionCodes = [
    ...new Set(
      parsed.filter((entry) => entry.row.kind === 'REGION').map((entry) => entry.entityCode),
    ),
  ];

  const [depts, regions] = await Promise.all([
    deptCodes.length === 0
      ? Promise.resolve([] as { code: string; nom: string }[])
      : exec
          .selectFrom('ref_departements')
          .select(['code', 'nom'])
          .where('code', 'in', deptCodes)
          .execute(),
    regionCodes.length === 0
      ? Promise.resolve([] as { code: string; nom: string }[])
      : exec
          .selectFrom('ref_regions')
          .select(['code', 'nom'])
          .where('code', 'in', regionCodes)
          .execute(),
  ]);
  const nomDept = new Map(depts.map((row) => [row.code, row.nom] as const));
  const nomRegion = new Map(regions.map((row) => [row.code, row.nom] as const));

  const claimed: CompletionRewardClaimed[] = parsed.map(({ row, entityCode, tier }) => ({
    kind: row.kind,
    code: row.code,
    nom:
      row.kind === 'DEPARTEMENT'
        ? (nomDept.get(entityCode) ?? entityCode)
        : (nomRegion.get(entityCode) ?? entityCode),
    tier,
    rewardEcus: row.reward_ecus,
    claimedAt: row.claimed_at.toISOString(),
  }));

  const order = new Map(COMPLETION_REWARD_KINDS.map((kind, index) => [kind, index] as const));
  return claimed.sort(
    (a, b) =>
      (order.get(a.kind) ?? 0) - (order.get(b.kind) ?? 0) ||
      completionRewardCodeParts(a.code).entityCode.localeCompare(
        completionRewardCodeParts(b.code).entityCode,
      ) ||
      a.tier - b.tier,
  );
}

/**
 * Compatibilité avec l'ancienne réclamation (P0.5) : une ligne historique
 * `completion_rewards` dont le `code` est le code brut de l'entité, sans suffixe
 * `:tier`, représente l'ancien 100 % déjà payé (50 ou 250 écus). Choix retenu :
 * tous les paliers de cette entité sont considérés comme déjà réclamés, on ne
 * re-crédite jamais cette entité, et les autres entités ne sont pas bloquées.
 * Les lignes historiques ne sont pas réécrites en base.
 */
function indexClaimedRows(rows: readonly { kind: CompletionRewardKind; code: string }[]): {
  claimedKeys: Set<string>;
  legacyEntities: Set<string>;
} {
  const claimedKeys = new Set<string>();
  const legacyEntities = new Set<string>();
  for (const row of rows) {
    claimedKeys.add(`${row.kind}:${row.code}`);
    const parts = completionRewardCodeParts(row.code);
    if (parts.tier === null) {
      legacyEntities.add(`${row.kind}:${parts.entityCode}`);
    }
  }
  return { claimedKeys, legacyEntities };
}

function eligibleTiersForEntity(
  entity: EntityStats,
  config: CompletionRewardsConfig,
  claimedKeys: ReadonlySet<string>,
  legacyEntities: ReadonlySet<string>,
): CompletionRewardEligible[] {
  if (legacyEntities.has(`${entity.kind}:${entity.code}`)) return [];
  const amounts =
    entity.kind === 'DEPARTEMENT' ? config.departmentEcusByTier : config.regionEcusByTier;
  const rewards: CompletionRewardEligible[] = [];

  for (const tier of COMPLETION_REWARD_TIERS) {
    if (!completionTierReached(entity.ownedCommunes, entity.totalCommunes, tier)) continue;
    const code = completionRewardCode(entity.code, tier);
    if (claimedKeys.has(`${entity.kind}:${code}`)) continue;
    rewards.push({
      kind: entity.kind,
      code,
      nom: entity.nom,
      tier,
      rewardEcus: amounts[tier],
    });
  }
  return rewards;
}

async function eligibleRewards(
  exec: Executor,
  userId: string,
  config: CompletionRewardsConfig,
): Promise<CompletionRewardEligible[]> {
  const entities = await findEntityStats(exec, userId);
  if (entities.length === 0) return [];

  const claimed = await exec
    .selectFrom('completion_rewards')
    .select(['kind', 'code'])
    .where('user_id', '=', userId)
    .execute();
  const { claimedKeys, legacyEntities } = indexClaimedRows(claimed);

  const eligible = entities.flatMap((entity) =>
    eligibleTiersForEntity(entity, config, claimedKeys, legacyEntities),
  );

  const order = new Map(COMPLETION_REWARD_KINDS.map((kind, index) => [kind, index] as const));
  return eligible.sort(
    (a, b) =>
      (order.get(a.kind) ?? 0) - (order.get(b.kind) ?? 0) ||
      completionRewardCodeParts(a.code).entityCode.localeCompare(
        completionRewardCodeParts(b.code).entityCode,
      ) ||
      a.tier - b.tier,
  );
}

/** État des récompenses de complétion : paliers éligibles non réclamés et historique. */
export async function getCompletionRewards(
  exec: Executor,
  userId: string,
): Promise<CompletionRewardsView> {
  const config = await readCompletionRewardsConfig(exec);
  if (!config.enabled) {
    return { enabled: false, eligible: [], claimed: [] };
  }

  const [eligible, claimed] = await Promise.all([
    eligibleRewards(exec, userId, config),
    readClaimed(exec, userId),
  ]);

  return { enabled: true, eligible, claimed };
}

/**
 * Réclame tous les paliers éligibles en une transaction. La ligne utilisateur
 * est verrouillée, chaque insertion `completion_rewards` sous clé
 * `(user_id, kind, code)` porte l'idempotence, et le grand-livre, le solde et la
 * notification suivent chaque ligne réellement insérée.
 */
export async function claimCompletionRewards(
  exec: Executor,
  userId: string,
  now: Date = new Date(),
): Promise<CompletionRewardsClaimResult> {
  const config = await readCompletionRewardsConfig(exec);
  if (!config.enabled) {
    throw new HttpError(
      503,
      'COMPLETION_REWARDS_DISABLED',
      'Les récompenses de complétion sont désactivées.',
    );
  }

  const user = await exec
    .selectFrom('user')
    .select('id')
    .where('id', '=', userId)
    .forUpdate()
    .executeTakeFirst();
  if (!user) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Compte introuvable.');
  }

  const eligible = await eligibleRewards(exec, userId, config);
  const claimed: CompletionRewardEligible[] = [];
  let totalEcus = 0;

  for (const reward of eligible) {
    const inserted = await exec
      .insertInto('completion_rewards')
      .values({
        user_id: userId,
        kind: reward.kind,
        code: reward.code,
        reward_ecus: reward.rewardEcus,
        claimed_at: now,
      })
      .onConflict((oc) => oc.columns(['user_id', 'kind', 'code']).doNothing())
      .returning('code')
      .executeTakeFirst();
    if (!inserted) continue;

    if (reward.rewardEcus > 0) {
      await exec
        .insertInto('currency_ledger')
        .values({
          user_id: userId,
          delta: reward.rewardEcus,
          reason: completionLedgerReason(reward.kind, reward.code),
        })
        .execute();
      await exec
        .updateTable('user')
        .set({ currency: sql<number>`coalesce(currency, 0) + ${reward.rewardEcus}` })
        .where('id', '=', userId)
        .execute();
    }

    await emitNotification(exec, {
      userId,
      kind: 'COMPLETION_REWARD',
      ref: completionRewardNotificationRef(reward.kind, reward.code),
      payload: {
        kind: reward.kind,
        code: reward.code,
        nom: reward.nom,
        ecus: reward.rewardEcus,
        palier: reward.tier,
      },
    });

    claimed.push(reward);
    totalEcus += reward.rewardEcus;
  }

  return { claimed, totalEcus };
}

/** État des récompenses de complétion pour les routes, lu sur la base racine. */
export async function getCompletionRewardsForUser(userId: string): Promise<CompletionRewardsView> {
  return getCompletionRewards(db, userId);
}

/** Réclamation des paliers éligibles, transaction portée par le service. */
export async function claimCompletionRewardsForUser(
  userId: string,
  now: Date = new Date(),
): Promise<CompletionRewardsClaimResult> {
  return db.transaction().execute((trx) => claimCompletionRewards(trx, userId, now));
}
