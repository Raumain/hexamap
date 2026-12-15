import type { Database } from '@hexamap/db';
import { type Kysely, sql } from 'kysely';
import { db } from '../db';
import { settleDueAuctions } from './auctions';

/**
 * Clé fixe du verrou d'ordonnanceur des enchères. **Neuve** : `2_147_483_043`
 * appartient à La Sonnette, `2_147_483_044` au Palmarès, `2_147_483_000` aux
 * migrations.
 */
export const AUCTION_SWEEP_LOCK_KEY = 2_147_483_045;

/** Cadence du battement : une enchère échue est réglée sous une minute. */
const SWEEP_INTERVAL_MS = 30_000;

export interface AuctionSweepResult {
  /** `false` quand un autre processus détenait le verrou : rien n'a été fait. */
  locked: boolean;
  sold: number;
  expired: number;
}

export interface AuctionSweepDeps {
  db: Kysely<Database>;
  /** Instant de référence, injecté pour que le règlement soit reproductible. */
  now?: Date;
}

/**
 * Un battement complet, sous `pg_try_advisory_lock`. Une enchère réglée sort
 * du filtre `OPEN` : un second passage ne change ni statut, ni solde, ni
 * notification.
 */
export async function runAuctionSweep(deps: AuctionSweepDeps): Promise<AuctionSweepResult> {
  const now = deps.now ?? new Date();

  return deps.db.connection().execute(async (connection) => {
    const lock = await sql<{ locked: boolean }>`
      select pg_try_advisory_lock(${AUCTION_SWEEP_LOCK_KEY}) as locked
    `.execute(connection);

    if (lock.rows[0]?.locked !== true) {
      return { locked: false, sold: 0, expired: 0 };
    }

    try {
      const result = await settleDueAuctions(deps.db, now);
      return { locked: true, sold: result.sold, expired: result.expired };
    } finally {
      await sql`select pg_advisory_unlock(${AUCTION_SWEEP_LOCK_KEY})`.execute(connection);
    }
  });
}

export interface AuctionScheduler {
  stop(): void;
}

/**
 * Le battement des enchères, démarré par `index.ts` **seul** — jamais par
 * `app.ts`, sinon chaque fichier de spec ferait tourner une horloge. Un
 * battement en échec ne tue pas le processus : le suivant réessaiera.
 */
export function startAuctionScheduler(): AuctionScheduler {
  let running = false;

  const beat = async (): Promise<void> => {
    if (running) {
      return;
    }
    running = true;
    try {
      const result = await runAuctionSweep({ db });
      if (result.locked && (result.sold > 0 || result.expired > 0)) {
        console.log(
          `[auctions] battement : ${result.sold} enchère(s) vendue(s), ${result.expired} expirée(s)`,
        );
      }
    } catch (error) {
      console.error('[auctions] battement en échec', error);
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
