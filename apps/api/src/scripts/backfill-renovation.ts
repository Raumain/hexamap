import { createDb } from '@hexamap/db';
import {
  type RenovationBackfillOptions,
  type RenovationBackfillReport,
  runRenovationBackfill,
} from '../services/renovation-backfill';

/**
 * Rattrapage des scores de rénovation, en ligne de commande.
 *
 *   docker compose --profile tools run --rm dev bun run --cwd apps/api backfill:renovation
 *   docker compose --profile tools run --rm dev bun run --cwd apps/api backfill:renovation --apply
 *   docker compose --profile tools run --rm dev bun run --cwd apps/api backfill:renovation --card <id> --apply
 *   docker compose --profile tools run --rm dev bun run --cwd apps/api backfill:renovation --no-infer
 *
 * **Dry-run par défaut.** Rien n'est écrit tant que `--apply` n'est pas passé.
 * `--card <id>` (répétable) restreint le balayage à des cartes précises.
 * `--no-infer` désactive la voie du barème inversé (seules les corrections
 * référentielles sont décidées puis écrites).
 */

interface CliArgs {
  apply: boolean;
  infer: boolean;
  cardIds?: string[];
}

function parseArgs(argv: string[]): CliArgs {
  let apply = false;
  let infer = true;
  const cardIds: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === undefined) {
      continue;
    }
    if (arg === '--apply') {
      apply = true;
    } else if (arg === '--no-infer') {
      infer = false;
    } else if (arg === '--card') {
      const value = argv[index + 1];
      if (value === undefined) {
        throw new Error('--card attend un identifiant de carte.');
      }
      cardIds.push(value);
      index += 1;
    } else if (arg.startsWith('--card=')) {
      cardIds.push(arg.slice('--card='.length));
    }
  }

  return { apply, infer, cardIds: cardIds.length > 0 ? cardIds : undefined };
}

const REASON_LABELS: Record<'TIER_GAP' | 'BOUNDARY' | 'NOT_A_BASE', string> = {
  TIER_GAP: 'écart de plus d’un palier',
  BOUNDARY: 'score à une borne de palier',
  NOT_A_BASE: 'score hors barème',
};

function printReport(report: RenovationBackfillReport, apply: boolean, infer: boolean): void {
  const mode = apply ? 'application' : 'simulation (dry-run, aucune écriture)';
  console.log('Rattrapage des scores de rénovation');
  console.log(`  Mode : ${mode}`);
  if (!infer) {
    console.log('  Voie barème : désactivée (--no-infer)');
  }
  console.log(`  Cartes balayées : ${report.scanned}`);
  console.log(`  Corrigeables (référentiel) : ${report.correctableByOrigin.reference}`);
  console.log(`  Corrigeables (barème) : ${report.correctableByOrigin.inversion}`);
  console.log(
    `  Corrigées : ${report.corrected} (référentiel ${report.correctedByOrigin.reference} · barème ${report.correctedByOrigin.inversion})`,
  );
  console.log(`  Déjà correctes : ${report.alreadyCorrected}`);
  console.log(`  Ambiguës : ${report.ambiguous.length}`);
  for (const item of report.ambiguous) {
    console.log(
      `    - ${item.cardId} · ${item.category} ${item.refCode} · ${item.rarity} · ${item.score} pts · ${REASON_LABELS[item.reason]}`,
    );
  }
  console.log(`  Tableaux recalculés : ${report.tableauxRecomputed}`);
  console.log(
    report.daysFrozen.length > 0
      ? `  Jours figés : ${report.daysFrozen.join(', ')}`
      : '  Jours figés : aucun',
  );
  if (!apply) {
    if (report.correctable > 0) {
      console.log(`\nUn --apply écrirait ${report.correctable} correction(s).`);
    } else {
      console.log('\nAucune correction à écrire.');
    }
    if (!infer) {
      console.log('--no-infer : les corrections par le barème ne seraient pas écrites.');
    }
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const url = process.env.DATABASE_URL;
  if (url === undefined || url.length === 0) {
    throw new Error('DATABASE_URL est requis pour le rattrapage.');
  }

  const options: RenovationBackfillOptions = {
    apply: args.apply,
    infer: args.infer,
    cardIds: args.cardIds,
  };
  const db = createDb(url);

  try {
    const report = await runRenovationBackfill(db, options);
    printReport(report, args.apply, args.infer);
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  console.error('Rattrapage des scores de rénovation en échec :', error);
  process.exitCode = 1;
});
