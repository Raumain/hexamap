import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Verrouille l'architecture de l'API (#190) : les routes HTTP ne portent que
 * la validation TypeBox, la gestion d'erreurs et l'appel aux services. Aucun
 * accès direct à Kysely ni import de la connexion `../db` ne doit subsister.
 */

const ROUTES_DIR = join(import.meta.dir, '../../../apps/api/src/routes');

const DB_IMPORT = /\bfrom\s*['"]\.\.\/db['"]/;
const DB_DYNAMIC_IMPORT = /\bimport\s*\(\s*['"]\.\.\/db['"]\s*\)/;
const DB_REQUIRE = /\brequire\s*\(\s*['"]\.\.\/db['"]\s*\)/;
const KYSELY_IMPORT = /\bfrom\s*['"]kysely['"]/;
const KYSELY_DYNAMIC = /\b(?:import|require)\s*\(\s*['"]kysely['"]\s*\)/;
const DIRECT_KYSELY_CALL =
  /\bdb\.(selectFrom|insertInto|updateTable|deleteFrom|transaction|raw|schema)\b/;
const SQL_TAG = /(?<![\w.])sql\s*`/;
const SQL_METHOD = /(?<![\w.])sql\.(raw|join)\b/;

/** Ignore les lignes de commentaire évidentes pour limiter les faux positifs. */
function isCommentLine(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*');
}

/** Relève les violations d'un fichier de route, avec numéro de ligne et raison. */
function violationsOf(file: string, contents: string): string[] {
  const violations: string[] = [];
  const lines = contents.split('\n');

  for (const [index, line] of lines.entries()) {
    if (isCommentLine(line)) {
      continue;
    }
    const lineNumber = index + 1;
    if (DB_IMPORT.test(line) || DB_DYNAMIC_IMPORT.test(line) || DB_REQUIRE.test(line)) {
      violations.push(`${file}:${lineNumber} importe ../db`);
    }
    if (KYSELY_IMPORT.test(line) || KYSELY_DYNAMIC.test(line)) {
      violations.push(`${file}:${lineNumber} importe kysely`);
    }
    if (DIRECT_KYSELY_CALL.test(line)) {
      const match = DIRECT_KYSELY_CALL.exec(line);
      violations.push(`${file}:${lineNumber} appelle db.${match?.[1] ?? '?'}`);
    }
    if (SQL_TAG.test(line) || SQL_METHOD.test(line)) {
      violations.push(`${file}:${lineNumber} utilise une balise SQL directe`);
    }
  }

  return violations;
}

describe('architecture des routes API', () => {
  test('aucune route n’importe ../db ni n’accède directement à Kysely', () => {
    const files = readdirSync(ROUTES_DIR)
      .filter((entry) => entry.endsWith('.ts'))
      .sort();

    const violations = files.flatMap((file) =>
      violationsOf(file, readFileSync(join(ROUTES_DIR, file), 'utf8')),
    );

    expect(violations).toEqual([]);
  });

  test('détecte les motifs interdits et ignore les commentaires', () => {
    const sample = [
      "import { db } from '../db';",
      "import { sql } from 'kysely';",
      "const other = require('../db');",
      "db.selectFrom('tableaux');",
      'db.transaction().execute(async () => {});',
      'const tagged = sql`select 1`;',
      "const raw = sql.raw('select 1');",
      'const joined = sql.join([]);',
    ].join('\n');

    const violations = violationsOf('exemple.ts', sample);
    expect(violations).toHaveLength(8);
    expect(violations.some((violation) => violation.includes('importe ../db'))).toBe(true);
    expect(violations.some((violation) => violation.includes('importe kysely'))).toBe(true);
    expect(violations.some((violation) => violation.includes('balise SQL directe'))).toBe(true);

    expect(
      violationsOf('commentaire.ts', '// db.selectFrom("tableaux")\n * sql`select 1`'),
    ).toEqual([]);
  });
});
