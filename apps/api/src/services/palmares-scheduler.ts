import type { Database } from '@hexamap/db';
import { addWeeks, currentWeekLabel, utcDay } from '@hexamap/shared';
import { type Kysely, sql } from 'kysely';
import { db } from '../db';
import type { Executor } from './draw';
import { pruneColdCompositions, settleDay, settleTheme, settleWeek } from './palmares-settlement';
import { ensurePalmaresTheme } from './palmares-theme';

/**
 * Clé fixe du verrou d'ordonnanceur du Palmarès. **Neuve** : `2_147_483_043`
 * appartient à La Sonnette, et deux ordonnanceurs qui partagent une clé se
 * bloqueraient mutuellement.
 */
export const PALMARES_SWEEP_LOCK_KEY = 2_147_483_044;

/** Cadence du battement. */
const SWEEP_INTERVAL_MS = 60_000;

/** Bornes de rattrapage : un redémarrage ne rejoue pas un an de périodes. */
const WEEKS_BACK = 26;
const DAYS_BACK = 7;

const MS_PER_DAY = 86_400_000;

export interface PalmaresSweepResult {
  /** `false` quand un autre processus détenait le verrou : rien n'a été fait. */
  locked: boolean;
  weeksSettled: number;
  themesSettled: number;
  daysSettled: number;
  pruned: number;
}

export interface PalmaresSweepDeps {
  db: Kysely<Database>;
  /** Instant de référence, injecté pour que le règlement soit reproductible. */
  now?: Date;
}

/** Les périodes déjà réglées, indexées par `kind:label`. */
async function loadKnownSettlements(exec: Executor): Promise<Set<string>> {
  const settled = await exec
    .selectFrom('palmares_settlements')
    .select(['period_kind', 'period_label'])
    .execute();
  return new Set(settled.map((row) => `${row.period_kind}:${row.period_label}`));
}

/**
 * Règle les semaines closes et non réglées, classiques et thématiques. Une semaine inexistante
 * (`2027-W53`) est sautée, jamais fabriquée ; une période en échec ne doit pas affamer les
 * suivantes : le battement suivant la retentera. Une semaine sans thème stocké n'est jamais
 * rattrapée rétroactivement (D7) : `settleTheme` ne fait rien.
 */
async function settleIfNeeded(
  label: string,
  known: Set<string>,
  knownKey: string,
  failure: string,
  run: () => Promise<{ settled: boolean }>,
): Promise<boolean> {
  if (known.has(knownKey)) {
    return false;
  }
  try {
    const outcome = await run();
    return outcome.settled;
  } catch (error) {
    // Le verrou est rendu dans le `finally` de l'appelant.
    console.error(`[palmares] ${failure} non réglé ${label}`, error);
    return false;
  }
}

async function sweepWeeks(
  exec: Executor,
  known: Set<string>,
  now: Date,
): Promise<{ weeksSettled: number; themesSettled: number }> {
  const currentWeek = currentWeekLabel(now);
  let weeksSettled = 0;
  let themesSettled = 0;

  for (let back = 1; back <= WEEKS_BACK; back += 1) {
    let label: string;
    try {
      label = addWeeks(currentWeek, -back);
    } catch {
      // Une semaine inexistante est sautée, jamais repliée.
      continue;
    }

    if (
      await settleIfNeeded(label, known, `WEEK:${label}`, 'semaine', () =>
        settleWeek(exec, label, now),
      )
    ) {
      weeksSettled += 1;
    }

    if (
      await settleIfNeeded(label, known, `THEME:${label}`, 'thème', () =>
        settleTheme(exec, label, now),
      )
    ) {
      themesSettled += 1;
    }
  }

  return { weeksSettled, themesSettled };
}

/** Règle les jours clos et non réglés : la période en cours est exclue, on part de J-1. */
async function sweepDays(exec: Executor, known: Set<string>, now: Date): Promise<number> {
  const today = utcDay(now);
  let daysSettled = 0;

  for (let back = 1; back <= DAYS_BACK; back += 1) {
    const label = utcDay(new Date(now.getTime() - back * MS_PER_DAY));
    if (label === today || known.has(`DAY:${label}`)) {
      continue;
    }
    try {
      const outcome = await settleDay(exec, label, now);
      if (outcome.settled) {
        daysSettled += 1;
      }
    } catch (error) {
      console.error(`[palmares] jour non réglé ${label}`, error);
    }
  }

  return daysSettled;
}

/**
 * Un battement complet, sous `pg_try_advisory_lock`.
 *
 * - il règle les périodes **closes et non réglées** : 26 semaines et 7 jours ;
 * - il **ignore la période en cours** ;
 * - une semaine inexistante (`2027-W53`) est sautée, jamais fabriquée ;
 * - il élague les compositions froides de plus de douze mois.
 *
 * Au repos (tout est réglé), le coût est une purge indexée, une lecture de
 * `palmares_settlements` et une arithmétique de libellés : aucune lecture de
 * `tableaux`, `ticket_reveals` ni `user_cards`.
 */
export async function runPalmaresSweep(deps: PalmaresSweepDeps): Promise<PalmaresSweepResult> {
  const now = deps.now ?? new Date();

  return deps.db.connection().execute(async (connection) => {
    const lock = await sql<{ locked: boolean }>`
      select pg_try_advisory_lock(${PALMARES_SWEEP_LOCK_KEY}) as locked
    `.execute(connection);

    if (lock.rows[0]?.locked !== true) {
      return { locked: false, weeksSettled: 0, themesSettled: 0, daysSettled: 0, pruned: 0 };
    }

    try {
      try {
        await ensurePalmaresTheme(deps.db, currentWeekLabel(now));
      } catch (error) {
        // Le thème courant ne doit pas empêcher le règlement des semaines closes.
        console.error('[palmares] thème de la semaine courante non assuré', error);
      }

      const pruned = await pruneColdCompositions(connection, now);
      const known = await loadKnownSettlements(connection);
      const { weeksSettled, themesSettled } = await sweepWeeks(deps.db, known, now);
      const daysSettled = await sweepDays(deps.db, known, now);

      return { locked: true, weeksSettled, themesSettled, daysSettled, pruned };
    } finally {
      await sql`select pg_advisory_unlock(${PALMARES_SWEEP_LOCK_KEY})`.execute(connection);
    }
  });
}

export interface PalmaresScheduler {
  stop(): void;
}

/**
 * Le battement du Palmarès, démarré par `index.ts` **seul** — jamais par
 * `app.ts`, sinon chaque fichier de spec ferait tourner une horloge. Un battement
 * en échec ne tue pas le processus : le suivant réessaiera.
 */
export function startPalmaresScheduler(): PalmaresScheduler {
  let running = false;

  const beat = async (): Promise<void> => {
    if (running) {
      return;
    }
    running = true;
    try {
      const result = await runPalmaresSweep({ db });
      if (
        result.locked &&
        (result.weeksSettled > 0 ||
          result.themesSettled > 0 ||
          result.daysSettled > 0 ||
          result.pruned > 0)
      ) {
        console.log(
          `[palmares] battement : ${result.weeksSettled} semaine(s), ${result.themesSettled} thème(s), ${result.daysSettled} jour(s), ${result.pruned} composition(s) élaguée(s)`,
        );
      }
    } catch (error) {
      console.error('[palmares] battement en échec', error);
    } finally {
      running = false;
    }
  };

  void beat();
  const timer = setInterval(() => {
    void beat();
  }, SWEEP_INTERVAL_MS);

  return {
    stop(): void {
      clearInterval(timer);
    },
  };
}
