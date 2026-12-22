import { createHmac } from 'node:crypto';
import type { CardCategory, CardKind, Rarity, TicketStatus } from '@hexamap/db';
import { CARD_RARITIES, type Category, TREASURE_RARITIES, TWIN_RARITIES } from '@hexamap/shared';
import { db } from '../db';
import { isGuestAccount } from '../lib/guest-account';
import { HttpError } from '../lib/http-error';
import { assertChargeAvailable, consumeCharge } from './charges';
import {
  cardNomKey,
  type DrawnCard,
  type DrawReservation,
  type Executor,
  rarityUp,
  resolveCardAssets,
  resolveCardMeta,
  resolveCardNoms,
  TicketDrawBatch,
  weightedCategory,
  weightedRarity,
} from './draw';
import { recordCardRarityQuest, recordQuestEvent } from './quests';
import { qualifyReferral } from './referral';
import {
  createRng,
  createSeed,
  deriveRng,
  pickIndex,
  RNG_VERSION,
  type Rng,
  secureRng,
  shuffle,
} from './rng';
import { evaluateCadastre, hasPerseverance, isVendredi13, unlockSecrets } from './secrets';

export interface TicketCardRef {
  /** Un ticket ne tire jamais de `MONUMENT`. */
  category: Category;
  ref_code: string;
  rarity: Rarity;
}

export type TicketCell =
  | { kind: 'CARD'; card: TicketCardRef }
  | { kind: 'TREASURE'; card: TicketCardRef }
  | { kind: 'TWIN'; card: TicketCardRef }
  | { kind: 'STATION' }
  | { kind: 'BELVEDERE' }
  | { kind: 'RENOVATION' };

export type CellKind = TicketCell['kind'];

export interface MaskedCard {
  category: Category;
  refCode: string;
  rarity: Rarity;
  score: number;
  nom: string;
  blasonUrl: string | null;
  blasonCredit: string | null;
}

export interface MaskedCell {
  index: number;
  revealed: boolean;
  distance: number | null;
  kind: CellKind | null;
  nom: string | null;
  card: MaskedCard | null;
}

export interface MaskedTicket {
  id: string;
  status: TicketStatus;
  scrapesRemaining: number;
  renovationPending: boolean;
  createdAt: string;
  expiresAt: string | null;
  cells: MaskedCell[];
  treasureFound: boolean;
  /** Index de la Pépite dans la grille, exposé uniquement au bilan d'un ticket EXHAUSTED. */
  treasureIndex: number | null;
}

export type ScratchEffect =
  | 'CARD_ADDED'
  | 'SCRAPES_ADDED'
  | 'ADJACENT_REVEALED'
  | 'RENOVATION_APPLIED'
  | 'RENOVATION_PENDING'
  | 'TREASURE_FOUND'
  | 'TICKET_EXHAUSTED';

export interface TicketSummary {
  id: string;
  status: TicketStatus;
  scrapes_remaining: number;
  renovation_pending: boolean;
  created_at: Date;
  expires_at: Date | null;
}

export interface RevealInfo {
  distance: number;
  card: MaskedCard | null;
}

const CARD_CATEGORIES: Category[] = ['COMMUNE', 'RUE'];
/** Catégories offertes par le kit du premier ticket de la découverte invité. */
const DISCOVERY_KIT_CATEGORIES: readonly Category[] = ['REGION', 'DEPARTEMENT', 'COMMUNE', 'RUE'];
const NORMAL_CARD_CELL_COUNT = 10;
const DISCOVERY_KIT_CARD_CELL_COUNT = 6;

/** Vrai si la grille porte le kit de la découverte : une CARD de chaque catégorie. */
function hasDiscoveryKit(grid: TicketCell[]): boolean {
  const required = new Set<Category>(DISCOVERY_KIT_CATEGORIES);
  for (const cell of grid) {
    if (cell.kind === 'CARD') required.delete(cell.card.category);
  }
  return required.size === 0;
}

/**
 * Nombre de cases pré-révélées à la création, avant tout grattage du joueur :
 * zéro pour le kit de la découverte, une pour un ticket au régime normal.
 */
export function initialRevealCount(grid: TicketCell[]): number {
  return hasDiscoveryKit(grid) ? 0 : 1;
}

/**
 * Vrai si `revealed` ne contient que les cases pré-révélées à la création du
 * ticket. Le kit historique (antérieur à E38) pré-révélait ses quatre cases
 * CARD, une par catégorie du kit ; le kit de la découverte n'en pré-révèle
 * aucune et le régime normal une seule.
 */
export function isInitialRevealSet(grid: TicketCell[], revealed: ReadonlySet<number>): boolean {
  if (revealed.size <= initialRevealCount(grid)) {
    return true;
  }
  // Ancien kit pré-révélé : exactement une CARD de chaque catégorie du kit.
  if (!hasDiscoveryKit(grid) || revealed.size !== DISCOVERY_KIT_CATEGORIES.length) {
    return false;
  }
  const categories = new Set<Category>();
  for (const index of revealed) {
    const cell = grid[index];
    if (cell?.kind !== 'CARD' || !DISCOVERY_KIT_CATEGORIES.includes(cell.card.category)) {
      return false;
    }
    categories.add(cell.card.category);
  }
  return categories.size === DISCOVERY_KIT_CATEGORIES.length;
}

/** Distance de pas entre deux indices d'une grille 4×4. */
export function pasDistance(a: number, b: number): number {
  return Math.abs(Math.floor(a / 4) - Math.floor(b / 4)) + Math.abs((a % 4) - (b % 4));
}

const CELL_KINDS: readonly string[] = [
  'CARD',
  'TREASURE',
  'TWIN',
  'STATION',
  'BELVEDERE',
  'RENOVATION',
];

function hasCardRef(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const card = value as Record<string, unknown>;
  return (
    typeof card.category === 'string' &&
    typeof card.ref_code === 'string' &&
    typeof card.rarity === 'string'
  );
}

/**
 * Valide la grille stockée (anti-corruption) : 16 cases, `kind` connu et, pour
 * les cases porteuses d'une carte, un `card` complet. Les cases STATION,
 * BELVEDERE et RENOVATION n'ont pas de carte — une éventuelle `card` résiduelle
 * sur une grille RENOVATION antérieure est tolérée et ignorée. Retourne `[]`
 * quand la grille est absente ou n'a pas la bonne taille (masquage), mais lève
 * `TICKET_CORRUPTED` si son contenu est malformé.
 */
export function parseGrid(value: unknown): TicketCell[] {
  if (!Array.isArray(value) || value.length !== 16) {
    return [];
  }
  for (const cell of value) {
    if (typeof cell !== 'object' || cell === null) {
      throw new HttpError(503, 'TICKET_CORRUPTED', 'Ticket illisible.');
    }
    const record = cell as Record<string, unknown>;
    const kind = record.kind;
    if (typeof kind !== 'string' || !CELL_KINDS.includes(kind)) {
      throw new HttpError(503, 'TICKET_CORRUPTED', 'Ticket illisible.');
    }
    const sansCarte = kind === 'STATION' || kind === 'BELVEDERE' || kind === 'RENOVATION';
    if (!sansCarte && !hasCardRef(record.card)) {
      throw new HttpError(503, 'TICKET_CORRUPTED', 'Ticket illisible.');
    }
  }
  // Une grille antérieure peut porter une carte résiduelle sur RENOVATION : on la
  // retire pour que la case ne l'expose plus.
  return value.map((cell) =>
    (cell as { kind: string }).kind === 'RENOVATION'
      ? ({ kind: 'RENOVATION' } as TicketCell)
      : (cell as TicketCell),
  );
}

/** Insère une carte possédée et renvoie son id. `kind` est posé ici et ne se réécrit jamais. */
export async function insertUserCard(
  exec: Executor,
  userId: string,
  card: TicketCardRef,
  score: number,
  kind: CardKind,
  options: { skipRewards?: boolean } = {},
): Promise<string> {
  const row = await exec
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: card.category,
      ref_code: card.ref_code,
      rarity: card.rarity,
      score,
      kind,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  if (!options.skipRewards) {
    await recordCardRarityQuest(exec, userId, card.rarity);
  }
  return row.id;
}

/** Marque EXPIRED tout ticket ACTIF dont la date d'expiration est dépassée. */
export async function expireStaleTicket(exec: Executor, userId: string): Promise<void> {
  await exec
    .updateTable('tickets')
    .set({ status: 'EXPIRED' })
    .where('user_id', '=', userId)
    .where('status', '=', 'ACTIVE')
    .where('expires_at', '<', new Date())
    .execute();
}

export function maskTicket(
  row: TicketSummary,
  grid: TicketCell[],
  reveals: Map<number, RevealInfo>,
): MaskedTicket {
  const cells: MaskedCell[] = [];
  let treasureFound = false;

  for (let i = 0; i < 16; i++) {
    const cell = grid[i];
    const reveal = reveals.get(i);
    if (cell && reveal) {
      cells.push({
        index: i,
        revealed: true,
        distance: reveal.distance,
        kind: cell.kind,
        nom: reveal.card?.nom ?? null,
        card: reveal.card,
      });
      if (cell.kind === 'TREASURE') {
        treasureFound = true;
      }
    } else {
      cells.push({ index: i, revealed: false, distance: null, kind: null, nom: null, card: null });
    }
  }

  // Les cases cachées restent masquées ; la position de la Pépite n'est révélée
  // que dans le bilan d'un ticket EXHAUSTED (jamais tant qu'il est ACTIVE).
  const treasurePosition = grid.findIndex((cell) => cell?.kind === 'TREASURE');

  return {
    id: row.id,
    status: row.status,
    scrapesRemaining: row.scrapes_remaining,
    renovationPending: row.renovation_pending,
    createdAt: row.created_at.toISOString(),
    expiresAt: row.expires_at ? row.expires_at.toISOString() : null,
    cells,
    treasureFound,
    treasureIndex: row.status === 'EXHAUSTED' && treasurePosition >= 0 ? treasurePosition : null,
  };
}

interface TicketCategoryRow {
  id: string;
  category: CardCategory;
  ref_code: string;
  rarity: Rarity | null;
  score: number | null;
}

/** Garde d'une carte de ticket : `MONUMENT` n'est jamais une carte grattée. */
function isTicketCategoryRow(row: TicketCategoryRow): row is Omit<
  TicketCategoryRow,
  'category' | 'rarity' | 'score'
> & {
  category: Category;
  rarity: Rarity;
  score: number;
} {
  return row.category !== 'MONUMENT' && row.rarity !== null && row.score !== null;
}

/** Charge un ticket masqué : seules les cases déjà révélées sont exposées. */
export async function loadMaskedTicket(
  exec: Executor,
  ticketId: string,
  userId: string,
): Promise<MaskedTicket> {
  const row = await exec
    .selectFrom('tickets')
    .select(['id', 'status', 'scrapes_remaining', 'renovation_pending', 'created_at', 'expires_at'])
    .where('id', '=', ticketId)
    .where('user_id', '=', userId)
    .executeTakeFirst();
  if (!row) {
    throw new HttpError(404, 'TICKET_NOT_FOUND', 'Ticket introuvable.');
  }

  // Anti-triche : `grid` est lue via une requête dédiée, et seuls les indices
  // déjà révélés en sont extraits (pour connaître le `kind` d'un panneau) ; la
  // ligne brute, `grid` et `treasure_index` ne remontent jamais vers le
  // gestionnaire ni dans la réponse. La position de la Pépite est dérivée de la
  // grille, et uniquement pour le bilan d'un ticket EXHAUSTED.
  const gridRow = await exec
    .selectFrom('tickets')
    .select(['grid'])
    .where('id', '=', ticketId)
    .executeTakeFirst();
  const grid = gridRow ? parseGrid(gridRow.grid) : [];

  const reveals = await exec
    .selectFrom('ticket_reveals')
    .select(['cell_index', 'distance', 'card_user_id'])
    .where('ticket_id', '=', ticketId)
    .execute();

  const cardIds = reveals.map((r) => r.card_user_id).filter((id): id is string => id !== null);
  const cardsById = new Map<
    string,
    { category: Category; ref_code: string; rarity: Rarity; score: number }
  >();
  if (cardIds.length > 0) {
    const cardRows = (
      await exec
        .selectFrom('user_cards')
        .select(['id', 'category', 'ref_code', 'rarity', 'score'])
        .where('id', 'in', cardIds)
        .execute()
    ).filter(isTicketCategoryRow);
    for (const c of cardRows) {
      cardsById.set(c.id, {
        category: c.category,
        ref_code: c.ref_code,
        rarity: c.rarity,
        score: c.score,
      });
    }
  }

  const noms = await resolveCardNoms(exec, [...cardsById.values()]);
  // Assets résolus une fois pour tout le lot : au plus trois requêtes, pas une par case.
  const assets = await resolveCardAssets(exec, [...cardsById.values()]);

  const revealsMap = new Map<number, RevealInfo>();
  for (const r of reveals) {
    let card: MaskedCard | null = null;
    const stored = r.card_user_id ? cardsById.get(r.card_user_id) : undefined;
    if (stored) {
      const asset = assets.get(cardNomKey(stored.category, stored.ref_code));
      card = {
        category: stored.category,
        refCode: stored.ref_code,
        rarity: stored.rarity,
        score: stored.score,
        nom: noms.get(cardNomKey(stored.category, stored.ref_code)) ?? '',
        blasonUrl: asset?.blasonUrl ?? null,
        blasonCredit: asset?.blasonCredit ?? null,
      };
    }
    revealsMap.set(r.cell_index, { distance: r.distance, card });
  }

  return maskTicket(row, grid, revealsMap);
}

interface OdonymeRef {
  id: string;
  rarete: Rarity;
}

interface CommuneRef {
  code_insee: string;
  rarete: Rarity;
}

async function odonymesOfCommune(exec: Executor, codeInsee: string): Promise<OdonymeRef[]> {
  return exec
    .selectFrom('commune_odonymes')
    .innerJoin('ref_odonymes', 'ref_odonymes.id', 'commune_odonymes.odonyme_id')
    .select(['ref_odonymes.id', 'ref_odonymes.rarete'])
    .where('commune_odonymes.code_insee', '=', codeInsee)
    .where('ref_odonymes.rarete', 'in', TWIN_RARITIES)
    .distinct()
    .execute();
}

async function odonymesOfDepartement(
  exec: Executor,
  codeDepartement: string,
): Promise<OdonymeRef[]> {
  return exec
    .selectFrom('ref_communes')
    .innerJoin('commune_odonymes', 'commune_odonymes.code_insee', 'ref_communes.code_insee')
    .innerJoin('ref_odonymes', 'ref_odonymes.id', 'commune_odonymes.odonyme_id')
    .select(['ref_odonymes.id', 'ref_odonymes.rarete'])
    .where('ref_communes.code_departement', '=', codeDepartement)
    .where('ref_odonymes.rarete', 'in', TWIN_RARITIES)
    .distinct()
    .execute();
}

async function communesWithOdonyme(exec: Executor, odonymeId: string): Promise<CommuneRef[]> {
  return exec
    .selectFrom('commune_odonymes')
    .innerJoin('ref_communes', 'ref_communes.code_insee', 'commune_odonymes.code_insee')
    .select(['ref_communes.code_insee', 'ref_communes.rarete'])
    .where('commune_odonymes.odonyme_id', '=', odonymeId)
    .where('ref_communes.rarete', 'in', TWIN_RARITIES)
    .execute();
}

async function communesOfDepartement(
  exec: Executor,
  codeDepartement: string,
): Promise<CommuneRef[]> {
  return exec
    .selectFrom('ref_communes')
    .select(['code_insee', 'rarete'])
    .where('code_departement', '=', codeDepartement)
    .where('rarete', 'in', TWIN_RARITIES)
    .execute();
}

async function communesOfRegion(exec: Executor, codeRegion: string): Promise<CommuneRef[]> {
  return exec
    .selectFrom('ref_communes')
    .select(['code_insee', 'rarete'])
    .where('code_region', '=', codeRegion)
    .where('rarete', 'in', TWIN_RARITIES)
    .execute();
}

async function odonymesOfRegion(exec: Executor, codeRegion: string): Promise<OdonymeRef[]> {
  return exec
    .selectFrom('ref_communes')
    .innerJoin('commune_odonymes', 'commune_odonymes.code_insee', 'ref_communes.code_insee')
    .innerJoin('ref_odonymes', 'ref_odonymes.id', 'commune_odonymes.odonyme_id')
    .select(['ref_odonymes.id', 'ref_odonymes.rarete'])
    .where('ref_communes.code_region', '=', codeRegion)
    .where('ref_odonymes.rarete', 'in', TWIN_RARITIES)
    .distinct()
    .execute();
}

async function nationalOdonymes(exec: Executor): Promise<OdonymeRef[]> {
  return exec
    .selectFrom('ref_odonymes')
    .select(['id', 'rarete'])
    .where('rarete', 'in', TWIN_RARITIES)
    .orderBy('id')
    .execute();
}

async function nationalCommunes(exec: Executor): Promise<CommuneRef[]> {
  return exec
    .selectFrom('ref_communes')
    .select(['code_insee', 'rarete'])
    .where('rarete', 'in', TWIN_RARITIES)
    .orderBy('code_insee')
    .execute();
}

/** Collecteur des candidats jumelés, dédupliqué par clé `CATEGORIE:ref`. */
interface TwinCollector {
  candidates: TicketCardRef[];
  seen: Set<string>;
}

function addCommuneCandidates(collector: TwinCollector, list: CommuneRef[]): void {
  for (const c of list) {
    const key = `COMMUNE:${c.code_insee}`;
    if (!collector.seen.has(key)) {
      collector.seen.add(key);
      collector.candidates.push({ category: 'COMMUNE', ref_code: c.code_insee, rarity: c.rarete });
    }
  }
}

function addOdonymeCandidates(collector: TwinCollector, list: OdonymeRef[]): void {
  for (const o of list) {
    const key = `RUE:${o.id}`;
    if (!collector.seen.has(key)) {
      collector.seen.add(key);
      collector.candidates.push({ category: 'RUE', ref_code: o.id, rarity: o.rarete });
    }
  }
}

/** Jumelés autour d'une commune : ses rues, puis celles de son département et de sa région. */
async function twinsAroundCommune(
  exec: Executor,
  ref: string,
  collector: TwinCollector,
): Promise<void> {
  addOdonymeCandidates(collector, await odonymesOfCommune(exec, ref));
  const commune = await exec
    .selectFrom('ref_communes')
    .select(['code_departement', 'code_region'])
    .where('code_insee', '=', ref)
    .executeTakeFirst();
  if (commune) {
    addOdonymeCandidates(collector, await odonymesOfDepartement(exec, commune.code_departement));
    addOdonymeCandidates(collector, await odonymesOfRegion(exec, commune.code_region));
  }
}

/** Jumelés autour d'une rue : ses communes, puis celles de son premier département. */
async function twinsAroundRue(
  exec: Executor,
  ref: string,
  collector: TwinCollector,
): Promise<void> {
  addCommuneCandidates(collector, await communesWithOdonyme(exec, ref));
  const first = await exec
    .selectFrom('commune_odonymes')
    .innerJoin('ref_communes', 'ref_communes.code_insee', 'commune_odonymes.code_insee')
    .select('ref_communes.code_departement')
    .where('commune_odonymes.odonyme_id', '=', ref)
    .orderBy('ref_communes.code_insee')
    .limit(1)
    .executeTakeFirst();
  if (first) {
    addCommuneCandidates(collector, await communesOfDepartement(exec, first.code_departement));
  }
}

/** Jumelés autour d'un département : communes puis rues, département et région. */
async function twinsAroundDepartement(
  exec: Executor,
  ref: string,
  collector: TwinCollector,
): Promise<void> {
  const dept = await exec
    .selectFrom('ref_departements')
    .select('code_region')
    .where('code', '=', ref)
    .executeTakeFirst();
  addCommuneCandidates(collector, await communesOfDepartement(exec, ref));
  if (dept) {
    addCommuneCandidates(collector, await communesOfRegion(exec, dept.code_region));
  }
  addOdonymeCandidates(collector, await odonymesOfDepartement(exec, ref));
  if (dept) {
    addOdonymeCandidates(collector, await odonymesOfRegion(exec, dept.code_region));
  }
}

/** Département de la région, sinon n'importe quel département. */
async function pickDepartmentOfRegion(
  exec: Executor,
  ref: string,
  rng: Rng,
): Promise<string | undefined> {
  const deptRows = await exec
    .selectFrom('ref_departements')
    .select('code')
    .where('code_region', '=', ref)
    .orderBy('code')
    .execute();
  const deptCode = shuffle(
    deptRows.map((d) => d.code),
    rng,
  )[0];
  if (deptCode) {
    return deptCode;
  }
  const anyDept = await exec
    .selectFrom('ref_departements')
    .select('code')
    .orderBy('code')
    .execute();
  return shuffle(
    anyDept.map((d) => d.code),
    rng,
  )[0];
}

/** Jumelés autour d'une région : un département tiré, puis ses communes. */
async function twinsAroundRegion(
  exec: Executor,
  ref: string,
  rng: Rng,
  collector: TwinCollector,
): Promise<void> {
  const deptCode = await pickDepartmentOfRegion(exec, ref, rng);
  if (deptCode) {
    collector.candidates.push({
      category: 'DEPARTEMENT',
      ref_code: deptCode,
      rarity: weightedRarity(rng, TWIN_RARITIES),
    });
  }
  addCommuneCandidates(collector, await communesOfRegion(exec, ref));
}

/** Répartit la Pépite vers le collecteur géographique de sa catégorie. */
async function collectGeographicTwins(
  exec: Executor,
  treasure: DrawnCard,
  rng: Rng,
  collector: TwinCollector,
): Promise<void> {
  const ref = treasure.card.ref_code;
  switch (treasure.card.category) {
    case 'COMMUNE':
      await twinsAroundCommune(exec, ref, collector);
      return;
    case 'RUE':
      await twinsAroundRue(exec, ref, collector);
      return;
    case 'DEPARTEMENT':
      await twinsAroundDepartement(exec, ref, collector);
      return;
    case 'REGION':
      await twinsAroundRegion(exec, ref, rng, collector);
      return;
  }
}

/**
 * Filet de sécurité national : complète depuis un pool global quand les
 * candidats géographiques sont insuffisants.
 */
async function completeTwinsNationally(
  exec: Executor,
  rng: Rng,
  twins: TicketCardRef[],
): Promise<void> {
  const chosen = new Set(twins.map((t) => `${t.category}:${t.ref_code}`));
  const pool: TicketCardRef[] = [];
  for (const c of await nationalCommunes(exec)) {
    const key = `COMMUNE:${c.code_insee}`;
    if (!chosen.has(key)) {
      pool.push({ category: 'COMMUNE', ref_code: c.code_insee, rarity: c.rarete });
    }
  }
  for (const o of await nationalOdonymes(exec)) {
    const key = `RUE:${o.id}`;
    if (!chosen.has(key)) {
      pool.push({ category: 'RUE', ref_code: o.id, rarity: o.rarete });
    }
  }
  for (const p of shuffle(pool, rng)) {
    if (twins.length >= 2) break;
    twins.push(p);
  }
}

/** Deux cartes INHABITUELLE/RARE géographiquement liées à la Pépite. */
async function drawTwins(exec: Executor, treasure: DrawnCard, rng: Rng): Promise<TicketCardRef[]> {
  const collector: TwinCollector = { candidates: [], seen: new Set() };
  await collectGeographicTwins(exec, treasure, rng, collector);

  const twins = shuffle(collector.candidates, rng).slice(0, 2);

  if (twins.length < 2) {
    await completeTwinsNationally(exec, rng, twins);
  }

  if (twins.length < 2) {
    throw new HttpError(503, 'REFERENCE_DATA_MISSING', 'Données de référence indisponibles.');
  }
  return twins.slice(0, 2);
}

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

/** Entrée de pré-révélation calculée à la préparation, écrite à la persistance. */
export interface PreparedReveal {
  cellIndex: number;
  card: TicketCardRef;
  score: number;
  kind: CardKind;
  distance: number;
}

/** Ticket tiré et prêt à persister : aucune lecture référentielle sous verrou. */
export interface PreparedTicket {
  shuffled: TicketCell[];
  treasureIndex: number;
  /**
   * Pré-révélations retenues à la préparation : aucune pour le kit de la
   * découverte, une seule pour le régime normal.
   */
  reveals: PreparedReveal[];
  /**
   * Grille normale de secours (10 CARD COMMUNE/RUE, sans kit), utilisée avec sa
   * pré-révélation unique quand `persistTicket` constate sous verrou que
   * l'invité s'avère déjà avoir un ticket (course entre préparation et
   * transaction). Pour un ticket normal, elle pointe sur la grille principale.
   */
  fallbackShuffled: TicketCell[];
  fallbackTreasureIndex: number;
  fallbackReveals: PreparedReveal[];
  /** Seed/rng_version de la grille de secours, persistées seulement si le repli s'applique. */
  fallbackSeed: string | null;
  fallbackRngVersion: typeof RNG_VERSION | null;
  /** Vrai si la préparation a tiré le kit du premier ticket de la découverte ; revérifié sous verrou. */
  isFirstDiscoveryTicket: boolean;
  seed: string | null;
  rngVersion: typeof RNG_VERSION | null;
  expiresAt: Date | null;
  isGuest: boolean;
}

export interface GenerateTicketOptions {
  /**
   * RNG déterministe injecté par les specs uniquement. Sans `seed`, aucune seed
   * ni `rng_version` n'est persistée : la grille n'est alors pas rejouable.
   */
  rng?: Rng;
  /** Seed hexadécimale source de vérité : rejoue le tirage via `createRng(seed)`. */
  seed?: string;
  expiresAt?: Date | null;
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
export interface ScratchRun {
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

/**
 * Rafraîchit la dernière activité d'un invité (et crée sa ligne au besoin).
 * Défini ici pour que le grattage d'un ticket invité n'importe pas le service
 * de découverte, qui dépend déjà de ce module.
 */
export async function touchGuestState(
  exec: Executor,
  userId: string,
  now: Date = new Date(),
): Promise<{ ticketsCreated: number }> {
  const row = await exec
    .insertInto('guest_discovery_state')
    .values({ user_id: userId, created_at: now, last_seen_at: now })
    .onConflict((oc) => oc.column('user_id').doUpdateSet({ last_seen_at: now }))
    .returning('tickets_created')
    .executeTakeFirstOrThrow();
  return { ticketsCreated: row.tickets_created };
}

/**
 * Ticket actif du joueur, expirations balayées au passage. Rend `null` quand
 * aucun ticket n'est en cours.
 */
export async function loadCurrentTicket(userId: string): Promise<MaskedTicket | null> {
  await expireStaleTicket(db, userId);

  const row = await db
    .selectFrom('tickets')
    .select('id')
    .where('user_id', '=', userId)
    .where('status', '=', 'ACTIVE')
    .orderBy('created_at', 'desc')
    .executeTakeFirst();
  if (!row) return null;

  return loadMaskedTicket(db, row.id, userId);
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

/**
 * Grattage d'une case : la transaction fait avancer le ticket case par case et
 * rend la grille masquée, les révélations et le journal d'effets.
 */
export async function scratchTicket(
  userId: string,
  ticketId: string,
  cellIndex: number,
  isGuest: boolean,
): Promise<{
  ticket: MaskedTicket;
  revealed: MaskedCell[];
  effects: ScratchEffect[];
}> {
  const revealed: MaskedCell[] = [];
  const effects: ScratchEffect[] = [];

  await db.transaction().execute(async (trx) => {
    const row = await lockScratchableTicket(trx, ticketId, userId);
    await assertCellNotRevealed(trx, row.id, cellIndex);

    // L'aléa du grattage (voisin du Belvédère) dérive de la seed persistée
    // et de l'index gratté : rejouer le même grattage choisit le même
    // voisin. Les tickets antérieurs à la migration 0045 (seed null)
    // retombent sur le CSPRNG.
    const rng = row.seed ? deriveRng(row.seed, cellIndex) : secureRng;

    const grid = parseGrid(row.grid);
    const cell = grid[cellIndex];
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
    const firstScratch = row.scrapes_remaining === 4 && isInitialRevealSet(grid, run.revealedSet);

    await revealCell(run, cellIndex, cell, true, rng);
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

  const ticket = await loadMaskedTicket(db, ticketId, userId);
  return { ticket, revealed, effects };
}

/**
 * Réapplique le marquage `EXPIRED` d'un ticket dont la transaction de
 * grattage a été annulée par la sortie en erreur.
 */
export async function expireActiveTicket(ticketId: string, userId: string): Promise<void> {
  await db
    .updateTable('tickets')
    .set({ status: 'EXPIRED' })
    .where('id', '=', ticketId)
    .where('user_id', '=', userId)
    .where('status', '=', 'ACTIVE')
    .execute();
}
