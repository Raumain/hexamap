import {
  COMPLETION_REWARD_KINDS,
  type CompletionRewardClaimed,
  type CompletionRewardEligible,
  type CompletionRewardKind,
  type CompletionRewardsClaimResult,
  type CompletionRewardsView,
  completionLedgerReason,
  completionRewardNotificationRef,
} from '@hexamap/shared';
import { sql } from 'kysely';
import { HttpError } from '../lib/http-error';
import { readCompletionRewardsConfig } from './config';
import type { Executor } from './draw';
import { emitNotification } from './notifications';

interface CompleteEntity {
  kind: CompletionRewardKind;
  code: string;
  nom: string;
}

/**
 * Départements et régions entièrement couverts par les cartes `COMMUNE`
 * distinctes du joueur. Un département n'est complet que si son référentiel
 * porte au moins une commune ; une région suit la même règle sur ses communes
 * (le calcul de `services/atlas.ts` : `communesOwned = communesTotal`).
 */
async function findCompleteEntities(exec: Executor, userId: string): Promise<CompleteEntity[]> {
  const result = await exec
    .selectNoFrom([
      sql<{
        departements: Array<{ code: string; nom: string }>;
        regions: Array<{ code: string; nom: string }>;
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
            select json_agg(json_build_object('code', code, 'nom', nom) order by code)
            from departement_stats
            where total_communes > 0 and owned_communes = total_communes
          ), '[]'::json),
          'regions', coalesce((
            select json_agg(json_build_object('code', code, 'nom', nom) order by code)
            from region_stats
            where total_communes > 0 and owned_communes = total_communes
          ), '[]'::json)
        )
      )`.as('payload'),
    ])
    .executeTakeFirstOrThrow();

  const entities: CompleteEntity[] = [];
  for (const row of result.payload.departements) {
    entities.push({ kind: 'DEPARTEMENT', code: row.code, nom: row.nom });
  }
  for (const row of result.payload.regions) {
    entities.push({ kind: 'REGION', code: row.code, nom: row.nom });
  }
  return entities;
}

async function readClaimed(exec: Executor, userId: string): Promise<CompletionRewardClaimed[]> {
  const rows = await exec
    .selectFrom('completion_rewards')
    .select(['kind', 'code', 'reward_ecus', 'claimed_at'])
    .where('user_id', '=', userId)
    .orderBy('kind', 'asc')
    .orderBy('code', 'asc')
    .execute();

  const deptCodes = rows.filter((row) => row.kind === 'DEPARTEMENT').map((row) => row.code);
  const regionCodes = rows.filter((row) => row.kind === 'REGION').map((row) => row.code);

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

  return rows.map((row) => ({
    kind: row.kind,
    code: row.code,
    nom:
      row.kind === 'DEPARTEMENT'
        ? (nomDept.get(row.code) ?? row.code)
        : (nomRegion.get(row.code) ?? row.code),
    rewardEcus: row.reward_ecus,
    claimedAt: row.claimed_at.toISOString(),
  }));
}

async function eligibleRewards(
  exec: Executor,
  userId: string,
  departmentEcus: number,
  regionEcus: number,
): Promise<CompletionRewardEligible[]> {
  const entities = await findCompleteEntities(exec, userId);
  if (entities.length === 0) return [];

  const claimed = await exec
    .selectFrom('completion_rewards')
    .select(['kind', 'code'])
    .where('user_id', '=', userId)
    .execute();
  const claimedKeys = new Set(claimed.map((row) => `${row.kind}:${row.code}`));

  const eligible = entities
    .filter((entity) => !claimedKeys.has(`${entity.kind}:${entity.code}`))
    .map((entity) => ({
      kind: entity.kind,
      code: entity.code,
      nom: entity.nom,
      rewardEcus: entity.kind === 'DEPARTEMENT' ? departmentEcus : regionEcus,
    }));

  const order = new Map(COMPLETION_REWARD_KINDS.map((kind, index) => [kind, index] as const));
  return eligible.sort(
    (a, b) => (order.get(a.kind) ?? 0) - (order.get(b.kind) ?? 0) || a.code.localeCompare(b.code),
  );
}

/** État des récompenses de complétion : éligibles non réclamées et historique. */
export async function getCompletionRewards(
  exec: Executor,
  userId: string,
): Promise<CompletionRewardsView> {
  const config = await readCompletionRewardsConfig(exec);
  if (!config.enabled) {
    return { enabled: false, eligible: [], claimed: [] };
  }

  const [eligible, claimed] = await Promise.all([
    eligibleRewards(exec, userId, config.departmentEcus, config.regionEcus),
    readClaimed(exec, userId),
  ]);

  return { enabled: true, eligible, claimed };
}

/**
 * Réclame toutes les récompenses éligibles en une transaction. La ligne
 * utilisateur est verrouillée, chaque insertion `completion_rewards` sous clé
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

  const eligible = await eligibleRewards(exec, userId, config.departmentEcus, config.regionEcus);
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
      },
    });

    claimed.push(reward);
    totalEcus += reward.rewardEcus;
  }

  return { claimed, totalEcus };
}
