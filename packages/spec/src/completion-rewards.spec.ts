import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations } from '@hexamap/db';
import {
  COMPLETION_REWARD_TIERS,
  completionHighestReachedTier,
  completionNextTier,
  completionRewardCode,
  completionRewardCodeParts,
  completionTierReached,
  completionTierTarget,
} from '@hexamap/shared';
import { completionRewardLabel } from '../../../apps/web/src/content/completion';
import { GUICHIET } from '../../../apps/web/src/content/guichet';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

function communeCodes(dept: string): string[] {
  return Array.from({ length: 10 }, (_, index) => `${prefix}-${dept}-C${index + 1}`);
}

const refs = {
  region1: `${prefix}-R1`,
  region2: `${prefix}-R2`,
  dept1: `${prefix}-D1`,
  dept2: `${prefix}-D2`,
  dept3: `${prefix}-D3`,
  communesD1: communeCodes('D1'),
  communesD2: communeCodes('D2'),
  communesD3: communeCodes('D3'),
};

interface RewardView {
  kind: string;
  code: string;
  nom: string;
  tier: number;
  rewardEcus: number;
}

interface ClaimBody {
  claimed: RewardView[];
  totalEcus: number;
}

interface RewardsState {
  enabled: boolean;
  eligible: RewardView[];
  claimed: Array<RewardView & { claimedAt: string }>;
}

interface NotificationItem {
  kind: string;
  payload: Record<string, unknown>;
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<{ cookie: string; userId: string }> {
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email: `completion-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo: `${prefix}-${label}-${crypto.randomUUID().slice(0, 6)}`,
      }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  createdUserIds.push(body.user.id);
  return { cookie: extractSessionCookie(res), userId: body.user.id };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

async function insertCommuneCard(userId: string, code: string): Promise<string> {
  const row = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: 'COMMUNE',
      ref_code: code,
      rarity: 'RARE',
      score: 500,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

async function insertCard(
  userId: string,
  category: 'DEPARTEMENT' | 'REGION' | 'RUE',
  refCode: string,
): Promise<void> {
  await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category,
      ref_code: refCode,
      rarity: 'RARE',
      score: 500,
    })
    .execute();
}

async function getRewards(cookie: string): Promise<RewardsState> {
  const res = await authFetch('/api/v1/completion/rewards', {}, cookie);
  expect(res.status).toBe(200);
  return (await res.json()) as RewardsState;
}

async function claimRewards(cookie: string): Promise<ClaimBody> {
  const res = await authFetch('/api/v1/completion/rewards/claim', { method: 'POST' }, cookie);
  expect(res.status).toBe(200);
  return (await res.json()) as ClaimBody;
}

async function readCompletionNotifications(cookie: string): Promise<NotificationItem[]> {
  const res = await authFetch('/api/v1/notifications?family=REWARD', {}, cookie);
  expect(res.status).toBe(200);
  const body = (await res.json()) as { items: NotificationItem[] };
  return body.items.filter((item) => item.kind === 'COMPLETION_REWARD');
}

async function setEnabled(value: boolean): Promise<void> {
  await db
    .updateTable('game_config')
    .set({ value, updated_at: new Date() })
    .where('key', '=', 'COMPLETION_REWARDS_ENABLED')
    .execute();
}

async function readCurrency(userId: string): Promise<number> {
  const row = await db
    .selectFrom('user')
    .select('currency')
    .where('id', '=', userId)
    .executeTakeFirst();
  return row?.currency ?? 0;
}

async function readLedger(userId: string): Promise<Array<{ reason: string; delta: number }>> {
  return db
    .selectFrom('currency_ledger')
    .select(['reason', 'delta'])
    .where('user_id', '=', userId)
    .orderBy('reason', 'asc')
    .execute();
}

async function readRewardRows(
  userId: string,
): Promise<Array<{ kind: string; code: string; reward_ecus: number }>> {
  return db
    .selectFrom('completion_rewards')
    .select(['kind', 'code', 'reward_ecus'])
    .where('user_id', '=', userId)
    .orderBy('kind', 'asc')
    .orderBy('code', 'asc')
    .execute();
}

async function seedRegion(regionCode: string, regionNom: string): Promise<void> {
  const region = await db
    .selectFrom('ref_regions')
    .select('code')
    .where('code', '=', regionCode)
    .executeTakeFirst();
  if (!region) {
    await db.insertInto('ref_regions').values({ code: regionCode, nom: regionNom }).execute();
  }
}

async function seedDepartement(
  regionCode: string,
  deptCode: string,
  deptNom: string,
  communes: string[],
): Promise<void> {
  await db
    .insertInto('ref_departements')
    .values({
      code: deptCode,
      nom: deptNom,
      code_region: regionCode,
      population: 1000,
    })
    .execute();
  for (const [index, code] of communes.entries()) {
    await db
      .insertInto('ref_communes')
      .values({
        code_insee: code,
        nom: `Commune ${deptCode}-${index}`,
        code_departement: deptCode,
        code_region: regionCode,
        population: 5000,
        rarete: 'RARE',
        score_base: 900,
      })
      .execute();
  }
}

beforeAll(async () => {
  await runMigrations(db);

  await seedRegion(refs.region1, 'Région Complétion');
  await seedDepartement(refs.region1, refs.dept1, 'Département Un', refs.communesD1);
  await seedDepartement(refs.region1, refs.dept2, 'Département Deux', refs.communesD2);
  await seedRegion(refs.region2, 'Région Solitaire');
  await seedDepartement(refs.region2, refs.dept3, 'Département Trois', refs.communesD3);
});

afterAll(async () => {
  await setEnabled(true);
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db
    .deleteFrom('ref_communes')
    .where('code_insee', 'in', [...refs.communesD1, ...refs.communesD2, ...refs.communesD3])
    .execute();
  await db
    .deleteFrom('ref_departements')
    .where('code', 'in', [refs.dept1, refs.dept2, refs.dept3])
    .execute();
  await db.deleteFrom('ref_regions').where('code', 'in', [refs.region1, refs.region2]).execute();
  await db.destroy();
});

describe('B18 — récompenses de complétion par paliers de pourcentage', () => {
  it('progresse par paliers exacts puis ne crédite qu’une fois', async () => {
    const player = await signUp('claim');

    const empty = await getRewards(player.cookie);
    expect(empty.enabled).toBe(true);
    expect(empty.eligible).toEqual([]);
    expect(empty.claimed).toEqual([]);
    expect(await claimRewards(player.cookie)).toEqual({ claimed: [], totalEcus: 0 });
    expect(await readCurrency(player.userId)).toBe(0);

    // 1 / 10 = 10 % sur D3 et R2 (20 % de 10 = 10 % pour la région aussi).
    await insertCommuneCard(player.userId, refs.communesD3[0] ?? '');
    const tenPercent = await getRewards(player.cookie);
    expect(tenPercent.eligible).toEqual([
      {
        kind: 'DEPARTEMENT',
        code: `${refs.dept3}:10`,
        nom: 'Département Trois',
        tier: 10,
        rewardEcus: 5,
      },
      {
        kind: 'REGION',
        code: `${refs.region2}:10`,
        nom: 'Région Solitaire',
        tier: 10,
        rewardEcus: 25,
      },
    ]);
    expect(await claimRewards(player.cookie)).toEqual({
      claimed: tenPercent.eligible,
      totalEcus: 30,
    });
    expect(await readCurrency(player.userId)).toBe(30);
    expect(await readLedger(player.userId)).toEqual([
      { reason: `COMPLETION_REWARD:DEPARTEMENT:${refs.dept3}:10`, delta: 5 },
      { reason: `COMPLETION_REWARD:REGION:${refs.region2}:10`, delta: 25 },
    ]);
    expect(await readRewardRows(player.userId)).toEqual([
      { kind: 'DEPARTEMENT', code: `${refs.dept3}:10`, reward_ecus: 5 },
      { kind: 'REGION', code: `${refs.region2}:10`, reward_ecus: 25 },
    ]);
    const notifsAfterTen = await readCompletionNotifications(player.cookie);
    expect(notifsAfterTen).toHaveLength(2);
    expect(notifsAfterTen.map((item) => item.payload)).toEqual(
      expect.arrayContaining([
        {
          kind: 'DEPARTEMENT',
          code: `${refs.dept3}:10`,
          nom: 'Département Trois',
          ecus: 5,
          palier: 10,
        },
        {
          kind: 'REGION',
          code: `${refs.region2}:10`,
          nom: 'Région Solitaire',
          ecus: 25,
          palier: 10,
        },
      ]),
    );

    // 2 / 10 = 20 % : aucun palier nouveau, réclamation sans effet.
    await insertCommuneCard(player.userId, refs.communesD3[1] ?? '');
    expect((await getRewards(player.cookie)).eligible).toEqual([]);
    expect(await claimRewards(player.cookie)).toEqual({ claimed: [], totalEcus: 0 });
    expect(await readCurrency(player.userId)).toBe(30);
    expect(await readLedger(player.userId)).toHaveLength(2);
    expect(await readCompletionNotifications(player.cookie)).toHaveLength(2);

    // 3 / 10 = 30 % : palier 25 % (5 + 25 = 30).
    await insertCommuneCard(player.userId, refs.communesD3[2] ?? '');
    const quarter = await getRewards(player.cookie);
    expect(quarter.eligible.map((entry) => `${entry.kind}:${entry.code}:${entry.tier}`)).toEqual([
      `DEPARTEMENT:${refs.dept3}:25:25`,
      `REGION:${refs.region2}:25:25`,
    ]);
    expect(quarter.eligible.map((entry) => entry.rewardEcus)).toEqual([5, 25]);
    expect((await claimRewards(player.cookie)).totalEcus).toBe(30);
    expect(await readCurrency(player.userId)).toBe(60);

    // 4 / 10 = 40 % : rien de plus que le palier 25 % déjà réclamé.
    await insertCommuneCard(player.userId, refs.communesD3[3] ?? '');
    expect((await getRewards(player.cookie)).eligible).toEqual([]);

    // 5 / 10 = 50 % : palier 50 % (10 + 50 = 60).
    await insertCommuneCard(player.userId, refs.communesD3[4] ?? '');
    const half = await getRewards(player.cookie);
    expect(half.eligible.map((entry) => `${entry.code}:${entry.tier}`)).toEqual([
      `${refs.dept3}:50:50`,
      `${refs.region2}:50:50`,
    ]);
    expect(half.eligible.map((entry) => entry.rewardEcus)).toEqual([10, 50]);
    expect((await claimRewards(player.cookie)).totalEcus).toBe(60);
    expect(await readCurrency(player.userId)).toBe(120);

    // 8 / 10 = 80 % : palier 75 % (10 + 50 = 60).
    for (const code of refs.communesD3.slice(5, 8)) {
      await insertCommuneCard(player.userId, code);
    }
    const threeQuarters = await getRewards(player.cookie);
    expect(threeQuarters.eligible.map((entry) => `${entry.code}:${entry.tier}`)).toEqual([
      `${refs.dept3}:75:75`,
      `${refs.region2}:75:75`,
    ]);
    expect(threeQuarters.eligible.map((entry) => entry.rewardEcus)).toEqual([10, 50]);
    expect((await claimRewards(player.cookie)).totalEcus).toBe(60);
    expect(await readCurrency(player.userId)).toBe(180);

    // 10 / 10 = 100 % : palier 100 % (20 + 100 = 120), total 300.
    for (const code of refs.communesD3.slice(8)) {
      await insertCommuneCard(player.userId, code);
    }
    const complete = await getRewards(player.cookie);
    expect(complete.eligible.map((entry) => `${entry.code}:${entry.tier}`)).toEqual([
      `${refs.dept3}:100:100`,
      `${refs.region2}:100:100`,
    ]);
    expect(complete.eligible.map((entry) => entry.rewardEcus)).toEqual([20, 100]);
    expect(await claimRewards(player.cookie)).toEqual({
      claimed: complete.eligible,
      totalEcus: 120,
    });
    expect(await readCurrency(player.userId)).toBe(300);

    const ledger = await readLedger(player.userId);
    expect(ledger).toHaveLength(10);
    expect(ledger.reduce((sum, row) => sum + row.delta, 0)).toBe(300);
    const rows = await readRewardRows(player.userId);
    expect(rows).toHaveLength(10);
    expect(rows.map((row) => row.code)).toEqual(
      expect.arrayContaining([
        `${refs.dept3}:10`,
        `${refs.dept3}:25`,
        `${refs.dept3}:50`,
        `${refs.dept3}:75`,
        `${refs.dept3}:100`,
        `${refs.region2}:10`,
        `${refs.region2}:25`,
        `${refs.region2}:50`,
        `${refs.region2}:75`,
        `${refs.region2}:100`,
      ]),
    );

    const notifs = await readCompletionNotifications(player.cookie);
    expect(notifs).toHaveLength(10);
    expect(notifs.every((item) => typeof item.payload.palier === 'number')).toBe(true);
    expect(notifs.map((item) => item.payload.palier).sort((a, b) => Number(a) - Number(b))).toEqual(
      [10, 10, 25, 25, 50, 50, 75, 75, 100, 100],
    );

    const after = await getRewards(player.cookie);
    expect(after.eligible).toEqual([]);
    expect(after.claimed).toHaveLength(10);
    const claimedDept = after.claimed.find((entry) => entry.code === `${refs.dept3}:100`);
    expect(claimedDept).toMatchObject({
      kind: 'DEPARTEMENT',
      code: `${refs.dept3}:100`,
      nom: 'Département Trois',
      tier: 100,
      rewardEcus: 20,
    });
    expect(typeof claimedDept?.claimedAt).toBe('string');

    expect(await claimRewards(player.cookie)).toEqual({ claimed: [], totalEcus: 0 });
    expect(await readCurrency(player.userId)).toBe(300);
    expect(await readLedger(player.userId)).toHaveLength(10);
    expect(await readCompletionNotifications(player.cookie)).toHaveLength(10);
  });

  it('les doublons de cartes ne comptent pas deux fois', async () => {
    const player = await signUp('dupes');
    const first = refs.communesD1[0] ?? '';
    await insertCommuneCard(player.userId, first);
    await insertCommuneCard(player.userId, first);
    // Les cartes d'autres catégories ne comptent jamais comme des communes.
    await insertCard(player.userId, 'DEPARTEMENT', refs.dept1);
    await insertCard(player.userId, 'REGION', refs.region1);
    await insertCard(player.userId, 'RUE', '900000001');

    const body = await getRewards(player.cookie);
    // 1 distinct sur 10 dans D1 : 10 % seulement, pas 25 %. R1 est à 1 / 20 = 5 %.
    expect(body.eligible).toEqual([
      {
        kind: 'DEPARTEMENT',
        code: `${refs.dept1}:10`,
        nom: 'Département Un',
        tier: 10,
        rewardEcus: 5,
      },
    ]);
  });

  it('deux réclamations concurrentes ne créditent jamais deux fois', async () => {
    const player = await signUp('race');
    for (const code of refs.communesD1) {
      await insertCommuneCard(player.userId, code);
    }

    // D1 complet : 50 écus. R1 à 10 / 20 = 50 % : paliers 10/25/50 = 25 + 25 + 50.
    const before = await getRewards(player.cookie);
    expect(before.eligible).toHaveLength(8);
    expect(before.eligible.reduce((sum, entry) => sum + entry.rewardEcus, 0)).toBe(150);

    const [firstRes, secondRes] = await Promise.all([
      authFetch('/api/v1/completion/rewards/claim', { method: 'POST' }, player.cookie),
      authFetch('/api/v1/completion/rewards/claim', { method: 'POST' }, player.cookie),
    ]);
    expect(firstRes.status).toBe(200);
    expect(secondRes.status).toBe(200);
    const first = (await firstRes.json()) as ClaimBody;
    const second = (await secondRes.json()) as ClaimBody;

    expect(first.totalEcus + second.totalEcus).toBe(150);
    const claimedKeys = [...first.claimed, ...second.claimed].map(
      (entry) => `${entry.kind}:${entry.code}`,
    );
    expect(claimedKeys).toHaveLength(8);
    expect(new Set(claimedKeys).size).toBe(8);
    expect([...claimedKeys].sort()).toEqual(
      before.eligible.map((entry) => `${entry.kind}:${entry.code}`).sort(),
    );

    expect(await readCurrency(player.userId)).toBe(150);
    const ledger = await readLedger(player.userId);
    expect(ledger).toHaveLength(8);
    expect(ledger.reduce((sum, row) => sum + row.delta, 0)).toBe(150);
    expect(await readRewardRows(player.userId)).toHaveLength(8);
    expect(await readCompletionNotifications(player.cookie)).toHaveLength(8);
  });

  it('compatibilité : une ligne historique sans suffixe bloque tous les paliers de son entité', async () => {
    const player = await signUp('legacy');
    for (const code of [...refs.communesD1, ...refs.communesD2]) {
      await insertCommuneCard(player.userId, code);
    }
    // Ancienne réclamation P0.5 : code brut sans suffixe, ancien 100 % payé.
    await db
      .insertInto('completion_rewards')
      .values({
        user_id: player.userId,
        kind: 'DEPARTEMENT',
        code: refs.dept1,
        reward_ecus: 50,
      })
      .execute();

    const state = await getRewards(player.cookie);
    expect(
      state.eligible.some(
        (entry) => entry.kind === 'DEPARTEMENT' && entry.code.startsWith(`${refs.dept1}:`),
      ),
    ).toBe(false);
    expect(state.eligible.some((entry) => entry.code === refs.dept1)).toBe(false);

    const claim = await claimRewards(player.cookie);
    expect(claim.claimed.some((entry) => entry.code.startsWith(`${refs.dept1}`))).toBe(false);
    expect(
      claim.claimed.some(
        (entry) => entry.kind === 'DEPARTEMENT' && entry.code.startsWith(`${refs.dept2}:`),
      ),
    ).toBe(true);
    expect(
      claim.claimed.some(
        (entry) => entry.kind === 'REGION' && entry.code.startsWith(`${refs.region1}:`),
      ),
    ).toBe(true);
    // D2 complet (50) + R1 complet (250) = 300, sans re-créditer D1.
    expect(claim.totalEcus).toBe(300);
    expect(await readCurrency(player.userId)).toBe(300);

    const rows = await readRewardRows(player.userId);
    expect(rows).toContainEqual({ kind: 'DEPARTEMENT', code: refs.dept1, reward_ecus: 50 });
    expect(rows.some((row) => row.code.startsWith(`${refs.dept1}:`))).toBe(false);
    expect(rows).toHaveLength(11);

    const ledger = await readLedger(player.userId);
    expect(ledger).toHaveLength(10);
    expect(ledger.reduce((sum, row) => sum + row.delta, 0)).toBe(300);
    expect(ledger.some((row) => row.reason.includes(refs.dept1))).toBe(false);

    const notifs = await readCompletionNotifications(player.cookie);
    expect(notifs).toHaveLength(10);
    expect(notifs.some((item) => String(item.payload.code).startsWith(refs.dept1))).toBe(false);

    expect(await claimRewards(player.cookie)).toEqual({ claimed: [], totalEcus: 0 });

    const after = await getRewards(player.cookie);
    expect(after.eligible).toEqual([]);
    expect(after.claimed).toHaveLength(11);
    expect(after.claimed.find((entry) => entry.code === refs.dept1)).toMatchObject({
      kind: 'DEPARTEMENT',
      code: refs.dept1,
      nom: 'Département Un',
      tier: 100,
      rewardEcus: 50,
    });
    expect(after.claimed.some((entry) => entry.code === `${refs.dept2}:100`)).toBe(true);
    expect(after.claimed.some((entry) => entry.code === `${refs.region1}:100`)).toBe(true);
  });

  it('une carte verrouillée reste comptée, la perdre retire l’éligibilité', async () => {
    const player = await signUp('loss');
    const cardId = await insertCommuneCard(player.userId, refs.communesD3[0] ?? '');
    await db.updateTable('user_cards').set({ locked: true }).where('id', '=', cardId).execute();
    expect((await getRewards(player.cookie)).eligible).toHaveLength(2);

    await db.deleteFrom('user_cards').where('id', '=', cardId).execute();
    expect((await getRewards(player.cookie)).eligible).toEqual([]);
  });

  it('désactivé : état vide exact et 503 sans écriture', async () => {
    const player = await signUp('disabled');
    for (const code of refs.communesD1) {
      await insertCommuneCard(player.userId, code);
    }
    await setEnabled(false);
    try {
      const state = await authFetch('/api/v1/completion/rewards', {}, player.cookie);
      expect(state.status).toBe(200);
      expect(await state.json()).toEqual({ enabled: false, eligible: [], claimed: [] });

      const claim = await authFetch(
        '/api/v1/completion/rewards/claim',
        { method: 'POST' },
        player.cookie,
      );
      expect(claim.status).toBe(503);
      expect(((await claim.json()) as { code: string }).code).toBe('COMPLETION_REWARDS_DISABLED');
      expect(await readCurrency(player.userId)).toBe(0);
      const rows = await db
        .selectFrom('completion_rewards')
        .select('code')
        .where('user_id', '=', player.userId)
        .execute();
      expect(rows).toHaveLength(0);
    } finally {
      await setEnabled(true);
    }
  });

  it('exige une session', async () => {
    expect((await authFetch('/api/v1/completion/rewards')).status).toBe(401);
    expect((await authFetch('/api/v1/completion/rewards/claim', { method: 'POST' })).status).toBe(
      401,
    );
  });
});

describe('B18 — seuils de paliers, codes et libellés (règles pures)', () => {
  it('calcule les seuils en entier pour un total de 10 communes', () => {
    expect(completionTierReached(0, 10, 10)).toBe(false);
    expect(completionTierReached(1, 10, 10)).toBe(true);
    expect(completionTierReached(2, 10, 25)).toBe(false);
    expect(completionTierReached(3, 10, 25)).toBe(true);
    expect(completionTierReached(4, 10, 50)).toBe(false);
    expect(completionTierReached(5, 10, 50)).toBe(true);
    expect(completionTierReached(7, 10, 75)).toBe(false);
    expect(completionTierReached(8, 10, 75)).toBe(true);
    expect(completionTierReached(9, 10, 100)).toBe(false);
    expect(completionTierReached(10, 10, 100)).toBe(true);

    expect(completionTierTarget(10, 10)).toBe(1);
    expect(completionTierTarget(10, 25)).toBe(3);
    expect(completionTierTarget(10, 50)).toBe(5);
    expect(completionTierTarget(10, 75)).toBe(8);
    expect(completionTierTarget(10, 100)).toBe(10);
  });

  it('gère un total non divisible (3 communes) et un total nul', () => {
    expect(completionTierTarget(3, 10)).toBe(1);
    expect(completionTierTarget(3, 25)).toBe(1);
    expect(completionTierTarget(3, 50)).toBe(2);
    expect(completionTierTarget(3, 75)).toBe(3);
    expect(completionTierTarget(3, 100)).toBe(3);

    expect(completionTierReached(0, 3, 10)).toBe(false);
    expect(completionTierReached(1, 3, 10)).toBe(true);
    expect(completionTierReached(0, 3, 25)).toBe(false);
    expect(completionTierReached(1, 3, 25)).toBe(true);
    expect(completionTierReached(1, 3, 50)).toBe(false);
    expect(completionTierReached(2, 3, 50)).toBe(true);
    expect(completionTierReached(2, 3, 75)).toBe(false);
    expect(completionTierReached(3, 3, 75)).toBe(true);

    for (const tier of COMPLETION_REWARD_TIERS) {
      expect(completionTierReached(0, 0, tier)).toBe(false);
      expect(completionTierTarget(0, tier)).toBe(0);
    }
    expect(completionHighestReachedTier(0, 0)).toBeNull();
    expect(completionNextTier(0, 0)).toBeNull();
  });

  it('détermine le palier atteint et le prochain palier', () => {
    expect(completionHighestReachedTier(0, 10)).toBeNull();
    expect(completionNextTier(0, 10)).toBe(10);
    expect(completionHighestReachedTier(1, 10)).toBe(10);
    expect(completionNextTier(1, 10)).toBe(25);
    expect(completionHighestReachedTier(5, 10)).toBe(50);
    expect(completionNextTier(5, 10)).toBe(75);
    expect(completionHighestReachedTier(10, 10)).toBe(100);
    expect(completionNextTier(10, 10)).toBeNull();
  });

  it('construit et relit les codes de palier, historique sans suffixe', () => {
    expect(completionRewardCode('D1', 25)).toBe('D1:25');
    expect(completionRewardCodeParts('D1:25')).toEqual({ entityCode: 'D1', tier: 25 });
    expect(completionRewardCodeParts('R1:100')).toEqual({ entityCode: 'R1', tier: 100 });
    expect(completionRewardCodeParts('D1')).toEqual({ entityCode: 'D1', tier: null });
    expect(completionRewardCodeParts('D1:33')).toEqual({ entityCode: 'D1:33', tier: null });
  });

  it('le libellé web nomme le code d’entité et le palier sans dire « complet »', () => {
    const label = completionRewardLabel({
      kind: 'DEPARTEMENT',
      code: 'D1:10',
      nom: 'Département Un',
      tier: 10,
      rewardEcus: 5,
    });
    expect(label).toBe('Département D1 · Département Un — palier 10 % — 5 écus');
    expect(label).not.toContain('complet');
  });

  it('le guichet annonce un palier atteint et gère un palier absent', () => {
    expect(GUICHIET.descriptions.COMPLETION_REWARD('DEPARTEMENT', 'Nom', 5, 10)).toBe(
      'Palier 10 % atteint — Département : Nom — 5 écus versés.',
    );
    expect(GUICHIET.descriptions.COMPLETION_REWARD('REGION', 'Nom', 25, 10)).toBe(
      'Palier 10 % atteint — Région : Nom — 25 écus versés.',
    );
    expect(GUICHIET.descriptions.COMPLETION_REWARD('DEPARTEMENT', null, 5, null)).toBe(
      'Récompense de complétion — Département — 5 écus versés.',
    );
  });
});
