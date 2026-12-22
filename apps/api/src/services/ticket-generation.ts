import { createHmac } from 'node:crypto';
import type { CardKind } from '@hexamap/db';
import { CARD_RARITIES, type Category, TREASURE_RARITIES } from '@hexamap/shared';
import { db } from '../db';
import { isGuestAccount } from '../lib/guest-account';
import { HttpError } from '../lib/http-error';
import { assertChargeAvailable, consumeCharge } from './charges';
import {
  type DrawnCard,
  type DrawReservation,
  type Executor,
  TicketDrawBatch,
  weightedCategory,
  weightedRarity,
} from './draw';
import { createRng, createSeed, RNG_VERSION, type Rng, shuffle } from './rng';
import { evaluateCadastre } from './secrets';
import { insertUserCard } from './ticket-cards';
import { expireStaleTicket } from './ticket-expiration';
import { DISCOVERY_KIT_CATEGORIES, pasDistance } from './ticket-grid';
import { loadMaskedTicket } from './ticket-read';
import { drawTwins } from './ticket-twins';
import type {
  GenerateTicketOptions,
  MaskedTicket,
  PreparedReveal,
  PreparedTicket,
  TicketCardRef,
  TicketCell,
} from './ticket-types';

const CARD_CATEGORIES: Category[] = ['COMMUNE', 'RUE'];
const NORMAL_CARD_CELL_COUNT = 10;
const DISCOVERY_KIT_CARD_CELL_COUNT = 6;

interface ReservedCardCell {
  reservation: DrawReservation;
}

/**
 * Dix cases CARD, dont le kit garanti une carte par catégorie au premier ticket
 * de la découverte invité.
 */
async function reserveTicketCardCells(
  batch: TicketDrawBatch,
  withDiscoveryKit: boolean,
  rng: Rng,
): Promise<ReservedCardCell[]> {
  const reserved: ReservedCardCell[] = [];
  if (withDiscoveryKit) {
    for (const category of DISCOVERY_KIT_CATEGORIES) {
      reserved.push({ reservation: await batch.reserve(category, undefined, rng) });
    }
  }
  const normalCount = withDiscoveryKit ? DISCOVERY_KIT_CARD_CELL_COUNT : NORMAL_CARD_CELL_COUNT;
  for (let i = 0; i < normalCount; i++) {
    const category = weightedCategory(rng, CARD_CATEGORIES);
    const rarity = weightedRarity(rng, CARD_RARITIES);
    reserved.push({ reservation: await batch.reserve(category, rarity, rng) });
  }
  return reserved;
}

function resolvedDrawnCard(reservation: DrawReservation): DrawnCard {
  if (!reservation.card) {
    throw new HttpError(503, 'REFERENCE_DATA_MISSING', 'Données de référence indisponibles.');
  }
  return reservation.card;
}

/**
 * Résout le RNG et les métadonnées de rejouabilité d'un ticket.
 * `seed` fourni prime sur `rng` : la grille reste rejouable depuis la seed.
 * `rng` injecté seul (specs) ne persiste ni seed ni `rng_version`.
 * En production, une seed CSPRNG de 128 bits est tirée et pilote le DRBG HMAC-SHA256.
 */
function resolveTicketRng(options: GenerateTicketOptions): {
  rng: Rng;
  seed: string | null;
  rngVersion: typeof RNG_VERSION | null;
} {
  if (options.seed !== undefined) {
    return { rng: createRng(options.seed), seed: options.seed, rngVersion: RNG_VERSION };
  }
  if (options.rng !== undefined) {
    return { rng: options.rng, seed: null, rngVersion: null };
  }
  const seed = createSeed();
  return { rng: createRng(seed), seed, rngVersion: RNG_VERSION };
}

interface DrawnGrid {
  shuffled: TicketCell[];
  treasureIndex: number;
  reveals: PreparedReveal[];
}

interface GridDrawParts {
  treasure: DrawnCard;
  twinA: TicketCardRef;
  twinB: TicketCardRef;
  reservedCards: ReservedCardCell[];
}

/**
 * Réserve tous les tirages d'une grille (kit du premier ticket de la découverte
 * ou régime normal) avec le RNG fourni, dans l'ordre de consommation : trésor,
 * jumelés, kit éventuel, puis boucle des cartes normales. Le flush des cartes
 * COMMUNE/RUE reste à la charge de l'appelant, qui peut regrouper plusieurs
 * grilles dans un même lot de requêtes.
 */
async function reserveGridDraw(
  exec: Executor,
  batch: TicketDrawBatch,
  rng: Rng,
  withDiscoveryKit: boolean,
): Promise<GridDrawParts> {
  const treasureCategory = weightedCategory(rng);
  const treasureRarity = weightedRarity(rng, TREASURE_RARITIES);
  const treasureReservation = await batch.reserve(treasureCategory, treasureRarity, rng);
  const treasure = await batch.resolve(treasureReservation);

  const twins = await drawTwins(exec, treasure, rng);

  const reservedCards = await reserveTicketCardCells(batch, withDiscoveryKit, rng);

  const twinA = twins[0];
  const twinB = twins[1];
  if (!twinA || !twinB) {
    throw new HttpError(503, 'REFERENCE_DATA_MISSING', 'Données de référence indisponibles.');
  }

  return { treasure, twinA, twinB, reservedCards };
}

/** Construit la grille mélangée et ses pré-révélations une fois le lot résolu. */
function finalizeGridDraw(rng: Rng, parts: GridDrawParts, withDiscoveryKit: boolean): DrawnGrid {
  const { treasure, twinA, twinB, reservedCards } = parts;

  const cardCells: TicketCell[] = [];
  const cardMetaByCell = new Map<TicketCell, { score: number; kind: CardKind }>();
  for (const reserved of reservedCards) {
    const drawn = resolvedDrawnCard(reserved.reservation);
    const cell: TicketCell = { kind: 'CARD', card: drawn.card };
    cardMetaByCell.set(cell, { score: drawn.score, kind: 'BASE' });
    cardCells.push(cell);
  }

  const cells: TicketCell[] = [
    { kind: 'TREASURE', card: treasure.card },
    { kind: 'TWIN', card: twinA },
    { kind: 'TWIN', card: twinB },
    { kind: 'STATION' },
    { kind: 'BELVEDERE' },
    { kind: 'RENOVATION' },
    ...cardCells,
  ];

  const shuffled = shuffle(cells, rng);
  const treasureIndex = shuffled.findIndex((c) => c.kind === 'TREASURE');
  if (treasureIndex < 0) {
    throw new HttpError(503, 'REFERENCE_DATA_MISSING', 'Données de référence indisponibles.');
  }

  const buildReveals = (cellIndices: number[]): PreparedReveal[] => {
    const built: PreparedReveal[] = [];
    for (const cellIndex of cellIndices) {
      const cell = shuffled[cellIndex];
      if (cell?.kind !== 'CARD') {
        throw new HttpError(503, 'REFERENCE_DATA_MISSING', 'Données de référence indisponibles.');
      }
      const meta = cardMetaByCell.get(cell);
      if (!meta) {
        throw new HttpError(503, 'REFERENCE_DATA_MISSING', 'Données de référence indisponibles.');
      }
      built.push({
        cellIndex,
        card: cell.card,
        score: meta.score,
        kind: meta.kind,
        distance: pasDistance(cellIndex, treasureIndex),
      });
    }
    return built;
  };

  // Le kit de la découverte ne pré-révèle aucune case : le joueur gratte ses
  // quatre coups pour découvrir lui-même les cartes tirées à l'avance.
  const reveals = withDiscoveryKit
    ? []
    : buildReveals([shuffled.findIndex((c) => c.kind === 'CARD')]);

  return { shuffled, treasureIndex, reveals };
}

/**
 * Flux déterministe de la grille normale de secours d'un premier ticket de la
 * découverte.
 *
 * La seed persistée est la source de vérité du rejeu : on dérive donc une seed
 * hexadécimale de 128 bits par HMAC-SHA256 de la seed du kit, puis on pilote le
 * même DRBG `createRng` qu'un ticket normal. Si le repli est retenu,
 * `persistTicket` persiste cette seed dérivée et `RNG_VERSION` : rejouer la
 * grille avec `createRng(seed)` en régime normal (invité ayant déjà un ticket)
 * reproduit exactement la grille insérée et sa pré-révélation unique.
 *
 * Sans seed (RNG injecté par les specs uniquement), on matérialise une seed
 * déterministe à partir du RNG fourni, sans rien persister.
 */
function deriveFallbackRng(
  seed: string | null,
  rng: Rng,
): {
  rng: Rng;
  seed: string | null;
  rngVersion: typeof RNG_VERSION | null;
} {
  if (seed !== null) {
    const fallbackSeed = createHmac('sha256', seed)
      .update(`${RNG_VERSION}:first-ticket-fallback-grid-v1`, 'utf8')
      .digest('hex')
      .slice(0, 32);
    return { rng: createRng(fallbackSeed), seed: fallbackSeed, rngVersion: RNG_VERSION };
  }
  let fallbackSeed = '';
  for (let i = 0; i < 4; i++) {
    fallbackSeed += Math.floor(rng() * 2 ** 32)
      .toString(16)
      .padStart(8, '0');
  }
  return { rng: createRng(fallbackSeed), seed: null, rngVersion: null };
}

/**
 * Prépare un ticket sans écrire : lectures référentielles et tirages par lots
 * (hors verrou de charge côté route), grille mélangée et entrées de
 * pré-révélation. Les cartes fraîchement tirées portent déjà leur score et
 * `kind: 'BASE'` (région = `editionScore`, département = `editionScore` + bonus
 * de population, commune/rue = `score_base` sans rénovation), ce qui évite les
 * SELECT `resolveCardMeta` de pré-révélation sous verrou.
 *
 * Pour le premier ticket de la découverte invité, une grille normale de secours
 * est préparée en plus avec un flux dérivé : le repli sous verrou insère ainsi
 * une grille normale complète et non la grille du kit. Les tickets normaux
 * (invité suivant ou compte enregistré) ne préparent qu'une seule grille.
 */
export async function prepareTicket(
  exec: Executor,
  userId: string,
  options: GenerateTicketOptions = {},
): Promise<PreparedTicket> {
  const { rng, seed, rngVersion } = resolveTicketRng(options);

  const isGuest = await isGuestAccount(exec, userId);
  // Seul le premier ticket de la découverte invité porte le kit. Un invité qui
  // a déjà créé un ticket (même expiré) et tout compte enregistré restent au
  // régime normal : une seule case pré-révélée, sans kit.
  const existingTicket = isGuest
    ? await exec.selectFrom('tickets').select('id').where('user_id', '=', userId).executeTakeFirst()
    : undefined;
  const isFirstDiscoveryTicket = isGuest && existingTicket === undefined;
  const expiresAt = options.expiresAt ?? null;

  // Un seul lot partagé entre la grille principale et la grille de secours :
  // pools, compteurs et flush COMMUNE/RUE sont mutualisés, ce qui borne le
  // nombre de requêtes SQL du premier ticket.
  const batch = new TicketDrawBatch(exec);
  const primaryParts = await reserveGridDraw(exec, batch, rng, isFirstDiscoveryTicket);

  if (!isFirstDiscoveryTicket) {
    await batch.flush();
    const primary = finalizeGridDraw(rng, primaryParts, false);
    return {
      shuffled: primary.shuffled,
      treasureIndex: primary.treasureIndex,
      reveals: primary.reveals,
      fallbackShuffled: primary.shuffled,
      fallbackTreasureIndex: primary.treasureIndex,
      fallbackReveals: primary.reveals,
      fallbackSeed: seed,
      fallbackRngVersion: rngVersion,
      isFirstDiscoveryTicket,
      seed,
      rngVersion,
      expiresAt,
      isGuest,
    };
  }

  // Le repli sous verrou doit insérer une grille normale (10 CARD COMMUNE/RUE,
  // sans kit) et non la grille du kit : on la prépare ici, uniquement pour le
  // premier ticket de la découverte, avec un flux déterministe dérivé de la
  // même seed.
  const fallbackStream = deriveFallbackRng(seed, rng);
  const fallbackParts = await reserveGridDraw(exec, batch, fallbackStream.rng, false);
  await batch.flush();
  const primary = finalizeGridDraw(rng, primaryParts, true);
  const fallback = finalizeGridDraw(fallbackStream.rng, fallbackParts, false);

  return {
    shuffled: primary.shuffled,
    treasureIndex: primary.treasureIndex,
    reveals: primary.reveals,
    fallbackShuffled: fallback.shuffled,
    fallbackTreasureIndex: fallback.treasureIndex,
    fallbackReveals: fallback.reveals,
    fallbackSeed: fallbackStream.seed,
    fallbackRngVersion: fallbackStream.rngVersion,
    isFirstDiscoveryTicket,
    seed,
    rngVersion,
    expiresAt,
    isGuest,
  };
}

/**
 * Persiste un ticket préparé : ligne `tickets`, pré-révélation des cartes
 * (mêmes lignes `user_cards`/`ticket_reveals`, `skipRewards` pour un invité),
 * puis évaluation du Cadastre pour un compte enregistré.
 */
export async function persistTicket(
  exec: Executor,
  userId: string,
  prepared: PreparedTicket,
): Promise<{ ticketId: string }> {
  const ticketId = crypto.randomUUID();

  // Le statut « premier ticket de la découverte » est revérifié sous la
  // transaction : un ticket invité déjà créé entre la préparation et
  // l'insertion ne doit pas offrir le kit ni sa grille sans pré-révélation. On
  // retombe alors sur la grille normale de secours (10 CARD COMMUNE/RUE, une
  // seule pré-révélation) avec sa seed dérivée, déjà préparée hors verrou,
  // pour que la grille insérée reste exactement rejouable depuis la seed
  // persistée.
  let grid = prepared.shuffled;
  let treasureIndex = prepared.treasureIndex;
  let reveals = prepared.reveals;
  let seed = prepared.seed;
  let rngVersion = prepared.rngVersion;
  if (prepared.isFirstDiscoveryTicket) {
    const existing = await exec
      .selectFrom('tickets')
      .select('id')
      .where('user_id', '=', userId)
      .executeTakeFirst();
    if (existing !== undefined) {
      grid = prepared.fallbackShuffled;
      treasureIndex = prepared.fallbackTreasureIndex;
      reveals = prepared.fallbackReveals;
      seed = prepared.fallbackSeed;
      rngVersion = prepared.fallbackRngVersion;
    }
  }

  await exec
    .insertInto('tickets')
    .values({
      id: ticketId,
      user_id: userId,
      status: 'ACTIVE',
      grid,
      treasure_index: treasureIndex,
      scrapes_remaining: 4,
      renovation_pending: false,
      expires_at: prepared.expiresAt,
      seed,
      rng_version: rngVersion,
    })
    .execute();

  for (const reveal of reveals) {
    const cardId = await insertUserCard(exec, userId, reveal.card, reveal.score, reveal.kind, {
      skipRewards: prepared.isGuest,
    });
    await exec
      .insertInto('ticket_reveals')
      .values({
        ticket_id: ticketId,
        cell_index: reveal.cellIndex,
        card_user_id: cardId,
        // L'instantané fige la carte : une fonte ne retirera pas l'entrée du jour.
        card_score: reveal.score,
        card_ref_code: reveal.card.ref_code,
        card_rarity: reveal.card.rarity,
        card_category: reveal.card.category,
        distance: reveal.distance,
      })
      .execute();
  }

  // Le ticket offre une carte dès sa création : le Cadastre s'évalue ici aussi,
  // dans la transaction d'achat du ticket. Un invité ne reçoit aucun secret.
  if (!prepared.isGuest) {
    await evaluateCadastre(exec, userId);
  }

  return { ticketId };
}

/**
 * Génère un ticket : 16 cases = 1 Pépite + 2 jumelés + 3 panneaux + 10 routes.
 * Le premier ticket de la découverte invité garantit une carte de chaque
 * catégorie dans ses 10 cases CARD, sans aucune case pré-révélée ; les autres
 * tickets pré-révèlent gratuitement une seule case CARD.
 */
export async function generateTicket(
  exec: Executor,
  userId: string,
  options: GenerateTicketOptions = {},
): Promise<{ ticketId: string }> {
  const prepared = await prepareTicket(exec, userId, options);
  return persistTicket(exec, userId, prepared);
}

/** Création classique : une charge consommée, un seul ticket actif. */
export async function createTicketForRegistered(userId: string): Promise<MaskedTicket> {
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
