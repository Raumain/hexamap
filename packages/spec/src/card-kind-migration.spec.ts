import { describe, expect, it } from 'bun:test';
import { createDb, sql } from '@hexamap/db';
import * as migration0029 from '../../db/migrations/0029_user_card_kind';

const db = createDb(process.env.DATABASE_URL ?? '');

/**
 * `up` est typé sur `Kysely<unknown>` — le seul écart avec `db` est un paramètre
 * de type fantôme : aucun cast de valeur, et le test appelle bien le module de
 * migration, pas une copie de son SQL.
 */
const migrationUp = migration0029.up as unknown as (exec: typeof db) => Promise<void>;

/** Le rattrapage est destructif pour l'état courant : tout se rejoue puis s'annule. */
class RollbackSignal extends Error {}

interface SeedCard {
  category: 'REGION' | 'COMMUNE';
  refCode: string;
  rarity: 'COMMUNE' | 'INHABITUELLE' | 'RARE' | 'EPIQUE';
  source: 'TICKET' | 'MARKET' | 'REWARD' | 'CRAFT';
}

/**
 * §4.2 — l'origine du score est posée une fois, et le rattrapage ne ment jamais :
 * `CRAFT` est exact, `RENOVATED` exige une preuve de provenance, le marché et la
 * référence absente restent `UNKNOWN`.
 */
describe('0029 — le rattrapage de user_cards.kind', () => {
  it('prouve RENOVATED, reconnaît CRAFT et laisse UNKNOWN à ce qui est indémontrable', async () => {
    const prefix = crypto.randomUUID().slice(0, 8);
    const userId = `${prefix}-user`;
    const regionCode = `${prefix}-R1`;
    const departementCode = `${prefix}-D1`;
    // La même rareté de référence (RARE) sert de base à tous les cas COMMUNE.
    const communeCode = `${prefix}-C1`;
    const missingCode = `${prefix}-C2`;

    const cases: Record<string, SeedCard> = {
      craftedRegion: { category: 'REGION', refCode: regionCode, rarity: 'RARE', source: 'CRAFT' },
      ticketRegion: { category: 'REGION', refCode: regionCode, rarity: 'RARE', source: 'TICKET' },
      renovatedTicket: {
        category: 'COMMUNE',
        refCode: communeCode,
        rarity: 'EPIQUE',
        source: 'TICKET',
      },
      renovatedReward: {
        category: 'COMMUNE',
        refCode: communeCode,
        rarity: 'EPIQUE',
        source: 'REWARD',
      },
      marketAmbiguous: {
        category: 'COMMUNE',
        refCode: communeCode,
        rarity: 'EPIQUE',
        source: 'MARKET',
      },
      baseCommune: { category: 'COMMUNE', refCode: communeCode, rarity: 'RARE', source: 'TICKET' },
      craftedCommune: {
        category: 'COMMUNE',
        refCode: communeCode,
        rarity: 'EPIQUE',
        source: 'CRAFT',
      },
      missingReference: {
        category: 'COMMUNE',
        refCode: missingCode,
        rarity: 'RARE',
        source: 'TICKET',
      },
    };

    try {
      await db.transaction().execute(async (trx) => {
        await trx
          .insertInto('user')
          .values({
            id: userId,
            name: 'Spec 0029',
            email: `${prefix}@hexamap.test`,
            emailVerified: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
          .execute();
        await trx
          .insertInto('ref_regions')
          .values({ code: regionCode, nom: `Région ${prefix}` })
          .execute();
        await trx
          .insertInto('ref_departements')
          .values({
            code: departementCode,
            nom: `Département ${prefix}`,
            code_region: regionCode,
            population: 1_000,
          })
          .execute();
        await trx
          .insertInto('ref_communes')
          .values({
            code_insee: communeCode,
            nom: `Commune ${prefix}`,
            code_departement: departementCode,
            code_region: regionCode,
            population: 1_000,
            rarete: 'RARE',
            score_base: 100,
          })
          .execute();

        const ids: Record<string, string> = {};
        for (const [name, card] of Object.entries(cases)) {
          const inserted = await trx
            .insertInto('user_cards')
            .values({
              user_id: userId,
              category: card.category,
              ref_code: card.refCode,
              rarity: card.rarity,
              score: 100,
              source: card.source,
            })
            .returning('id')
            .executeTakeFirstOrThrow();
          ids[name] = inserted.id;
        }

        // On revient à l'état d'avant `0029`, puis on rejoue la migration.
        await sql`alter table user_cards drop column if exists kind`.execute(trx);
        await migrationUp(trx as unknown as typeof db);

        const rows = await sql<{ id: string; kind: string }>`
          select id, kind from user_cards where id = any(${Object.values(ids)}::uuid[])
        `.execute(trx);
        const kindById = new Map(rows.rows.map((row) => [row.id, row.kind]));
        const kindOf = (name: string) => kindById.get(ids[name] ?? '');

        expect(kindOf('craftedRegion')).toBe('CRAFT');
        expect(kindOf('craftedCommune')).toBe('CRAFT');
        expect(kindOf('ticketRegion')).toBe('BASE');
        expect(kindOf('renovatedTicket')).toBe('RENOVATED');
        expect(kindOf('renovatedReward')).toBe('RENOVATED');
        expect(kindOf('marketAmbiguous')).toBe('UNKNOWN');
        expect(kindOf('baseCommune')).toBe('BASE');
        expect(kindOf('missingReference')).toBe('UNKNOWN');

        throw new RollbackSignal();
      });
    } catch (error) {
      if (!(error instanceof RollbackSignal)) throw error;
    }
  });

  it('refuse une valeur de kind hors des quatre', async () => {
    const prefix = crypto.randomUUID().slice(0, 8);
    const userId = `${prefix}-user`;
    try {
      await db.transaction().execute(async (trx) => {
        await trx
          .insertInto('user')
          .values({
            id: userId,
            name: 'Spec 0029',
            email: `${prefix}@hexamap.test`,
            emailVerified: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
          .execute();

        let code = 'ACCEPTE';
        try {
          await sql`
            insert into user_cards (user_id, category, ref_code, rarity, score, kind)
            values (${userId}, 'REGION', ${`${prefix}-R1`}, 'RARE', 100, 'INVENTE')
          `.execute(trx);
        } catch (error) {
          code = (error as { code?: string }).code ?? 'SANS_CODE';
        }
        expect(code).toBe('23514');

        throw new RollbackSignal();
      });
    } catch (error) {
      if (!(error instanceof RollbackSignal)) throw error;
    }
  });
});
