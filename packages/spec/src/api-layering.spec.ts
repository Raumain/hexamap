import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Verrouille l'architecture de l'API (#190, #193) : les routes HTTP ne portent
 * que la validation TypeBox, la gestion d'erreurs et l'appel aux services.
 * Aucun accès direct à Kysely ni import de la connexion `../db` ne doit
 * subsister, et aucune route n'importe une autre route (les schémas partagés
 * vivent dans le module neutre `./schemas`).
 */

const ROUTES_DIR = join(import.meta.dir, '../../../apps/api/src/routes');

/** Modules de route interdits aux imports relatifs frères ; `schemas` est neutre. */
const ROUTE_FILES = new Set(
  readdirSync(ROUTES_DIR)
    .filter((entry) => entry.endsWith('.ts') && entry !== 'schemas.ts')
    .map((entry) => entry.replace(/\.ts$/, '')),
);

const DB_IMPORT = /\bfrom\s*['"]\.\.\/db['"]/;
const DB_DYNAMIC_IMPORT = /\bimport\s*\(\s*['"]\.\.\/db['"]\s*\)/;
const DB_REQUIRE = /\brequire\s*\(\s*['"]\.\.\/db['"]\s*\)/;
const KYSELY_IMPORT = /\bfrom\s*['"]kysely['"]/;
const KYSELY_DYNAMIC = /\b(?:import|require)\s*\(\s*['"]kysely['"]\s*\)/;
const DIRECT_KYSELY_CALL =
  /\bdb\.(selectFrom|insertInto|updateTable|deleteFrom|transaction|raw|schema)\b/;
const SQL_TAG = /(?<![\w.])sql\s*`/;
const SQL_METHOD = /(?<![\w.])sql\.(raw|join)\b/;
const SIBLING_IMPORT = /\bfrom\s*['"]\.\/([\w.-]+)['"]/;
const SIBLING_DYNAMIC = /\b(?:import|require)\s*\(\s*['"]\.\/([\w.-]+)['"]\s*\)/;

/** Relève le module visé par un import relatif frère s'il désigne une autre route. */
function siblingRouteOf(line: string): string | null {
  const match = SIBLING_IMPORT.exec(line) ?? SIBLING_DYNAMIC.exec(line);
  const target = match?.[1]?.replace(/\.ts$/, '');
  return target && ROUTE_FILES.has(target) ? target : null;
}

/** Ignore les lignes de commentaire évidentes pour limiter les faux positifs. */
function isCommentLine(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*');
}

/** Raisons de violation portées par une ligne non commentée. */
function lineReasons(line: string): string[] {
  const reasons: string[] = [];
  if (DB_IMPORT.test(line) || DB_DYNAMIC_IMPORT.test(line) || DB_REQUIRE.test(line)) {
    reasons.push('importe ../db');
  }
  if (KYSELY_IMPORT.test(line) || KYSELY_DYNAMIC.test(line)) {
    reasons.push('importe kysely');
  }
  if (DIRECT_KYSELY_CALL.test(line)) {
    const match = DIRECT_KYSELY_CALL.exec(line);
    reasons.push(`appelle db.${match?.[1] ?? '?'}`);
  }
  if (SQL_TAG.test(line) || SQL_METHOD.test(line)) {
    reasons.push('utilise une balise SQL directe');
  }
  const sibling = siblingRouteOf(line);
  if (sibling) {
    reasons.push(`importe la route ./${sibling}`);
  }
  return reasons;
}

/** Relève les violations d'un fichier de route, avec numéro de ligne et raison. */
function violationsOf(file: string, contents: string): string[] {
  const violations: string[] = [];
  const lines = contents.split('\n');

  for (const [index, line] of lines.entries()) {
    if (isCommentLine(line)) {
      continue;
    }
    for (const reason of lineReasons(line)) {
      violations.push(`${file}:${index + 1} ${reason}`);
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

  test('aucune route n’importe une autre route, le module neutre ./schemas est autorisé', () => {
    const files = readdirSync(ROUTES_DIR)
      .filter((entry) => entry.endsWith('.ts'))
      .sort();

    const violations = files.flatMap((file) =>
      violationsOf(file, readFileSync(join(ROUTES_DIR, file), 'utf8')),
    );

    expect(violations).toEqual([]);

    const sample = [
      "import { badgeSchema } from './cards';",
      "import { maskedTicketSchema } from './schemas';",
      "import { loadPlayer } from '../services/profile';",
      "const palmares = require('./palmares');",
      "// import { unlockedSecretSchema } from './secrets';",
    ].join('\n');

    const sampleViolations = violationsOf('exemple.ts', sample);
    expect(sampleViolations).toEqual([
      'exemple.ts:1 importe la route ./cards',
      'exemple.ts:4 importe la route ./palmares',
    ]);
  });
});
