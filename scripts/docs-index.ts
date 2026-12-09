// Génère `.docs/INDEX.md` et vérifie le budget du contexte injecté.
// `--check` (utilisé par `ci:check`) échoue si l'index est périmé ou si le budget est dépassé.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const INDEX_PATH = '.docs/INDEX.md';
const TASK_PATH = '.docs/03-active-task.md';
const CONFIG_PATH = 'opencode.json';
const ROOT_AGENTS = 'AGENTS.md';

// Budget du contexte injecté, en octets. `AGENTS.md` + les fichiers d'`instructions` + la tâche.
const INJECTED_BUDGET = 20_000;

const SCANNED: readonly string[] = [
  '.docs/01-architecture.md',
  '.docs/02-database.md',
  '.docs/07-roadmap-v2.md',
  '.docs/11-atelier.md',
  'DESIGN_SYSTEM.md',
];

// Table de décision : le seul mécanisme de récupération. Une ligne = un besoin réel.
const TRIGGERS: ReadonlyArray<readonly [string, string]> = [
  ['une migration, une table, une colonne, un index', '`.docs/02-database.md` §4, §5'],
  ['un invariant de données, une contrainte', '`.docs/02-database.md` §7.1'],
  [
    'le tirage, la rareté, un score, une formule',
    '`.docs/01-architecture.md` §2.2 à §2.5 ; `packages/shared/src/scoring.ts`',
  ],
  [
    'le tableau, l’alignement, le multiplicateur',
    '`.docs/01-architecture.md` §2.5 ; `packages/shared/src/tableau.ts`',
  ],
  ['le ticket, le grattage, les charges, le Canvas', '`.docs/01-architecture.md` §2.6, §4.6'],
  [
    'l’économie, les écus, les médailles, le Palmarès, le parrainage',
    '`.docs/01-architecture.md` §2.8, §2.11',
  ],
  ['une route API, un schéma Elysia, un code d’erreur', '`.docs/01-architecture.md` §4.2'],
  ['l’authentification, la session, les origines de confiance', '`.docs/01-architecture.md` §4.4'],
  ['le front, TanStack, Eden, l’état serveur', '`.docs/01-architecture.md` §4.5'],
  [
    'le design system, les jetons, les planches, le budget DOM',
    '`DESIGN_SYSTEM.md` ; `.docs/01-architecture.md` §4.9',
  ],
  [
    'le manifeste, le service worker, les icônes, la poussée',
    '`.docs/01-architecture.md` §4.10 ; `packages/shared/src/push.ts`',
  ],
  [
    'le partage, une image, un canvas',
    '`.docs/01-architecture.md` §4.11 ; `packages/shared/src/atlas-share.ts`',
  ],
  [
    'le SEO, le sitemap, les métadonnées, les pages géographiques',
    '`.docs/01-architecture.md` §4.12 ; `packages/shared/src/seo-meta.ts`',
  ],
  [
    'Docker, les réseaux, les ports, la production, le SPA servi',
    '`.docs/01-architecture.md` §6, §6.1',
  ],
  [
    'l’import Open Data, la projection, `path_d`, `view_box`',
    '`.docs/01-architecture.md` §4.7 ; `.docs/02-database.md` §5',
  ],
  [
    'les tests, la gate, la base de test, les migrations sérialisées',
    '`.docs/01-architecture.md` §4.8',
  ],
  ['L’Atelier, la fonte d’un doublon', '`.docs/11-atelier.md` ; `.docs/01-architecture.md` §2.10'],
  ['la feuille de route, une phase, un jalon', '`.docs/07-roadmap-v2.md`'],
  [
    'un bug historique, une décision passée, une mesure ancienne',
    '`rg <motif> .docs/08-journal.md`',
  ],
];

type Section = { readonly heading: string; readonly bytes: number };

function sectionsOf(path: string): readonly Section[] {
  if (!existsSync(path)) return [];
  const lines = readFileSync(path, 'utf8').split('\n');
  const out: Section[] = [];
  let current: string | null = null;
  let buffer: string[] = [];
  const flush = () => {
    if (current !== null)
      out.push({ heading: current, bytes: Buffer.byteLength(buffer.join('\n')) });
  };
  for (const line of lines) {
    if (/^## /.test(line)) {
      flush();
      current = line.replace(/^## /, '').trim();
      buffer = [];
    } else if (/^# /.test(line)) {
      flush();
      current = null;
      buffer = [];
    } else if (current !== null) {
      buffer.push(line);
    }
  }
  flush();
  return out;
}

function ko(bytes: number): string {
  return `${(bytes / 1024).toFixed(1).replace('.', ',')} Ko`;
}

function injectedFiles(): readonly string[] {
  const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf8')) as { instructions?: string[] };
  return [ROOT_AGENTS, ...(config.instructions ?? []), TASK_PATH];
}

function render(): string {
  const lines: string[] = [
    '# INDEX — où chercher quoi',
    '',
    '> **Généré par `bun run docs:index`.** Ne pas éditer à la main : `ci:check` échoue si ce',
    '> fichier diverge du dépôt. Il est injecté à chaque session ; `01` et `02` ne le sont pas.',
    '',
    '## Si je touche… → je lis',
    '',
    '| Je touche | Je lis |',
    '| :--- | :--- |',
    ...TRIGGERS.map(([need, target]) => `| ${need} | ${target} |`),
    '',
    '## Coût des sections (pour choisir une lecture, pas un fichier entier)',
    '',
  ];
  for (const path of SCANNED) {
    const sections = sectionsOf(path);
    if (sections.length === 0) continue;
    const total = sections.reduce((sum, s) => sum + s.bytes, 0);
    lines.push(`### \`${path}\` — ${ko(total)}`, '', '| Section | Taille |', '| :--- | ---: |');
    for (const s of sections) lines.push(`| ${s.heading} | ${ko(s.bytes)} |`);
    lines.push('');
  }
  lines.push(
    '## Règles de lecture',
    '',
    '- Tu ne lis jamais `01` ni `02` en entier : tu lis la section nommée ci-dessus.',
    '- Aucun déclencheur ne correspond ? Tu lis `AGENTS.md`, puis tu ajoutes la ligne manquante.',
    '- Une réponse utile vit dans le code ou une spec ; la prose ne fait que l’expliquer.',
    '',
  );
  return lines.join('\n');
}

const check = process.argv.includes('--check');
const generated = render();

if (check) {
  const failures: string[] = [];
  const existing = existsSync(INDEX_PATH) ? readFileSync(INDEX_PATH, 'utf8') : '';
  if (existing !== generated) {
    failures.push(`${INDEX_PATH} est périmé : lance « bun run docs:index ».`);
  }
  const files = injectedFiles();
  const total = files.reduce(
    (sum, f) => sum + (existsSync(f) ? Buffer.byteLength(readFileSync(f, 'utf8')) : 0),
    0,
  );
  if (total > INJECTED_BUDGET) {
    const detail = files
      .map((f) => `${f} ${ko(Buffer.byteLength(readFileSync(f, 'utf8')))}`)
      .join(', ');
    failures.push(
      `contexte injecté ${ko(total)} pour un budget de ${ko(INJECTED_BUDGET)} : ${detail}. ` +
        'Archive dans `.docs/08-journal.md` plutôt que d’élargir le budget.',
    );
  }
  if (failures.length > 0) {
    for (const f of failures) console.error(`[hexamap] ✗ Documentation — ${f}`);
    process.exit(1);
  }
  console.log(
    `[hexamap] ✓ Documentation — index à jour, contexte injecté ${ko(total)} / ${ko(INJECTED_BUDGET)}.`,
  );
} else {
  writeFileSync(INDEX_PATH, generated);
  console.log(`[hexamap] ✓ ${INDEX_PATH} régénéré (${ko(Buffer.byteLength(generated))}).`);
}
