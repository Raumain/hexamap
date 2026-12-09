import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { createDb, runMigrations, sql } from '@hexamap/db';
import * as migration0027 from '../../db/migrations/0027_secrets';

/**
 * La base de test est prioritaire : `ci:check` passe `TEST_DATABASE_URL` dans `DATABASE_URL` du
 * processus de spécification. La base de développement n'est jamais touchée.
 */
const db = createDb(process.env.TEST_DATABASE_URL?.trim() || (process.env.DATABASE_URL ?? ''));

/**
 * `up` et `down` sont typés sur `Kysely<unknown>` — une migration ne connaît pas le schéma courant.
 * Le seul écart avec `db` est un paramètre de type fantôme : aucun cast de valeur.
 */
const replay0027 = migration0027.up as unknown as (exec: typeof db) => Promise<void>;
const undo0027 = migration0027.down as unknown as (exec: typeof db) => Promise<void>;

const prefix = crypto.randomUUID().slice(0, 8);
const userId = `${prefix}-joueur`;

const UNIQUE_VIOLATION = '23505';

async function relationExists(exec: typeof db, name: string): Promise<boolean> {
  const result = await sql<{ present: boolean }>`
    select to_regclass(${name}) is not null as present
  `.execute(exec);

  return result.rows[0]?.present === true;
}

async function columnExists(exec: typeof db, table: string, column: string): Promise<boolean> {
  const result = await sql<{ present: boolean }>`
    select exists (
      select 1
      from information_schema.columns
      where table_schema = current_schema()
        and table_name = ${table}
        and column_name = ${column}
    ) as present
  `.execute(exec);

  return result.rows[0]?.present === true;
}

async function insertUser(id: string): Promise<void> {
  await db
    .insertInto('user')
    .values({
      id,
      name: `Spec Secrets ${id}`,
      email: `${id}@hexamap.test`,
      emailVerified: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .execute();
}

beforeAll(async () => {
  await runMigrations(db);
  await insertUser(userId);
});

afterAll(async () => {
  // Le secret tombe par cascade avec l'utilisateur.
  await db.deleteFrom('user').where('id', '=', userId).execute();
  await db.destroy();
});

describe('Secrets — la migration 0027 est rejouable', () => {
  it('rejoue `up` deux fois sans lever et laisse le schéma complet', async () => {
    await replay0027(db);
    await replay0027(db);

    expect(await relationExists(db, 'user_secrets')).toBe(true);
    expect(await relationExists(db, 'user_secrets_user_idx')).toBe(true);
    expect(await columnExists(db, 'user_profiles', 'title')).toBe(true);
    expect(await columnExists(db, 'user', 'last_seen_at')).toBe(true);
  });

  it('défait puis refait le schéma dans une transaction, sans laisser de trace', async () => {
    const rollback = new Error('rollback volontaire : le schéma partagé reste intact');

    let afterDown: boolean[] = [];
    let afterUp: boolean[] = [];

    try {
      await db.transaction().execute(async (trx) => {
        const exec = trx as unknown as typeof db;

        await undo0027(exec);
        afterDown = [
          await relationExists(exec, 'user_secrets'),
          await columnExists(exec, 'user_profiles', 'title'),
          await columnExists(exec, 'user', 'last_seen_at'),
        ];

        await replay0027(exec);
        afterUp = [
          await relationExists(exec, 'user_secrets'),
          await columnExists(exec, 'user_profiles', 'title'),
          await columnExists(exec, 'user', 'last_seen_at'),
        ];

        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) {
        throw error;
      }
    }

    expect(afterDown, '`down` retire la table et les deux colonnes.').toEqual([
      false,
      false,
      false,
    ]);
    expect(afterUp, '`up` rétablit le schéma après `down`.').toEqual([true, true, true]);
  });
});

describe('Secrets — l’idempotence vient de la clé', () => {
  it('n’insère une révélation qu’une fois par joueur et par clé', async () => {
    const first = await db
      .insertInto('user_secrets')
      .values({ user_id: userId, secret_key: 'CARRE_OR' })
      .onConflict((conflict) => conflict.doNothing())
      .returning('secret_key')
      .executeTakeFirst();

    const replay = await db
      .insertInto('user_secrets')
      .values({ user_id: userId, secret_key: 'CARRE_OR' })
      .onConflict((conflict) => conflict.doNothing())
      .returning('secret_key')
      .executeTakeFirst();

    expect(first?.secret_key, 'La première révélation rend une ligne.').toBe('CARRE_OR');
    expect(replay, 'Le rejeu ne rend aucune ligne, donc ne paie pas.').toBeUndefined();
  });

  it('refuse un insert nu qui violerait la clé primaire composite', async () => {
    let code = 'ACCEPTE';

    try {
      await db
        .insertInto('user_secrets')
        .values({ user_id: userId, secret_key: 'CARRE_OR' })
        .execute();
    } catch (error) {
      code = (error as { code?: string }).code ?? 'SANS_CODE';
    }

    expect(code, 'La clé primaire est (user_id, secret_key).').toBe(UNIQUE_VIOLATION);
  });

  it('efface les secrets du joueur avec son compte', async () => {
    const victim = `${prefix}-efface`;
    await insertUser(victim);
    await db.insertInto('user_secrets').values({ user_id: victim, secret_key: 'MECENE' }).execute();

    await db.deleteFrom('user').where('id', '=', victim).execute();

    const remaining = await db
      .selectFrom('user_secrets')
      .select('secret_key')
      .where('user_id', '=', victim)
      .execute();

    expect(remaining, 'La cascade emporte user_secrets.').toEqual([]);
  });
});
