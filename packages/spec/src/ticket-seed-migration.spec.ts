import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { createDb, runMigrations, sql } from '@hexamap/db';
import * as migration0045 from '../../db/migrations/0045_ticket_seed';

const db = createDb(process.env.DATABASE_URL ?? '');

/**
 * `up`/`down` sont typés sur `Kysely<unknown>` — seul le type fantôme diffère ;
 * le test appelle bien le module de migration, pas une copie de son SQL.
 */
const migrationUp = migration0045.up as unknown as (exec: typeof db) => Promise<void>;
const migrationDown = migration0045.down as unknown as (exec: typeof db) => Promise<void>;

async function ticketSeedColumns(exec: typeof db): Promise<string[]> {
  const result = await sql<{ column_name: string }>`
    select column_name
    from information_schema.columns
    where table_schema = current_schema()
      and table_name = 'tickets'
      and column_name in ('seed', 'rng_version')
    order by column_name
  `.execute(exec);
  return result.rows.map((row) => row.column_name);
}

beforeAll(async () => {
  await runMigrations(db);
});

afterAll(async () => {
  await db.destroy();
});

describe('0045 — seed et rng_version des tickets', () => {
  it('up est rejouable et down/up s’annulent dans une transaction annulée', async () => {
    try {
      await db.transaction().execute(async (trx) => {
        const exec = trx as unknown as typeof db;
        await migrationUp(exec);
        expect(await ticketSeedColumns(exec)).toEqual(['rng_version', 'seed']);

        await migrationDown(exec);
        expect(await ticketSeedColumns(exec)).toEqual([]);

        await migrationUp(exec);
        expect(await ticketSeedColumns(exec)).toEqual(['rng_version', 'seed']);

        throw new Error('__rollback__');
      });
    } catch (e) {
      if (!(e instanceof Error) || e.message !== '__rollback__') throw e;
    }
  });
});
