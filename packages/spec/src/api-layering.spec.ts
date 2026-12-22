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
const DIRECT_KYSELY_CALL =
  /\bdb\.(selectFrom|insertInto|updateTable|deleteFrom|transaction|raw|schema)\b/;

/** Relève les violations d'un fichier de route, avec numéro de ligne et raison. */
function violationsOf(file: string, contents: string): string[] {
  const violations: string[] = [];
  const lines = contents.split('\n');

  for (const [index, line] of lines.entries()) {
    const lineNumber = index + 1;
    if (DB_IMPORT.test(line) || DB_DYNAMIC_IMPORT.test(line)) {
      violations.push(`${file}:${lineNumber} importe ../db`);
    }
    if (DIRECT_KYSELY_CALL.test(line)) {
      const match = DIRECT_KYSELY_CALL.exec(line);
      violations.push(`${file}:${lineNumber} appelle db.${match?.[1] ?? '?'}`);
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
});
