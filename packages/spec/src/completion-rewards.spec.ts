import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations } from '@hexamap/db';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

const refs = {
  region1: `${prefix}-R1`,
  region2: `${prefix}-R2`,
  dept1: `${prefix}-D1`,
  dept2: `${prefix}-D2`,
  dept3: `${prefix}-D3`,
  communesD1: [`${prefix}-C11`, `${prefix}-C12`],
  communesD2: [`${prefix}-C21`, `${prefix}-C22`],
  communesD3: [`${prefix}-C31`, `${prefix}-C32`],
};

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

async function seedRegionDept(
  regionCode: string,
  regionNom: string,
  deptCode: string,
  deptNom: string,
  communes: string[],
): Promise<void> {
  const region = await db
    .selectFrom('ref_regions')
    .select('code')
    .where('code', '=', regionCode)
    .executeTakeFirst();
  if (!region) {
    await db.insertInto('ref_regions').values({ code: regionCode, nom: regionNom }).execute();
  }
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

  await seedRegionDept(
    refs.region1,
    'Région Complétion',
    refs.dept1,
    'Département Un',
    refs.communesD1,
  );
  await db
    .insertInto('ref_departements')
    .values({
      code: refs.dept2,
      nom: 'Département Deux',
      code_region: refs.region1,
      population: 1000,
    })
    .execute();
  for (const [index, code] of refs.communesD2.entries()) {
    await db
      .insertInto('ref_communes')
      .values({
        code_insee: code,
        nom: `Commune ${refs.dept2}-${index}`,
        code_departement: refs.dept2,
        code_region: refs.region1,
        population: 5000,
        rarete: 'RARE',
        score_base: 900,
      })
      .execute();
  }
  await seedRegionDept(
    refs.region2,
    'Région Solitaire',
    refs.dept3,
    'Département Trois',
    refs.communesD3,
  );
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

describe('P0.5 — récompenses de complétion département/région', () => {
  it('expose un département complet éligible, pas celui incomplet, puis le réclame une fois', async () => {
    const player = await signUp('claim');
    for (const code of refs.communesD1) {
      await insertCommuneCard(player.userId, code);
    }

    const state = await authFetch('/api/v1/completion/rewards', {}, player.cookie);
    expect(state.status).toBe(200);
    const body = (await state.json()) as {
      enabled: boolean;
      eligible: Array<{ kind: string; code: string; nom: string; rewardEcus: number }>;
      claimed: unknown[];
    };
    expect(body.enabled).toBe(true);
    expect(body.eligible).toContainEqual({
      kind: 'DEPARTEMENT',
      code: refs.dept1,
      nom: 'Département Un',
      rewardEcus: 50,
    });
    expect(body.eligible.some((entry) => entry.code === refs.dept2)).toBe(false);
    expect(body.claimed).toHaveLength(0);

    const claim = await authFetch(
      '/api/v1/completion/rewards/claim',
      { method: 'POST' },
      player.cookie,
    );
    expect(claim.status).toBe(200);
    const claimBody = (await claim.json()) as {
      claimed: Array<{ kind: string; code: string; nom: string; rewardEcus: number }>;
      totalEcus: number;
    };
    expect(claimBody.claimed).toEqual([
      { kind: 'DEPARTEMENT', code: refs.dept1, nom: 'Département Un', rewardEcus: 50 },
    ]);
    expect(claimBody.totalEcus).toBe(50);
    expect(await readCurrency(player.userId)).toBe(50);

    const ledger = await db
      .selectFrom('currency_ledger')
      .select(['reason', 'delta'])
      .where('user_id', '=', player.userId)
      .execute();
    expect(ledger).toEqual([{ reason: `COMPLETION_REWARD:DEPARTEMENT:${refs.dept1}`, delta: 50 }]);
    const rows = await db
      .selectFrom('completion_rewards')
      .select(['kind', 'code', 'reward_ecus'])
      .where('user_id', '=', player.userId)
      .execute();
    expect(rows).toEqual([{ kind: 'DEPARTEMENT', code: refs.dept1, reward_ecus: 50 }]);

    const notifications = await authFetch('/api/v1/notifications?family=REWARD', {}, player.cookie);
    const notifBody = (await notifications.json()) as { items: Array<{ kind: string }> };
    expect(notifBody.items.some((item) => item.kind === 'COMPLETION_REWARD')).toBe(true);

    const after = await authFetch('/api/v1/completion/rewards', {}, player.cookie);
    const afterBody = (await after.json()) as {
      eligible: unknown[];
      claimed: Array<{ code: string }>;
    };
    expect(afterBody.eligible).toHaveLength(0);
    expect(afterBody.claimed.some((entry) => entry.code === refs.dept1)).toBe(true);

    const second = await authFetch(
      '/api/v1/completion/rewards/claim',
      { method: 'POST' },
      player.cookie,
    );
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ claimed: [], totalEcus: 0 });
    expect(await readCurrency(player.userId)).toBe(50);

    // La carte posée (verrouillée) reste possédée ; la perdre retire l'éligibilité.
    await db
      .updateTable('user_cards')
      .set({ locked: true })
      .where('user_id', '=', player.userId)
      .execute();
    const stillOwned = await authFetch('/api/v1/completion/rewards', {}, player.cookie);
    expect(
      ((await stillOwned.json()) as { claimed: Array<{ code: string }> }).claimed.some(
        (entry) => entry.code === refs.dept1,
      ),
    ).toBe(true);

    const other = await signUp('loss');
    for (const code of refs.communesD1) {
      await insertCommuneCard(other.userId, code);
    }
    await db
      .deleteFrom('user_cards')
      .where('user_id', '=', other.userId)
      .where('ref_code', '=', refs.communesD1[0] ?? '')
      .execute();
    const lost = await authFetch('/api/v1/completion/rewards', {}, other.cookie);
    expect(((await lost.json()) as { eligible: unknown[] }).eligible).toHaveLength(0);
  });

  it('les doublons de cartes ne comptent pas deux fois', async () => {
    const player = await signUp('dupes');
    const first = refs.communesD1[0] ?? '';
    await insertCommuneCard(player.userId, first);
    await insertCommuneCard(player.userId, first);
    const res = await authFetch('/api/v1/completion/rewards', {}, player.cookie);
    const body = (await res.json()) as { eligible: unknown[] };
    expect(body.eligible).toHaveLength(0);
  });

  it('récompense la région séparément du département', async () => {
    const player = await signUp('region');
    for (const code of refs.communesD3) {
      await insertCommuneCard(player.userId, code);
    }

    const state = await authFetch('/api/v1/completion/rewards', {}, player.cookie);
    const body = (await state.json()) as {
      eligible: Array<{ kind: string; code: string; nom: string; rewardEcus: number }>;
    };
    expect(body.eligible).toContainEqual({
      kind: 'DEPARTEMENT',
      code: refs.dept3,
      nom: 'Département Trois',
      rewardEcus: 50,
    });
    expect(body.eligible).toContainEqual({
      kind: 'REGION',
      code: refs.region2,
      nom: 'Région Solitaire',
      rewardEcus: 250,
    });

    const claim = await authFetch(
      '/api/v1/completion/rewards/claim',
      { method: 'POST' },
      player.cookie,
    );
    expect(claim.status).toBe(200);
    const claimBody = (await claim.json()) as {
      claimed: Array<{ kind: string; code: string }>;
      totalEcus: number;
    };
    expect(claimBody.totalEcus).toBe(300);
    expect(claimBody.claimed.map((entry) => `${entry.kind}:${entry.code}`)).toEqual([
      `DEPARTEMENT:${refs.dept3}`,
      `REGION:${refs.region2}`,
    ]);
    expect(await readCurrency(player.userId)).toBe(300);
    const ledgerReasons = (
      await db
        .selectFrom('currency_ledger')
        .select('reason')
        .where('user_id', '=', player.userId)
        .orderBy('reason')
        .execute()
    ).map((row) => row.reason);
    expect(ledgerReasons).toEqual([
      `COMPLETION_REWARD:DEPARTEMENT:${refs.dept3}`,
      `COMPLETION_REWARD:REGION:${refs.region2}`,
    ]);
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
