import type { TicketStatus } from '@hexamap/db';
import { Elysia, t } from 'elysia';
import { db } from '../db';
import { isAnonymousUser } from '../lib/guest-account';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import { assertChargeAvailable, consumeCharge } from '../services/charges';
import { type Executor, rarityUp, resolveCardMeta } from '../services/draw';
import { createGuestTicket, touchGuestState } from '../services/guest-discovery';
import { recordQuestEvent } from '../services/quests';
import { qualifyReferral } from '../services/referral';
import { deriveRng, pickIndex, type Rng, secureRng } from '../services/rng';
import {
  evaluateCadastre,
  hasPerseverance,
  isVendredi13,
  unlockSecrets,
} from '../services/secrets';
import {
  type CellKind,
  expireStaleTicket,
  insertUserCard,
  isInitialRevealSet,
  loadMaskedTicket,
  type MaskedCell,
  parseGrid,
  pasDistance,
  persistTicket,
  prepareTicket,
  type ScratchEffect,
  type TicketCell,
} from '../services/ticket';

const raritySchema = t.Union([
  t.Literal('COMMUNE'),
  t.Literal('INHABITUELLE'),
  t.Literal('RARE'),
  t.Literal('EPIQUE'),
  t.Literal('LEGENDAIRE'),
  t.Literal('MYTHIQUE'),
]);

const categorySchema = t.Union([
  t.Literal('REGION'),
  t.Literal('DEPARTEMENT'),
  t.Literal('COMMUNE'),
  t.Literal('RUE'),
]);

const kindSchema = t.Union([
  t.Literal('CARD'),
  t.Literal('TREASURE'),
  t.Literal('TWIN'),
  t.Literal('STATION'),
  t.Literal('BELVEDERE'),
  t.Literal('RENOVATION'),
]);

const maskedCardSchema = t.Object(
  {
    category: categorySchema,
    refCode: t.String(),
    rarity: raritySchema,
    score: t.Integer(),
    nom: t.String(),
    blasonUrl: t.Union([t.String(), t.Null()]),
    blasonCredit: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

const maskedCellSchema = t.Object(
  {
    index: t.Integer(),
    revealed: t.Boolean(),
    distance: t.Union([t.Integer(), t.Null()]),
    kind: t.Union([kindSchema, t.Null()]),
    nom: t.Union([t.String(), t.Null()]),
    card: t.Union([maskedCardSchema, t.Null()]),
  },
  { additionalProperties: false },
);

export const maskedTicketSchema = t.Object(
  {
    id: t.String(),
    status: t.Union([t.Literal('ACTIVE'), t.Literal('EXHAUSTED'), t.Literal('EXPIRED')]),
    scrapesRemaining: t.Integer(),
    renovationPending: t.Boolean(),
    createdAt: t.String(),
    expiresAt: t.Union([t.String(), t.Null()]),
    cells: t.Array(maskedCellSchema),
    treasureFound: t.Boolean(),
    treasureIndex: t.Union([t.Integer(), t.Null()]),
  },
  { additionalProperties: false },
);

const scratchEffectSchema = t.Union([
  t.Literal('CARD_ADDED'),
  t.Literal('SCRAPES_ADDED'),
  t.Literal('ADJACENT_REVEALED'),
  t.Literal('RENOVATION_APPLIED'),
  t.Literal('RENOVATION_PENDING'),
  t.Literal('TREASURE_FOUND'),
  t.Literal('TICKET_EXHAUSTED'),
]);

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

/** Voisins orthogonaux (4-connectivité) d'un indice de grille 4×4. */
function adjacentIndices(index: number): number[] {
  const row = Math.floor(index / 4);
  const col = index % 4;
  const result: number[] = [];
  if (row > 0) result.push(index - 4);
  if (row < 3) result.push(index + 4);
  if (col > 0) result.push(index - 1);
  if (col < 3) result.push(index + 1);
  return result;
}

/** Un grattage de station rend deux grattages au joueur. */
const STATION_SCRAPES_BONUS = 2;

/**
 * Effets métier propres à la nature de la case, en plus de `CARD_ADDED`.
 * `STATION`, `RENOVATION` et `BELVEDERE` ont leur propre révélation, sans carte.
 */
const CARD_KIND_EFFECTS: Partial<Record<CellKind, readonly ScratchEffect[]>> = {
  TREASURE: ['TREASURE_FOUND'],
};

/**
 * État d'un grattage en cours : la transaction le fait avancer case par case,
 * la route en rend le journal (`revealed`, `effects`).
 */
interface ScratchRun {
  trx: Executor;
  userId: string;
  ticketId: string;
  grid: TicketCell[];
  treasureIndex: number;
  revealedSet: Set<number>;
  revealed: MaskedCell[];
  effects: ScratchEffect[];
  scrapesRemaining: number;
  renovationPending: boolean;
  isGuest: boolean;
}

/**
 * Verrouille le ticket du joueur et refuse d'emblée tout grattage impossible :
 * ticket absent, inactif, expiré (il est alors marqué tel) ou épuisé.
 */
async function lockScratchableTicket(trx: Executor, ticketId: string, userId: string) {
  const row = await trx
    .selectFrom('tickets')
    .selectAll()
    .where('id', '=', ticketId)
    .where('user_id', '=', userId)
    .forUpdate()
    .executeTakeFirst();

  if (!row) {
    throw new HttpError(404, 'TICKET_NOT_FOUND', 'Ticket introuvable.');
  }
  if (row.status !== 'ACTIVE') {
    throw new HttpError(409, 'TICKET_NOT_ACTIVE', "Ce ticket n'est plus actif.");
  }
  if (row.expires_at && row.expires_at.getTime() < Date.now()) {
    await trx.updateTable('tickets').set({ status: 'EXPIRED' }).where('id', '=', row.id).execute();
    throw new HttpError(409, 'TICKET_EXPIRED', 'Ce ticket a expiré.');
  }
  if (row.scrapes_remaining <= 0) {
    throw new HttpError(409, 'NO_SCRAPES_LEFT', 'Plus aucun grattage disponible.');
  }

  return row;
}

/** Une case ne se gratte qu'une fois. */
async function assertCellNotRevealed(
  trx: Executor,
  ticketId: string,
  cellIndex: number,
): Promise<void> {
  const existing = await trx
    .selectFrom('ticket_reveals')
    .select('cell_index')
    .where('ticket_id', '=', ticketId)
    .where('cell_index', '=', cellIndex)
    .executeTakeFirst();

  if (existing) {
    throw new HttpError(409, 'CELL_ALREADY_REVEALED', 'Cette case a déjà été grattée.');
  }
}

/** Indices déjà révélés du ticket, pour que la cascade du Belvédère n'y revienne pas. */
async function loadRevealedIndices(trx: Executor, ticketId: string): Promise<Set<number>> {
  const rows = await trx
    .selectFrom('ticket_reveals')
    .select('cell_index')
    .where('ticket_id', '=', ticketId)
    .execute();

  return new Set(rows.map((row) => row.cell_index));
}

/** Prépare l'état mutable du grattage à partir du ticket verrouillé. */
async function openScratchRun(input: {
  trx: Executor;
  userId: string;
  grid: TicketCell[];
  ticket: Awaited<ReturnType<typeof lockScratchableTicket>>;
  revealed: MaskedCell[];
  effects: ScratchEffect[];
  isGuest: boolean;
}): Promise<ScratchRun> {
  return {
    trx: input.trx,
    userId: input.userId,
    ticketId: input.ticket.id,
    grid: input.grid,
    treasureIndex: input.ticket.treasure_index,
    revealedSet: await loadRevealedIndices(input.trx, input.ticket.id),
    revealed: input.revealed,
    effects: input.effects,
    scrapesRemaining: input.ticket.scrapes_remaining - 1,
    renovationPending: input.ticket.renovation_pending,
    isGuest: input.isGuest,
  };
}

/** Une station ne rend pas de carte : elle crédite des grattages. */
async function revealStation(run: ScratchRun, index: number, distance: number): Promise<void> {
  await run.trx
    .insertInto('ticket_reveals')
    .values({ ticket_id: run.ticketId, cell_index: index, card_user_id: null, distance })
    .execute();

  run.revealed.push({
    index,
    revealed: true,
    distance,
    kind: 'STATION',
    nom: null,
    card: null,
  });
  run.scrapesRemaining += STATION_SCRAPES_BONUS;
  run.effects.push('SCRAPES_ADDED');
}

/** Une rénovation ne rend aucune carte : elle arme le palier suivant. */
async function revealRenovation(run: ScratchRun, index: number, distance: number): Promise<void> {
  await run.trx
    .insertInto('ticket_reveals')
    .values({
      ticket_id: run.ticketId,
      cell_index: index,
      card_user_id: null,
      distance,
    })
    .execute();

  run.revealed.push({
    index,
    revealed: true,
    distance,
    kind: 'RENOVATION',
    nom: null,
    card: null,
  });
  run.renovationPending = true;
  run.effects.push('RENOVATION_PENDING');
}

/** Un Belvédère ne rend aucune carte : il révèle gratuitement un voisin. */
async function revealBelvedere(run: ScratchRun, index: number, distance: number): Promise<void> {
  await run.trx
    .insertInto('ticket_reveals')
    .values({ ticket_id: run.ticketId, cell_index: index, card_user_id: null, distance })
    .execute();

  run.revealed.push({
    index,
    revealed: true,
    distance,
    kind: 'BELVEDERE',
    nom: null,
    card: null,
  });
}

/** Révèle une case porteuse de carte, en appliquant la rénovation en attente. */
async function revealCard(
  run: ScratchRun,
  index: number,
  target: Exclude<TicketCell, { kind: 'STATION' | 'RENOVATION' | 'BELVEDERE' }>,
  distance: number,
): Promise<void> {
  let rarity = target.card.rarity;
  let appliedRenovation = false;
  if (run.renovationPending) {
    rarity = rarityUp(rarity);
    run.renovationPending = false;
    appliedRenovation = true;
  }

  const meta = await resolveCardMeta(run.trx, target.card.category, target.card.ref_code, rarity);
  const cardId = await insertUserCard(
    run.trx,
    run.userId,
    { category: target.card.category, ref_code: target.card.ref_code, rarity },
    meta.score,
    meta.kind,
    { skipRewards: run.isGuest },
  );
  await run.trx
    .insertInto('ticket_reveals')
    .values({
      ticket_id: run.ticketId,
      cell_index: index,
      card_user_id: cardId,
      // La rareté est celle d'après rénovation : l'instantané fige ce qui a été
      // réellement acquis, pas la case telle qu'elle avait été tirée.
      card_score: meta.score,
      card_ref_code: target.card.ref_code,
      card_rarity: rarity,
      card_category: target.card.category,
      distance,
    })
    .execute();

  run.revealed.push({
    index,
    revealed: true,
    distance,
    kind: target.kind,
    nom: meta.nom,
    card: {
      category: target.card.category,
      refCode: target.card.ref_code,
      rarity,
      score: meta.score,
      nom: meta.nom,
      blasonUrl: meta.blasonUrl,
      blasonCredit: meta.blasonCredit,
    },
  });

  run.effects.push('CARD_ADDED');
  if (appliedRenovation) {
    run.effects.push('RENOVATION_APPLIED');
  }
  run.effects.push(...(CARD_KIND_EFFECTS[target.kind] ?? []));
}

/** Un Belvédère entrouvre un voisin non révélé, une seule fois (pas de cascade). */
export async function revealAdjacentBelvedere(
  run: ScratchRun,
  index: number,
  rng: Rng,
): Promise<void> {
  const candidates = adjacentIndices(index).filter((i) => !run.revealedSet.has(i));
  if (candidates.length === 0) return;

  const adj = candidates[pickIndex(candidates.length, rng)];
  const adjCell = adj === undefined ? undefined : run.grid[adj];
  if (adj === undefined || !adjCell) return;

  await revealCell(run, adj, adjCell, false, rng);
  run.effects.push('ADJACENT_REVEALED');
}

/** Révèle une case et, pour un Belvédère, son voisin. */
async function revealCell(
  run: ScratchRun,
  index: number,
  target: TicketCell,
  cascade: boolean,
  rng: Rng,
): Promise<void> {
  const distance = pasDistance(index, run.treasureIndex);
  run.revealedSet.add(index);

  if (target.kind === 'STATION') {
    await revealStation(run, index, distance);
    return;
  }
  if (target.kind === 'RENOVATION') {
    await revealRenovation(run, index, distance);
    return;
  }
  if (target.kind === 'BELVEDERE') {
    await revealBelvedere(run, index, distance);
    if (cascade) {
      await revealAdjacentBelvedere(run, index, rng);
    }
    return;
  }

  await revealCard(run, index, target, distance);
}

/**
 * Les secrets d'état sont évalués après les révélations : la carte
 * éventuellement mythique du ticket courant compte dans la fenêtre.
 */
async function unlockScratchSecrets(trx: Executor, userId: string): Promise<void> {
  if (isVendredi13(new Date())) {
    await unlockSecrets(trx, userId, ['VENDREDI_13']);
  }
  if (await hasPerseverance(trx, userId)) {
    await unlockSecrets(trx, userId, ['PERSEVERANCE']);
  }
}

/** Écrit le compteur et le statut qui découlent du grattage. */
async function closeScratchRun(
  trx: Executor,
  ticketId: string,
  originalStatus: TicketStatus,
  run: ScratchRun,
): Promise<void> {
  let status: TicketStatus = originalStatus;
  if (run.scrapesRemaining === 0) {
    status = 'EXHAUSTED';
    run.effects.push('TICKET_EXHAUSTED');
  }

  await trx
    .updateTable('tickets')
    .set({
      scrapes_remaining: run.scrapesRemaining,
      status,
      renovation_pending: run.renovationPending,
    })
    .where('id', '=', ticketId)
    .execute();
}

/** Création invité : quota + TTL, aucune charge. */
async function createTicketForGuest(userId: string) {
  const { ticketId } = await db.transaction().execute((trx) => createGuestTicket(trx, userId));
  return loadMaskedTicket(db, ticketId, userId);
}

/** Création classique : une charge consommée, un seul ticket actif. */
async function createTicketForRegistered(userId: string) {
  await expireStaleTicket(db, userId);

  const active = await db
    .selectFrom('tickets')
    .select('id')
    .where('user_id', '=', userId)
    .where('status', '=', 'ACTIVE')
    .executeTakeFirst();
  if (active) {
    throw new HttpError(409, 'TICKET_ALREADY_ACTIVE', 'Un ticket est déjà en cours.');
  }

  // Pré-contrôle non verrouillant : un joueur sans charge échoue avant les
  // lectures référentielles et le tirage RNG. La consommation transactionnelle
  // ci-dessous reste la source de vérité en cas de course concurrente.
  await assertChargeAvailable(db, userId);

  // Les lectures référentielles et le tirage complet se font hors transaction :
  // le verrou de charge du carnet n'englobe plus que la consommation et
  // l'insertion du ticket.
  const prepared = await prepareTicket(db, userId);

  const { ticketId } = await db.transaction().execute(async (trx) => {
    // La consommation de charge et l'insertion du ticket restent atomiques :
    // si l'index unique partiel `tickets_one_active_per_user` lève 23505 en cas
    // de création concurrente, la transaction annule la charge consommée.
    await consumeCharge(trx, userId);
    return persistTicket(trx, userId, prepared);
  });
  return loadMaskedTicket(db, ticketId, userId);
}

export const ticketRoutes = new Elysia({ name: 'routes.tickets', prefix: '/tickets' })
  .use(authPlugin)
  .post(
    '/',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        const ticket = isAnonymousUser(user)
          ? await createTicketForGuest(user.id)
          : await createTicketForRegistered(user.id);
        set.status = 201;
        return { ticket };
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        // Deux créations concurrentes peuvent percuter l'index unique partiel
        // `tickets_one_active_per_user` malgré le pré-contrôle (TOCTOU) : on
        // mappe la violation d'unicité Postgres en 409 plutôt qu'en 500.
        const pgCode = (error as { code?: string }).code;
        const pgMessage = error instanceof Error ? error.message : '';
        if (pgCode === '23505' || /tickets_one_active_per_user|duplicate key/i.test(pgMessage)) {
          set.status = 409;
          return { code: 'TICKET_ALREADY_ACTIVE', message: 'Un ticket est déjà en cours.' };
        }
        throw error;
      }
    },
    {
      response: {
        201: t.Object({ ticket: maskedTicketSchema }, { additionalProperties: false }),
        401: errorSchema,
        409: errorSchema,
        503: errorSchema,
      },
    },
  )
  .get(
    '/current',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      await expireStaleTicket(db, user.id);

      const row = await db
        .selectFrom('tickets')
        .select([
          'id',
          'status',
          'scrapes_remaining',
          'renovation_pending',
          'created_at',
          'expires_at',
        ])
        .where('user_id', '=', user.id)
        .where('status', '=', 'ACTIVE')
        .orderBy('created_at', 'desc')
        .executeTakeFirst();

      if (!row) {
        set.status = 404;
        return { code: 'NO_ACTIVE_TICKET', message: 'Aucun ticket actif.' };
      }

      const ticket = await loadMaskedTicket(db, row.id, user.id);
      return { ticket };
    },
    {
      response: {
        200: t.Object({ ticket: maskedTicketSchema }, { additionalProperties: false }),
        401: errorSchema,
        404: errorSchema,
      },
    },
  )
  .post(
    '/:id/scratch',
    async ({ user, params, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      const userId = user.id;

      const revealed: MaskedCell[] = [];
      const effects: ScratchEffect[] = [];
      const isGuest = isAnonymousUser(user);

      try {
        await db.transaction().execute(async (trx) => {
          const row = await lockScratchableTicket(trx, params.id, userId);
          await assertCellNotRevealed(trx, row.id, body.cellIndex);

          // L'aléa du grattage (voisin du Belvédère) dérive de la seed persistée
          // et de l'index gratté : rejouer le même grattage choisit le même
          // voisin. Les tickets antérieurs à la migration 0045 (seed null)
          // retombent sur le CSPRNG.
          const rng = row.seed ? deriveRng(row.seed, body.cellIndex) : secureRng;

          const grid = parseGrid(row.grid);
          const cell = grid[body.cellIndex];
          if (!cell) {
            throw new HttpError(409, 'CELL_INVALID', 'Case invalide.');
          }

          const run = await openScratchRun({
            trx,
            userId,
            grid,
            ticket: row,
            revealed,
            effects,
            isGuest,
          });
          // Un ticket compte une seule fois comme « gratté » : on détecte son
          // premier coup joueur (révélations initiales offertes + 4 grattages de
          // départ). Le kit de la découverte n'offre aucune pré-révélation, mais
          // l'ancien kit à quatre pré-révélations reste reconnu.
          const firstScratch =
            row.scrapes_remaining === 4 && isInitialRevealSet(grid, run.revealedSet);

          await revealCell(run, body.cellIndex, cell, true, rng);
          if (isGuest) {
            await touchGuestState(trx, userId);
          } else {
            if (firstScratch) {
              await recordQuestEvent(trx, userId, 'SCRATCH_TICKETS');
            }
            await qualifyReferral(trx, userId, new Date());
            await unlockScratchSecrets(trx, userId);
            await evaluateCadastre(trx, userId);
          }
          await closeScratchRun(trx, row.id, row.status, run);
        });

        const ticket = await loadMaskedTicket(db, params.id, user.id);
        return { ticket, revealed, effects };
      } catch (error) {
        if (error instanceof HttpError) {
          // La transaction est annulée par la sortie en erreur : le marquage
          // `EXPIRED` fait dans `lockScratchableTicket` doit être réappliqué.
          if (error.code === 'TICKET_EXPIRED') {
            await db
              .updateTable('tickets')
              .set({ status: 'EXPIRED' })
              .where('id', '=', params.id)
              .where('user_id', '=', userId)
              .where('status', '=', 'ACTIVE')
              .execute();
          }
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        throw error;
      }
    },
    {
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      body: t.Object({ cellIndex: t.Integer({ minimum: 0, maximum: 15 }) }),
      response: {
        200: t.Object(
          {
            ticket: maskedTicketSchema,
            revealed: t.Array(maskedCellSchema),
            effects: t.Array(scratchEffectSchema),
          },
          { additionalProperties: false },
        ),
        401: errorSchema,
        404: errorSchema,
        409: errorSchema,
        422: errorSchema,
        503: errorSchema,
      },
    },
  );
