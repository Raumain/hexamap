import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { createDb, runMigrations, sql } from '@hexamap/db';
import { chroniquesUsage, parseChroniqueArgs } from '@hexamap/import/src/args';
import { buildArticlesBatchQuery, SPARQL_CODES_CHUNK } from '@hexamap/import/src/chroniques';
import {
  cleanChroniqueExtract,
  extractChroniqueFaits,
  parseChroniqueFaits,
  truncateChroniqueResume,
} from '@hexamap/shared';
import * as migration0028 from '../../db/migrations/0028_chroniques';

/**
 * La base de test est prioritaire : `ci:check` passe `TEST_DATABASE_URL` dans `DATABASE_URL` du
 * processus de spécification. La base de développement n'est jamais touchée.
 */
const db = createDb(process.env.TEST_DATABASE_URL?.trim() || (process.env.DATABASE_URL ?? ''));

/** `up`/`down` sont typés sur `Kysely<unknown>` : seul un paramètre de type fantôme diffère. */
const replay0028 = migration0028.up as unknown as (exec: typeof db) => Promise<void>;
const undo0028 = migration0028.down as unknown as (exec: typeof db) => Promise<void>;

const prefix = crypto.randomUUID().slice(0, 8);

const CHECK_VIOLATION = '23514';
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

async function primaryKeyColumns(exec: typeof db): Promise<string[]> {
  const result = await sql<{ column_name: string }>`
    select a.attname as column_name
    from pg_index i
    join pg_attribute a
      on a.attrelid = i.indrelid
     and a.attnum = any (i.indkey)
    where i.indrelid = 'ref_chroniques'::regclass
      and i.indisprimary
    order by a.attnum
  `.execute(exec);

  return result.rows.map((row) => row.column_name);
}

async function errorCodeOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
    return 'ACCEPTE';
  } catch (error) {
    return (error as { code?: string }).code ?? 'SANS_CODE';
  }
}

const COLUMNS = [
  'ref_type',
  'ref_code',
  'resume',
  'faits',
  'source_titre',
  'source_url',
  'licence',
  'wikidata_id',
  'fetched_at',
] as const;

beforeAll(async () => {
  await runMigrations(db);
});

afterAll(async () => {
  await db.deleteFrom('ref_chroniques').where('ref_code', 'like', `${prefix}-%`).execute();
  await db.destroy();
});

describe('Chroniques — la migration 0028 est rejouable', () => {
  it('rejoue `up` deux fois sans lever et laisse le schéma complet', async () => {
    await replay0028(db);
    await replay0028(db);

    expect(await relationExists(db, 'ref_chroniques')).toBe(true);

    for (const column of COLUMNS) {
      expect(await columnExists(db, 'ref_chroniques', column), column).toBe(true);
    }

    expect(await primaryKeyColumns(db), 'La clé est (ref_type, ref_code).').toEqual([
      'ref_type',
      'ref_code',
    ]);
  });

  it('défait puis refait le schéma dans une transaction, sans laisser de trace', async () => {
    const rollback = new Error('rollback volontaire : le schéma partagé reste intact');

    let afterDown = false;
    let afterUp = false;

    try {
      await db.transaction().execute(async (trx) => {
        const exec = trx as unknown as typeof db;

        await undo0028(exec);
        afterDown = await relationExists(exec, 'ref_chroniques');

        await replay0028(exec);
        afterUp = await relationExists(exec, 'ref_chroniques');

        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }

    expect(afterDown, '`down` retire la table.').toBe(false);
    expect(afterUp, '`up` rétablit la table après `down`.').toBe(true);
    expect(await relationExists(db, 'ref_chroniques')).toBe(true);
  });
});

describe('Chroniques — les contraintes du contrat §4.16', () => {
  it('accepte une région, un département et une commune', async () => {
    for (const refType of ['REGION', 'DEPARTEMENT', 'COMMUNE'] as const) {
      await sql`
        insert into ref_chroniques (ref_type, ref_code, resume, source_url, faits)
        values (
          ${refType},
          ${`${prefix}-${refType}`},
          'Un résumé de lieu suffisamment long pour être publié sans hésitation.',
          'https://fr.wikipedia.org/wiki/Lieu',
          '[]'::jsonb
        )
      `.execute(db);
    }

    const rows = await db
      .selectFrom('ref_chroniques')
      .select(['ref_type', 'ref_code'])
      .where('ref_code', 'like', `${prefix}-%`)
      .orderBy('ref_code')
      .execute();

    expect(rows.map((row) => row.ref_type)).toEqual(['COMMUNE', 'DEPARTEMENT', 'REGION']);
  });

  it('rejette un `ref_type` hors des trois niveaux connus', async () => {
    const code = await errorCodeOf(() =>
      sql`
        insert into ref_chroniques (ref_type, ref_code, resume, source_url)
        values ('RUE', ${`${prefix}-RUE`}, 'Une rue n’a pas de chronique.', 'https://fr.wikipedia.org/wiki/Rue')
      `.execute(db),
    );

    expect(code, 'La contrainte CHECK refuse RUE.').toBe(CHECK_VIOLATION);
  });

  it('rejette une seconde ligne pour le même (ref_type, ref_code)', async () => {
    const code = await errorCodeOf(() =>
      db
        .insertInto('ref_chroniques')
        .values({
          ref_type: 'REGION',
          ref_code: `${prefix}-REGION`,
          resume: 'Doublon refusé par la clé primaire composite du contrat.',
          source_url: 'https://fr.wikipedia.org/wiki/Lieu',
        })
        .execute(),
    );

    expect(code, 'La clé primaire est (ref_type, ref_code).').toBe(UNIQUE_VIOLATION);
  });

  it('fige la licence par défaut et lit `faits` comme un tableau', async () => {
    await sql`
      insert into ref_chroniques (ref_type, ref_code, resume, source_url, faits)
      values (
        'COMMUNE',
        ${`${prefix}-DEFAUT`},
        'Un résumé de commune qui porte les repères chiffrés attendus par le Cartel.',
        'https://fr.wikipedia.org/wiki/Commune',
        ${JSON.stringify([
          { label: 'Superficie', valeur: '118,0 km²' },
          { label: 'Gentilé', valeur: 'Lyonnais' },
        ])}::jsonb
      )
    `.execute(db);

    const row = await db
      .selectFrom('ref_chroniques')
      .select(['licence', 'faits'])
      .where('ref_code', '=', `${prefix}-DEFAUT`)
      .executeTakeFirstOrThrow();

    expect(row.licence).toBe('CC BY-SA 4.0');
    expect(parseChroniqueFaits(row.faits)).toEqual([
      { label: 'Superficie', valeur: '118,0 km²' },
      { label: 'Gentilé', valeur: 'Lyonnais' },
    ]);
  });
});

describe('Chroniques — le texte est nettoyé et coupé proprement', () => {
  it('retire les appels de note et normalise les espaces', () => {
    expect(cleanChroniqueExtract('  Lyon [1] est\n une   ville [12].  ')).toBe(
      'Lyon est une ville.',
    );
  });

  it('coupe à la dernière phrase complète sous 600 caractères', () => {
    const raw = Array.from({ length: 80 }, (_, index) => `Phrase ${index + 1} du lieu.`).join(' ');
    const resume = truncateChroniqueResume(raw);

    expect(resume).not.toBeNull();
    expect(resume?.length ?? 0).toBeLessThanOrEqual(600);
    expect(resume?.length ?? 0).toBeGreaterThanOrEqual(80);
    expect(resume?.endsWith('.')).toBe(true);
  });

  it('ignore un extrait trop court ou sans phrase complète', () => {
    expect(truncateChroniqueResume('Trop court.')).toBeNull();
    expect(truncateChroniqueResume('a'.repeat(200))).toBeNull();
    expect(truncateChroniqueResume('   ')).toBeNull();
  });
});

function quantityClaim(amount: string, rank = 'normal'): unknown {
  return {
    mainsnak: {
      datavalue: { value: { amount, unit: 'http://www.wikidata.org/entity/Q712226' } },
    },
    rank,
  };
}

function textClaim(text: string, language = 'fr'): unknown {
  return {
    mainsnak: { datavalue: { value: { text, language } } },
    rank: 'normal',
  };
}

describe('Chroniques — les repères Wikidata sont ordonnés et bornés', () => {
  it('rend superficie, altitude puis gentilé, avec les unités françaises', () => {
    const faits = extractChroniqueFaits({
      P2046: [quantityClaim('118.0')],
      P2044: [quantityClaim('170')],
      P1549: [textClaim('Lyonnais')],
    });

    expect(faits).toEqual([
      { label: 'Superficie', valeur: '118,0 km²' },
      { label: 'Altitude', valeur: '170 m' },
      { label: 'Gentilé', valeur: 'Lyonnais' },
    ]);
  });

  it('supprime les entrées nulles et ignore le rang déprécié', () => {
    const faits = extractChroniqueFaits({
      P2046: [quantityClaim('0', 'deprecated')],
      P2044: [quantityClaim('170')],
      P1549: [textClaim('  ')],
    });

    expect(faits).toEqual([{ label: 'Altitude', valeur: '170 m' }]);
  });

  it('n’expose aucun libellé anglais', () => {
    const faits = extractChroniqueFaits({
      P2046: [quantityClaim('118.0')],
      P2044: [quantityClaim('170')],
      P1549: [textClaim('Lyonnais')],
    });

    expect(faits.map((fait) => fait.label)).toEqual(['Superficie', 'Altitude', 'Gentilé']);
  });

  it('écarte les entrées malformées de la colonne jsonb et borne à trois', () => {
    const parsed = parseChroniqueFaits([
      { label: 'Superficie', valeur: '118,0 km²' },
      { label: '', valeur: 'sans label' },
      null,
      'texte',
      { label: 'Altitude', valeur: '170 m' },
      { label: 'Gentilé', valeur: 'Lyonnais' },
      { label: 'Superflu', valeur: 'quatrième' },
    ]);

    expect(parsed).toEqual([
      { label: 'Superficie', valeur: '118,0 km²' },
      { label: 'Altitude', valeur: '170 m' },
      { label: 'Gentilé', valeur: 'Lyonnais' },
    ]);
    expect(parseChroniqueFaits({})).toEqual([]);
  });
});

describe('Chroniques — les arguments de la sous-commande', () => {
  it('accepte --merge : la sous-commande écrit de toute façon en upsert', () => {
    expect(parseChroniqueArgs(['--merge'])).toEqual({ merge: true });
    expect(chroniquesUsage()).toContain('--merge');
  });

  it('cumule --merge avec --only et --limit', () => {
    expect(parseChroniqueArgs(['--merge', '--only=communes', '--limit=2'])).toEqual({
      merge: true,
      only: 'communes',
      limit: 2,
    });
  });

  it('rejette un argument inconnu', () => {
    expect(() => parseChroniqueArgs(['--merge', '--dry-run'])).toThrow(
      'Argument inconnu : --dry-run',
    );
  });
});

describe('Chroniques — la requête SPARQL est un lot de `values`, jamais une pagination', () => {
  it('envoie les codes connus dans un `values`, sans tri ni borne globale', () => {
    const query = buildArticlesBatchQuery('communes', ['01001', '01002', '2A004']);

    expect(query).toContain('values ?code');
    expect(query).toContain('"01001"');
    expect(query).toContain('"01002"');
    expect(query).toContain('"2A004"');
    expect(query).toContain('wdt:P374');
    expect(query).toContain('schema:isPartOf <https://fr.wikipedia.org/>');
    expect(query).toContain('distinct');
  });

  it('ne trie pas et ne pagine pas : le lot borne le travail à lui seul', () => {
    const query = buildArticlesBatchQuery('communes', ['01001']);

    for (const forbidden of ['order by', 'ORDER BY', 'limit', 'LIMIT', 'offset', 'OFFSET']) {
      expect(query, forbidden).not.toContain(forbidden);
    }
    for (const forbidden of ['filter', 'FILTER']) {
      expect(query, forbidden).not.toContain(forbidden);
    }
  });

  it('prend le code de propriété du niveau demandé', () => {
    expect(buildArticlesBatchQuery('regions', ['84'])).toContain('wdt:P2585');
    expect(buildArticlesBatchQuery('departements', ['69'])).toContain('wdt:P2586');
    expect(buildArticlesBatchQuery('communes', ['69123'])).toContain('wdt:P374');
  });

  it('échappe un code lu en base au lieu de l’injecter brut', () => {
    const query = buildArticlesBatchQuery('communes', ['2A"B', 'a\\b']);

    expect(query).toContain('"2A\\"B"');
    expect(query).toContain('"a\\\\b"');
  });

  it('découpe en lots de 500 codes', () => {
    expect(SPARQL_CODES_CHUNK).toBe(500);
  });
});
