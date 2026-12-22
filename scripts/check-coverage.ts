// Contrôle bloquant de la couverture de tests à partir du rapport lcov.
// Bun applique `coverageThreshold` par fichier : la gate vérifie donc ici un
// seuil global, des seuils par périmètre critique et des seuils par fichier
// critique, après `bun test --coverage`. Une cible sans enregistrement ou avec
// des compteurs nuls échoue explicitement : jamais de 100 % par défaut.
import { readFileSync } from 'node:fs';

const LCOV_PATH = 'coverage/lcov.info';

type CoverageRecord = {
  readonly file: string;
  readonly linesFound: number;
  readonly linesHit: number;
  readonly functionsFound: number;
  readonly functionsHit: number;
};

// Une cible agrège soit tous les fichiers d'un préfixe de répertoire (préfixe
// vide = rapport entier), soit un fichier exact.
type TargetScope =
  | { readonly kind: 'prefix'; readonly prefix: string }
  | { readonly kind: 'file'; readonly path: string };

type CoverageTarget = {
  readonly label: string;
  readonly scope: TargetScope;
  readonly lines: number;
  readonly functions: number;
};

type TargetResult = {
  readonly target: CoverageTarget;
  readonly lineRatio: number;
  readonly functionRatio: number;
};

type TargetEvaluation =
  | { readonly ok: true; readonly result: TargetResult }
  | { readonly ok: false; readonly errors: readonly string[] };

// Seuils agrégés par périmètre.
const SCOPE_THRESHOLDS: readonly CoverageTarget[] = [
  {
    label: 'couverture globale',
    scope: { kind: 'prefix', prefix: '' },
    lines: 0.59,
    functions: 0.74,
  },
  {
    label: 'couverture API (apps/api/src/)',
    scope: { kind: 'prefix', prefix: 'apps/api/src/' },
    lines: 0.9,
    functions: 0.95,
  },
  {
    label: 'couverture partagée (packages/shared/src/)',
    scope: { kind: 'prefix', prefix: 'packages/shared/src/' },
    lines: 0.96,
    functions: 0.96,
  },
  {
    label: 'couverture base de données (packages/db/src/)',
    scope: { kind: 'prefix', prefix: 'packages/db/src/' },
    lines: 0.97,
    functions: 0.95,
  },
];

// Fichiers critiques : présence obligatoire dans le rapport lcov (un fichier
// jamais importé n'y figure pas) et seuils dédiés.
const CRITICAL_FILE_THRESHOLDS: readonly CoverageTarget[] = [
  {
    label: 'apps/api/src/app.ts',
    scope: { kind: 'file', path: 'apps/api/src/app.ts' },
    lines: 0.91,
    functions: 0.94,
  },
  {
    label: 'apps/api/src/auth.ts',
    scope: { kind: 'file', path: 'apps/api/src/auth.ts' },
    lines: 0.93,
    functions: 0.99,
  },
  {
    label: 'apps/api/src/env.ts',
    scope: { kind: 'file', path: 'apps/api/src/env.ts' },
    lines: 0.79,
    functions: 0.65,
  },
  {
    label: 'apps/api/src/services/stripe-payments.ts',
    scope: { kind: 'file', path: 'apps/api/src/services/stripe-payments.ts' },
    lines: 0.23,
    functions: 0.36,
  },
  {
    label: 'packages/shared/src/payments.ts',
    scope: { kind: 'file', path: 'packages/shared/src/payments.ts' },
    lines: 0.8,
    functions: 0.65,
  },
  {
    label: 'packages/db/src/index.ts',
    scope: { kind: 'file', path: 'packages/db/src/index.ts' },
    lines: 0.98,
    functions: 0.98,
  },
  {
    label: 'packages/db/src/migrator.ts',
    scope: { kind: 'file', path: 'packages/db/src/migrator.ts' },
    lines: 0.95,
    functions: 0.95,
  },
];

const ALL_TARGETS: readonly CoverageTarget[] = [...SCOPE_THRESHOLDS, ...CRITICAL_FILE_THRESHOLDS];

function parseCounter(line: string): number {
  const value = Number.parseInt(line.slice(line.indexOf(':') + 1), 10);
  return Number.isNaN(value) ? 0 : value;
}

function parseLcov(content: string): CoverageRecord[] {
  const records: CoverageRecord[] = [];
  let file: string | null = null;
  let linesFound = 0;
  let linesHit = 0;
  let functionsFound = 0;
  let functionsHit = 0;

  const flush = (): void => {
    if (file === null) {
      return;
    }
    records.push({ file, linesFound, linesHit, functionsFound, functionsHit });
    file = null;
    linesFound = 0;
    linesHit = 0;
    functionsFound = 0;
    functionsHit = 0;
  };

  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (line.startsWith('SF:')) {
      flush();
      file = line.slice(3);
    } else if (line.startsWith('LF:')) {
      linesFound = parseCounter(line);
    } else if (line.startsWith('LH:')) {
      linesHit = parseCounter(line);
    } else if (line.startsWith('FNF:')) {
      functionsFound = parseCounter(line);
    } else if (line.startsWith('FNH:')) {
      functionsHit = parseCounter(line);
    } else if (line === 'end_of_record') {
      flush();
    }
  }
  flush();

  return records;
}

function matchesScope(scope: TargetScope, file: string): boolean {
  if (scope.kind === 'file') {
    return file === scope.path;
  }
  return scope.prefix === '' || file.startsWith(scope.prefix);
}

function formatRatio(ratio: number): string {
  return `${(ratio * 100).toFixed(2)} %`;
}

function formatThreshold(ratio: number): string {
  return `${Math.round(ratio * 100)} %`;
}

function evaluateTarget(
  target: CoverageTarget,
  records: readonly CoverageRecord[],
): TargetEvaluation {
  const matching = records.filter((record) => matchesScope(target.scope, record.file));
  if (matching.length === 0) {
    return {
      ok: false,
      errors: [
        `check-coverage : ${target.label} — aucun enregistrement de couverture dans ${LCOV_PATH}.`,
      ],
    };
  }

  let linesFound = 0;
  let linesHit = 0;
  let functionsFound = 0;
  let functionsHit = 0;
  for (const record of matching) {
    linesFound += record.linesFound;
    linesHit += record.linesHit;
    functionsFound += record.functionsFound;
    functionsHit += record.functionsHit;
  }

  const errors: string[] = [];
  if (linesFound === 0) {
    errors.push(
      `check-coverage : ${target.label} — aucun compteur de lignes (LF:0), couverture non mesurable.`,
    );
  }
  if (functionsFound === 0) {
    errors.push(
      `check-coverage : ${target.label} — aucun compteur de fonctions (FNF:0), couverture non mesurable.`,
    );
  }
  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const lineRatio = linesHit / linesFound;
  const functionRatio = functionsHit / functionsFound;
  if (lineRatio < target.lines) {
    errors.push(
      `check-coverage : ${target.label} — lignes insuffisantes : ${formatRatio(lineRatio)} obtenu, ${formatRatio(target.lines)} exigé.`,
    );
  }
  if (functionRatio < target.functions) {
    errors.push(
      `check-coverage : ${target.label} — fonctions insuffisantes : ${formatRatio(functionRatio)} obtenu, ${formatRatio(target.functions)} exigé.`,
    );
  }
  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, result: { target, lineRatio, functionRatio } };
}

function formatResult(result: TargetResult): string {
  const { target, lineRatio, functionRatio } = result;
  return `  ${target.label} : ${formatRatio(lineRatio)} lignes (seuil ${formatThreshold(target.lines)}), ${formatRatio(functionRatio)} fonctions (seuil ${formatThreshold(target.functions)})`;
}

let content: string;
try {
  content = readFileSync(LCOV_PATH, 'utf8');
} catch {
  console.error(`check-coverage : rapport lcov introuvable ou illisible : ${LCOV_PATH}`);
  process.exit(1);
}

const records = parseLcov(content);

if (records.length === 0) {
  console.error(`check-coverage : aucun enregistrement de couverture dans ${LCOV_PATH}`);
  process.exit(1);
}

const evaluations = ALL_TARGETS.map((target) => evaluateTarget(target, records));
const errors = evaluations.flatMap((evaluation) => (evaluation.ok ? [] : evaluation.errors));

if (errors.length > 0) {
  for (const error of errors) {
    console.error(error);
  }
  process.exit(1);
}

const results = evaluations.flatMap((evaluation) => (evaluation.ok ? [evaluation.result] : []));
const scopeResults = results.filter((result) => result.target.scope.kind === 'prefix');
const fileResults = results.filter((result) => result.target.scope.kind === 'file');

console.log(`Couverture contrôlée — rapport ${LCOV_PATH} :`);
console.log('Périmètres agrégés :');
for (const result of scopeResults) {
  console.log(formatResult(result));
}
console.log('Fichiers critiques :');
for (const result of fileResults) {
  console.log(formatResult(result));
}
