import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { createDb, runMigrations, sql } from '@hexamap/db';
import * as migration0026 from '../../db/migrations/0026_referral';

/**
 * La base de test est prioritaire : `ci:check` passe `TEST_DATABASE_URL` dans `DATABASE_URL` du
 * processus de spécification, et `docker compose run dev` porte déjà `TEST_DATABASE_URL` par
 * `env_file`. La base de développement n'est jamais touchée.
 */
const db = createDb(process.env.TEST_DATABASE_URL?.trim() || (process.env.DATABASE_URL ?? ''));

/**
 * `up` et `down` sont typés sur `Kysely<unknown>` — une migration ne connaît pas le schéma
 * courant. Le seul écart avec `db` est un paramètre de type fantôme : aucun cast de valeur.
 */
const replay0026 = migration0026.up as unknown as (exec: typeof db) => Promise<void>;
const undo0026 = migration0026.down as unknown as (exec: typeof db) => Promise<void>;

const prefix = crypto.randomUUID().slice(0, 8);
const referrerId = `${prefix}-referrer`;
const referredId = `${prefix}-referred`;

const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';

/** Les six clés du §4.1, valeurs exactes. Toute clé manquante ou fausse fait échouer la spec. */
const REFERRAL_CONFIG: Readonly<Record<string, unknown>> = {
  REFERRAL_PAYOUTS_ENABLED: true,
  REFERRAL_REWARD_ECUS: 50,
  REFERRAL_BONUS_CHARGES: 1,
  REFERRAL_MIN_TICKETS: 6,
  REFERRAL_MONTHLY_CAP: 10,
  REFERRAL_CLAIM_WINDOW_MS: 604800000,
};

const CONFIG_KEYS = Object.keys(REFERRAL_CONFIG);

async function pgErrorCode(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    return (error as { code?: string }).code ?? 'SANS_CODE';
  }

  return 'ACCEPTE';
}

async function relationExists(exec: typeof db, name: string): Promise<boolean> {
  const result = await sql<{ present: boolean }>`
    select to_regclass(${name}) is not null as present
  `.execute(exec);

  return result.rows[0]?.present === true;
}

async function configCount(exec: typeof db): Promise<number> {
  const result = await sql<{ total: number }>`
    select count(*)::int as total
    from game_config
    where key in (
      'REFERRAL_PAYOUTS_ENABLED',
      'REFERRAL_REWARD_ECUS',
      'REFERRAL_BONUS_CHARGES',
      'REFERRAL_MIN_TICKETS',
      'REFERRAL_MONTHLY_CAP',
      'REFERRAL_CLAIM_WINDOW_MS'
    )
  `.execute(exec);

  return result.rows[0]?.total ?? 0;
}

async function insertCode(userId: string, code: string): Promise<void> {
  await db.insertInto('user_referral_codes').values({ user_id: userId, code }).execute();
}

async function insertReferral(
  referred: string,
  referrer: string,
  code = 'abcdefghjk',
): Promise<void> {
  await db
    .insertInto('referrals')
    .values({ referred_id: referred, referrer_id: referrer, code })
    .execute();
}

async function insertUser(id: string): Promise<void> {
  await db
    .insertInto('user')
    .values({
      id,
      name: `Spec Parrainage ${id}`,
      email: `${id}@hexamap.test`,
      emailVerified: true,
      pseudo: id,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .execute();
}

beforeAll(async () => {
  await runMigrations(db);
  await insertUser(referrerId);
  await insertUser(referredId);
});

afterAll(async () => {
  // Les codes, les attributions et le grand-livre tombent par cascade avec l'utilisateur.
  await db.deleteFrom('user').where('id', 'in', [referrerId, referredId]).execute();
  await db.destroy();
});

describe('Parrainage — la migration 0026 est rejouable', () => {
  it('rejoue `up` deux fois sans lever et laisse le schéma complet', async () => {
    await replay0026(db);
    await replay0026(db);

    expect(await relationExists(db, 'user_referral_codes')).toBe(true);
    expect(await relationExists(db, 'referrals')).toBe(true);
    expect(await relationExists(db, 'referrals_referrer_idx')).toBe(true);
    expect(await relationExists(db, 'referrals_referrer_rewarded_idx')).toBe(true);
    expect(await relationExists(db, 'currency_ledger_referral_uniq')).toBe(true);
    expect(await configCount(db)).toBe(CONFIG_KEYS.length);
  });

  it('défait puis refait le schéma dans une transaction, sans laisser de trace', async () => {
    const rollback = new Error('rollback volontaire : le schéma partagé reste intact');

    let afterDown: boolean[] = [];
    let afterUp: boolean[] = [];
    let configAfterDown = -1;
    let configAfterUp = -1;

    try {
      await db.transaction().execute(async (trx) => {
        const exec = trx as unknown as typeof db;

        await undo0026(exec);
        afterDown = [
          await relationExists(exec, 'user_referral_codes'),
          await relationExists(exec, 'referrals'),
          await relationExists(exec, 'currency_ledger_referral_uniq'),
        ];
        configAfterDown = await configCount(exec);

        await replay0026(exec);
        afterUp = [
          await relationExists(exec, 'user_referral_codes'),
          await relationExists(exec, 'referrals'),
          await relationExists(exec, 'currency_ledger_referral_uniq'),
        ];
        configAfterUp = await configCount(exec);

        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) {
        throw error;
      }
    }

    expect(afterDown, '`down` retire les tables et l’index.').toEqual([false, false, false]);
    expect(configAfterDown, '`down` retire les six clés.').toBe(0);
    expect(afterUp, '`up` rétablit le schéma après `down`.').toEqual([true, true, true]);
    expect(configAfterUp, '`up` rétablit les six clés.').toBe(CONFIG_KEYS.length);
  });
});

describe('Parrainage — un code unique par joueur', () => {
  it('accepte un code conforme et refuse un doublon de joueur ou de code', async () => {
    await insertCode(referrerId, 'abcdefghjk');

    const sameUser = await pgErrorCode(() => insertCode(referrerId, '23456789ab'));
    expect(sameUser, 'La clé primaire est user_id.').toBe(UNIQUE_VIOLATION);

    const sameCode = await pgErrorCode(() => insertCode(referredId, 'abcdefghjk'));
    expect(sameCode, '`code` est unique.').toBe(UNIQUE_VIOLATION);
  });

  it('refuse un code hors alphabet ou de mauvaise longueur', async () => {
    for (const invalid of ['abcdefghj', 'abcdefghjkl', 'abcdefghjl', 'abcdefghj0', 'ABCDEFGHJK']) {
      const code = await pgErrorCode(() => insertCode(referredId, invalid));
      expect(code, `${invalid} n’est pas un code valide.`).toBe(CHECK_VIOLATION);
    }
  });
});

describe('Parrainage — un filleul n’a qu’un parrain', () => {
  it('n’accepte qu’une attribution par filleul', async () => {
    await insertReferral(referredId, referrerId);

    const duplicate = await pgErrorCode(() => insertReferral(referredId, referrerId));
    expect(duplicate, 'La clé primaire est referred_id.').toBe(UNIQUE_VIOLATION);
  });

  it('interdit l’auto-parrainage', async () => {
    const self = await pgErrorCode(() => insertReferral(referrerId, referrerId));
    expect(self).toBe(CHECK_VIOLATION);
  });
});

describe('Parrainage — l’unicité de la prime', () => {
  it('n’écrit qu’une prime par filleul et ne bloque pas les autres motifs', async () => {
    const reason = `REFERRAL:${referredId}`;
    await db
      .insertInto('currency_ledger')
      .values({ user_id: referrerId, delta: 50, reason })
      .execute();

    const duplicate = await pgErrorCode(() =>
      db.insertInto('currency_ledger').values({ user_id: referrerId, delta: 50, reason }).execute(),
    );
    expect(duplicate, 'currency_ledger_referral_uniq porte l’idempotence.').toBe(UNIQUE_VIOLATION);

    // `MARKET_BUY` n'a aucune unicité : deux lignes prouvent que le prédicat REFERRAL:%
    // ne déborde pas sur les autres motifs.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await db
        .insertInto('currency_ledger')
        .values({ user_id: referrerId, delta: -10, reason: 'MARKET_BUY' })
        .execute();
    }

    const stored = await db
      .selectFrom('currency_ledger')
      .select(({ fn }) => [fn.countAll<number>().as('total')])
      .where('user_id', '=', referrerId)
      .where('reason', '=', 'MARKET_BUY')
      .executeTakeFirstOrThrow();
    expect(Number(stored.total), 'MARKET_BUY reste libre : le prédicat est REFERRAL:% seul.').toBe(
      2,
    );
  });
});

describe('Parrainage — le barème vit dans game_config', () => {
  it('sème les six clés avec les valeurs exactes', async () => {
    const rows = await db
      .selectFrom('game_config')
      .select(['key', 'value'])
      .where('key', 'in', CONFIG_KEYS)
      .execute();
    const byKey = Object.fromEntries(rows.map((row) => [row.key, row.value]));

    expect(Object.keys(byKey).sort()).toEqual([...CONFIG_KEYS].sort());

    for (const [key, expected] of Object.entries(REFERRAL_CONFIG)) {
      expect(byKey[key], `${key} vaut ${String(expected)}.`).toEqual(expected);
    }
  });

  it('ne réécrit pas une clé existante quand la migration est rejouée', async () => {
    const rollback = new Error('rollback volontaire : la config partagée reste intacte');

    let seenDuringReplay: unknown;
    try {
      await db.transaction().execute(async (trx) => {
        await trx
          .updateTable('game_config')
          .set({ value: 99 })
          .where('key', '=', 'REFERRAL_MONTHLY_CAP')
          .execute();

        await replay0026(trx as unknown as typeof db);

        const row = await trx
          .selectFrom('game_config')
          .select('value')
          .where('key', '=', 'REFERRAL_MONTHLY_CAP')
          .executeTakeFirstOrThrow();
        seenDuringReplay = row.value;

        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) {
        throw error;
      }
    }

    expect(seenDuringReplay, 'La valeur existante survit au rejeu.').toBe(99);

    const after = await db
      .selectFrom('game_config')
      .select('value')
      .where('key', '=', 'REFERRAL_MONTHLY_CAP')
      .executeTakeFirstOrThrow();
    expect(after.value, 'La valeur contractuelle est intacte hors transaction.').toBe(10);
  });
});
