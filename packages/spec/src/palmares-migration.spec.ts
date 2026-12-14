import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { createDb, runMigrations, sql } from '@hexamap/db';
import * as migration0025 from '../../db/migrations/0025_palmares_competitif';
import * as migration0031 from '../../db/migrations/0031_palmares_theme';

const db = createDb(process.env.DATABASE_URL ?? '');

/**
 * `up` est typé sur `Kysely<unknown>` — une migration ne connaît pas le schéma courant, c'est ce
 * qui l'empêche d'en dépendre. Le seul écart avec `db` est un paramètre de type fantôme : aucun
 * cast de valeur, et le rejeu appelle bien le module de migration, pas une copie de son SQL.
 */
const replay0025 = migration0025.up as unknown as (exec: typeof db) => Promise<void>;
const replay0031 = migration0031.up as unknown as (exec: typeof db) => Promise<void>;

const prefix = crypto.randomUUID().slice(0, 8);
const userId = `${prefix}-user`;
const periodYear = 2099;

/** Codes d'erreur PostgreSQL attendus, nommés pour que l'assertion se lise sans commentaire. */
const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';

/** Le barème du §4.1, valeurs exactes. Toute clé manquante ou fausse fait échouer la spec. */
const PALMARES_CONFIG: Readonly<Record<string, unknown>> = {
  PALMARES_PAYOUTS_ENABLED: true,
  PALMARES_WEEKLY_ECUS_1: 60,
  PALMARES_WEEKLY_ECUS_2: 30,
  PALMARES_WEEKLY_ECUS_3: 10,
  PALMARES_WEEKLY_CHARGES_1: 3,
  PALMARES_WEEKLY_CHARGES_2: 1,
  PALMARES_DAILY_ECUS: 10,
  PALMARES_MIN_ENTRIES: 3,
  PALMARES_COMPOSITION_LOCK_WEEKS: 2,
};

/**
 * Rend le code d'erreur PostgreSQL d'une écriture refusée, ou `'ACCEPTE'` quand elle passe.
 * Aucun `expect` n'est enterré ici : les cas comparent des codes, ils ne devinent pas.
 */
async function pgErrorCode(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    return (error as { code?: string }).code ?? 'SANS_CODE';
  }

  return 'ACCEPTE';
}

async function insertComposition(signature: string, crowned: string | null = null): Promise<void> {
  await db
    .insertInto('tableau_compositions')
    .values({
      user_id: userId,
      signature,
      composition: { slots: [] },
      last_crowned_period: crowned,
    })
    .execute();
}

/** `kind` et `key` restent des chaînes : c'est la base qui doit refuser, pas le typage Kysely. */
async function insertSettlement(kind: string, label: string): Promise<void> {
  await sql`
    insert into palmares_settlements (period_kind, period_label, winners)
    values (${kind}, ${label}, '[]'::jsonb)
  `.execute(db);
}

async function insertBadge(kind: string, label: string, key: string): Promise<void> {
  await sql`
    insert into user_badges (user_id, period_kind, period_label, badge_key)
    values (${userId}, ${kind}, ${label}, ${key})
  `.execute(db);
}

async function insertTheme(label: string, constraints: unknown = []): Promise<void> {
  await sql`
    insert into palmares_themes (period_label, constraints)
    values (${label}, ${JSON.stringify(constraints)}::jsonb)
  `.execute(db);
}

beforeAll(async () => {
  await runMigrations(db);
  await db
    .insertInto('user')
    .values({
      id: userId,
      name: 'Spec Migration Palmarès',
      email: `${prefix}@hexamap.test`,
      emailVerified: true,
      pseudo: `${prefix}-palmares`,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .execute();
});

afterAll(async () => {
  // Les lignes rattachées à l'utilisateur tombent par cascade ; `palmares_settlements` n'a pas de
  // `user_id`, donc ses lignes de spec se suppriment explicitement.
  await sql`delete from palmares_settlements where period_label like ${`${periodYear}-%`}`.execute(
    db,
  );
  await sql`delete from palmares_themes where period_label like ${`${periodYear}-%`}`.execute(db);
  await db.deleteFrom('user').where('id', '=', userId).execute();
  await db.destroy();
});

describe('Palmarès compétitif — la migration 0025 est rejouable', () => {
  it('rejoue `up` deux fois sans lever et laisse le schéma complet', async () => {
    await replay0025(db);
    await replay0025(db);

    const relations = await sql<{
      compositions: string | null;
      settlements: string | null;
      badges: string | null;
    }>`
      select to_regclass('tableau_compositions') as compositions,
             to_regclass('palmares_settlements') as settlements,
             to_regclass('user_badges') as badges
    `.execute(db);

    expect(relations.rows[0]?.compositions, 'tableau_compositions existe après rejeu.').toBe(
      'tableau_compositions',
    );
    expect(relations.rows[0]?.settlements, 'palmares_settlements existe après rejeu.').toBe(
      'palmares_settlements',
    );
    expect(relations.rows[0]?.badges, 'user_badges existe après rejeu.').toBe('user_badges');
  });

  it('garde `bonus_charges` non nulle, à défaut 0, après rejeu', async () => {
    const column = await sql<{
      data_type: string;
      column_default: string | null;
      is_nullable: string;
    }>`
      select data_type, column_default, is_nullable
      from information_schema.columns
      where table_schema = current_schema()
        and table_name = 'user_scratch_charges'
        and column_name = 'bonus_charges'
    `.execute(db);

    expect(column.rows[0]?.data_type).toBe('smallint');
    expect(column.rows[0]?.is_nullable).toBe('NO');
    expect(column.rows[0]?.column_default).toBe('0');
  });
});

describe('Palmarès compétitif — les compositions et les périodes sont contraintes', () => {
  it('n’accepte qu’une composition par joueur et par signature', async () => {
    await insertComposition(`${prefix}-signature-unique`);

    const duplicate = await pgErrorCode(() => insertComposition(`${prefix}-signature-unique`));

    expect(duplicate, 'La clé primaire est (user_id, signature).').toBe(UNIQUE_VIOLATION);
  });

  it('refuse une semaine couronnée inexistante', async () => {
    for (const label of [`${periodYear}-W00`, `${periodYear}-W54`]) {
      const code = await pgErrorCode(() => insertComposition(`${prefix}-crowned-${label}`, label));
      expect(code, `${label} n’est pas un libellé de semaine ISO.`).toBe(CHECK_VIOLATION);
    }

    const accepted = await pgErrorCode(() =>
      insertComposition(`${prefix}-crowned-ok`, `${periodYear}-W01`),
    );
    expect(accepted, 'Une semaine valide reste acceptée.').toBe('ACCEPTE');
  });

  it('n’accepte qu’un règlement par période', async () => {
    await insertSettlement('WEEK', `${periodYear}-W07`);

    const duplicate = await pgErrorCode(() => insertSettlement('WEEK', `${periodYear}-W07`));

    expect(duplicate, 'La clé primaire est (period_kind, period_label).').toBe(UNIQUE_VIOLATION);
  });

  it('refuse un type de période ou un libellé hors format', async () => {
    const unknownKind = await pgErrorCode(() => insertSettlement('MONTH', `${periodYear}-W08`));
    expect(unknownKind).toBe(CHECK_VIOLATION);

    const wrongWeekLabel = await pgErrorCode(() => insertSettlement('WEEK', `${periodYear}-01-01`));
    expect(wrongWeekLabel, 'Un règlement WEEK porte un libellé de semaine.').toBe(CHECK_VIOLATION);

    const wrongDayLabel = await pgErrorCode(() => insertSettlement('DAY', `${periodYear}-W09`));
    expect(wrongDayLabel, 'Un règlement DAY porte une date.').toBe(CHECK_VIOLATION);
  });

  it('n’accepte qu’un badge par joueur et par période, et seulement trois métaux', async () => {
    await insertBadge('WEEK', `${periodYear}-W10`, 'OR');

    const duplicate = await pgErrorCode(() => insertBadge('WEEK', `${periodYear}-W10`, 'ARGENT'));
    expect(duplicate, 'La clé primaire est (user_id, period_kind, period_label).').toBe(
      UNIQUE_VIOLATION,
    );

    const platinum = await pgErrorCode(() => insertBadge('WEEK', `${periodYear}-W11`, 'PLATINE'));
    expect(platinum, 'Trois métaux seulement : OR, ARGENT, BRONZE.').toBe(CHECK_VIOLATION);
  });

  it('refuse une charge bonus négative', async () => {
    await db.insertInto('user_scratch_charges').values({ user_id: userId, charges: 0 }).execute();

    const stored = await db
      .selectFrom('user_scratch_charges')
      .select('bonus_charges')
      .where('user_id', '=', userId)
      .executeTakeFirstOrThrow();
    expect(stored.bonus_charges, 'Le second seau démarre vide.').toBe(0);

    const negative = await pgErrorCode(() =>
      db
        .updateTable('user_scratch_charges')
        .set({ bonus_charges: -1 })
        .where('user_id', '=', userId)
        .execute(),
    );
    expect(negative).toBe(CHECK_VIOLATION);
  });
});

describe('Palmarès compétitif — les index portent les invariants', () => {
  it('réindexe La Sonnette sur un carnet réellement vide', async () => {
    const index = await sql<{ indexdef: string }>`
      select indexdef from pg_indexes
      where schemaname = current_schema()
        and indexname = 'user_scratch_charges_empty_idx'
    `.execute(db);

    const definition = index.rows[0]?.indexdef ?? '';
    expect(definition, 'L’index existe.').not.toBe('');
    expect(definition, 'L’index est partiel.').toContain('WHERE');
    expect(definition, 'Un carnet à 0 charge reste indexé.').toContain('charges = 0');
    expect(definition, 'Un carnet avec charge bonus ne sonne pas.').toContain('bonus_charges = 0');
  });

  it('indexe les révélations par date, avec la carte et le ticket inclus', async () => {
    const index = await sql<{ indexdef: string }>`
      select indexdef from pg_indexes
      where schemaname = current_schema()
        and indexname = 'ticket_reveals_revealed_at_idx'
    `.execute(db);

    const definition = index.rows[0]?.indexdef ?? '';
    expect(definition).toContain('revealed_at');
    expect(definition).toContain('INCLUDE (card_user_id, ticket_id)');
  });

  it('n’écrit qu’une prime de Palmarès par joueur et par période', async () => {
    const reason = `PALMARES_WEEK:${periodYear}-W12`;
    await db.insertInto('currency_ledger').values({ user_id: userId, delta: 60, reason }).execute();

    const duplicate = await pgErrorCode(() =>
      db.insertInto('currency_ledger').values({ user_id: userId, delta: 60, reason }).execute(),
    );

    expect(duplicate, 'currency_ledger_palmares_uniq porte l’idempotence.').toBe(UNIQUE_VIOLATION);
  });

  it('ne bloque pas un remboursement écrit deux fois', async () => {
    const reason = `PURCHASE_REFUND:${prefix}-session`;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await db
        .insertInto('currency_ledger')
        .values({ user_id: userId, delta: -10, reason })
        .execute();
    }

    const stored = await db
      .selectFrom('currency_ledger')
      .select(({ fn }) => [fn.countAll<number>().as('total')])
      .where('user_id', '=', userId)
      .where('reason', '=', reason)
      .executeTakeFirstOrThrow();

    expect(Number(stored.total), 'PURCHASE_REFUND:% est hors du prédicat PALMARES_%.').toBe(2);
  });
});

describe('Palmarès compétitif — le barème vit dans game_config', () => {
  it('sème les neuf clés avec les valeurs exactes', async () => {
    const rows = await db
      .selectFrom('game_config')
      .select(['key', 'value'])
      .where('key', 'in', Object.keys(PALMARES_CONFIG))
      .execute();
    const byKey = Object.fromEntries(rows.map((row) => [row.key, row.value]));

    expect(Object.keys(byKey).sort()).toEqual(Object.keys(PALMARES_CONFIG).sort());

    for (const [key, expected] of Object.entries(PALMARES_CONFIG)) {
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
          .where('key', '=', 'PALMARES_MIN_ENTRIES')
          .execute();

        // La transaction est un exécuteur valide ; le cast ne porte que sur le paramètre de type
        // fantôme de `up`, comme le rejeu hors transaction.
        await replay0025(trx as unknown as typeof db);

        const row = await trx
          .selectFrom('game_config')
          .select('value')
          .where('key', '=', 'PALMARES_MIN_ENTRIES')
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
      .where('key', '=', 'PALMARES_MIN_ENTRIES')
      .executeTakeFirstOrThrow();
    expect(after.value, 'La valeur contractuelle est intacte hors transaction.').toBe(3);
  });
});

describe('Thème de la semaine — la migration 0031 est rejouable', () => {
  it('rejoue `up` deux fois sans lever et laisse la table et les contraintes', async () => {
    await replay0031(db);
    await replay0031(db);

    const relation = await sql<{ themes: string | null }>`
      select to_regclass('palmares_themes') as themes
    `.execute(db);
    expect(relation.rows[0]?.themes, 'palmares_themes existe après rejeu.').toBe('palmares_themes');
  });

  it('n’accepte qu’un thème par semaine ISO et refuse un libellé hors format', async () => {
    await insertTheme(`${periodYear}-W14`, [
      { slot: 'REGION', letters: ['A'] },
      { slot: 'COMMUNE', letters: ['B', 'C'] },
    ]);

    const duplicate = await pgErrorCode(() => insertTheme(`${periodYear}-W14`));
    expect(duplicate, 'La clé primaire est period_label.').toBe(UNIQUE_VIOLATION);

    for (const label of [`${periodYear}-W00`, `${periodYear}-W54`, `${periodYear}-01-01`]) {
      const code = await pgErrorCode(() => insertTheme(label));
      expect(code, `${label} n’est pas un libellé de semaine ISO.`).toBe(CHECK_VIOLATION);
    }
  });

  it('accepte THEME sur les règlements et les badges, avec un libellé de semaine ISO', async () => {
    const settlementTheme = await pgErrorCode(() => insertSettlement('THEME', `${periodYear}-W15`));
    expect(settlementTheme, 'Un règlement THEME prend un libellé de semaine.').toBe('ACCEPTE');

    const wrongLabel = await pgErrorCode(() => insertSettlement('THEME', `${periodYear}-12-04`));
    expect(wrongLabel, 'Un règlement THEME ne prend pas une date.').toBe(CHECK_VIOLATION);

    const badgeTheme = await pgErrorCode(() => insertBadge('THEME', `${periodYear}-W16`, 'OR'));
    expect(badgeTheme, 'Un badge THEME est accepté.').toBe('ACCEPTE');
  });

  it('sème les deux clés du barème thématique avec les valeurs exactes', async () => {
    const rows = await db
      .selectFrom('game_config')
      .select(['key', 'value'])
      .where('key', 'in', ['PALMARES_THEME_ECUS_BONUS', 'PALMARES_THEME_CHARGES_BONUS'])
      .execute();
    const byKey = Object.fromEntries(rows.map((row) => [row.key, row.value]));

    expect(byKey).toEqual({
      PALMARES_THEME_ECUS_BONUS: 15,
      PALMARES_THEME_CHARGES_BONUS: 1,
    });
  });
});
