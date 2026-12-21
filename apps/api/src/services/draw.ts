import type { CardCategory, CardKind, Database, Rarity } from '@hexamap/db';
import {
  CATEGORY,
  CATEGORY_WEIGHTS,
  type Category,
  departementPopulationBonus,
  editionScore,
  RARITY,
  RARITY_WEIGHTS,
  renovationBonus,
} from '@hexamap/shared';
import { type Kysely, type RawBuilder, sql, type Transaction } from 'kysely';
import { HttpError } from '../lib/http-error';
import { pickWeighted, type Rng } from './rng';

/** Contexte d'exécution accepté par les services : instance Kysely ou transaction. */
export type Executor = Kysely<Database> | Transaction<Database>;

export interface DrawnCard {
  /** Un tirage ne produit jamais que l'une des quatre catégories de jeu. */
  card: { category: Category; ref_code: string; rarity: Rarity };
  nom: string;
  score: number;
  /** 0 pour COMMUNE/RUE et REGION ; bonus de population pour DEPARTEMENT. */
  editionBonus: number;
}

export interface CardMeta {
  nom: string;
  score: number;
  editionBonus: number;
  /** Origine du score, posée à l'insertion : `RENOVATED` quand la rareté tirée dépasse celle du lieu. */
  kind: CardKind;
  blasonUrl: string | null;
  blasonCredit: string | null;
}

function referenceMissing(): HttpError {
  return new HttpError(503, 'REFERENCE_DATA_MISSING', 'Données de référence indisponibles.');
}

/** Compteur de lignes d'un bucket de tirage pour une rareté donnée. */
export interface BucketCount {
  bucket: number;
  count: number;
}

/**
 * Projette un offset global dans une rareté vers son bucket et l'offset local
 * du bucket. Les buckets sont parcourus par numéro croissant (copie triée : une
 * entrée désordonnée ou vide reste sans effet) ; le parcours bucket-major est
 * une bijection des offsets, donc la distribution marginale reste uniforme sur
 * toutes les lignes du palier.
 *
 * Utilitaire conservé et couvert par les specs, mais le tirage par lots ne
 * s'en sert plus : pour rejouer à l'identique les seeds `hmac-sha256-drbg-v1`,
 * il doit conserver l'ordre global historique `code_insee|id` (voir
 * `TicketDrawBatch`).
 */
export function locateBucketOffset(
  buckets: readonly BucketCount[],
  offset: number,
): { bucket: number; offset: number } {
  if (!Number.isInteger(offset) || offset < 0) {
    throw new RangeError(`locateBucketOffset : offset invalide « ${offset} ».`);
  }
  const sorted = [...buckets]
    .filter((entry) => {
      if (!Number.isInteger(entry.count) || entry.count < 0) {
        throw new RangeError(`locateBucketOffset : compteur invalide « ${entry.count} ».`);
      }
      return entry.count > 0;
    })
    .sort((a, b) => a.bucket - b.bucket);
  let remaining = offset;
  for (const entry of sorted) {
    if (remaining < entry.count) {
      return { bucket: entry.bucket, offset: remaining };
    }
    remaining -= entry.count;
  }
  throw new RangeError(`locateBucketOffset : offset ${offset} hors bornes.`);
}

interface RegionPoolRow {
  code: string;
  nom: string;
}

interface DepartementPoolRow {
  code: string;
  nom: string;
  population: number;
  code_region: string;
}

interface FetchedReferenceRow {
  slot: number;
  ref_code: string;
  nom: string;
  score_base: number;
  rarete: Rarity;
}

/**
 * Réservation d'un tirage dans un `TicketDrawBatch`. `card` est renseignée
 * immédiatement pour REGION/DEPARTEMENT (pool en mémoire) et à la résolution
 * pour COMMUNE/RUE (récupération groupée par lot). `offset` est l'offset
 * global dans le palier de rareté, dans l'ordre historique `code_insee|id`.
 */
export class DrawReservation {
  card: DrawnCard | null = null;

  constructor(
    readonly category: CardCategory,
    readonly rarity: Rarity,
    readonly slot: number,
    readonly offset: number | null,
  ) {}
}

function fetchedDrawnCard(category: 'COMMUNE' | 'RUE', row: FetchedReferenceRow): DrawnCard {
  if (category === 'COMMUNE') {
    return {
      card: { category: 'COMMUNE', ref_code: row.ref_code, rarity: row.rarete },
      nom: row.nom,
      score: row.score_base,
      editionBonus: 0,
    };
  }
  return {
    card: { category: 'RUE', ref_code: row.ref_code, rarity: row.rarete },
    nom: row.nom,
    score: row.score_base,
    editionBonus: 0,
  };
}

/**
 * Tirage d'un ticket par lots : précharge paresseusement les petits pools
 * (régions, départements) et les compteurs par rareté, consomme le RNG dans
 * l'ordre exact de `drawCard` sans requête par carte, puis récupère les lignes
 * COMMUNE/RUE en une requête `UNION ALL` par table.
 *
 * Compatibilité de rejeu (`RNG_VERSION = 'hmac-sha256-drbg-v1'`) : l'ancien
 * tirage COMMUNE/RUE parcourait un palier dans l'ordre global `code_insee` (ou
 * `id` pour les rues), pas bucket par bucket. Un parcours bucket-major change
 * la carte associée à un même offset RNG et casserait le rejeu des seeds v1
 * déjà persistées. On conserve donc strictement l'ordre global historique :
 * les compteurs servent uniquement au total du palier, et la sous-requête
 * groupée sélectionne `where rarete = tier order by code_insee|id offset N`.
 * Le nombre de requêtes SQL reste borné (un comptage par table + un `UNION ALL`
 * par table), et les index `(rarete, code_insee)` / `(rarete, id)` de la
 * migration 0048 servent à la fois le tri des sous-requêtes et le préfixe
 * `rarete` des compteurs `group by rarete`.
 */
export class TicketDrawBatch {
  private regions: RegionPoolRow[] | null = null;
  private departements: DepartementPoolRow[] | null = null;
  private communeCounts: Map<Rarity, number> | null = null;
  private odonymeCounts: Map<Rarity, number> | null = null;
  private readonly pending: DrawReservation[] = [];
  private nextSlot = 0;

  constructor(private readonly exec: Executor) {}

  private async loadRegions(): Promise<RegionPoolRow[]> {
    if (this.regions === null) {
      this.regions = await this.exec
        .selectFrom('ref_regions')
        .select(['code', 'nom'])
        .orderBy('code')
        .execute();
    }
    return this.regions;
  }

  private async loadDepartements(): Promise<DepartementPoolRow[]> {
    if (this.departements === null) {
      this.departements = await this.exec
        .selectFrom('ref_departements')
        .select(['code', 'nom', 'population', 'code_region'])
        .orderBy('code')
        .execute();
    }
    return this.departements;
  }

  private async loadCommuneCounts(): Promise<Map<Rarity, number>> {
    if (this.communeCounts === null) {
      const rows = await this.exec
        .selectFrom('ref_communes')
        .select('rarete')
        .select(this.exec.fn.countAll().as('total'))
        .groupBy('rarete')
        .execute();
      const counts = new Map<Rarity, number>();
      for (const row of rows) {
        counts.set(row.rarete, Number(row.total));
      }
      this.communeCounts = counts;
    }
    return this.communeCounts;
  }

  private async loadOdonymeCounts(): Promise<Map<Rarity, number>> {
    if (this.odonymeCounts === null) {
      const rows = await this.exec
        .selectFrom('ref_odonymes')
        .select('rarete')
        .select(this.exec.fn.countAll().as('total'))
        .groupBy('rarete')
        .execute();
      const counts = new Map<Rarity, number>();
      for (const row of rows) {
        counts.set(row.rarete, Number(row.total));
      }
      this.odonymeCounts = counts;
    }
    return this.odonymeCounts;
  }

  private async reserveRegion(rarity: Rarity, rng: Rng): Promise<DrawReservation> {
    const pool = await this.loadRegions();
    if (pool.length === 0) {
      throw referenceMissing();
    }
    const offset = Math.min(Math.floor(rng() * pool.length), pool.length - 1);
    const row = pool[offset];
    if (!row) {
      throw referenceMissing();
    }
    const reservation = new DrawReservation('REGION', rarity, -1, null);
    reservation.card = {
      card: { category: 'REGION', ref_code: row.code, rarity },
      nom: row.nom,
      score: editionScore(rarity),
      editionBonus: 0,
    };
    return reservation;
  }

  private async reserveDepartement(rarity: Rarity, rng: Rng): Promise<DrawReservation> {
    const pool = await this.loadDepartements();
    if (pool.length === 0) {
      throw referenceMissing();
    }
    const offset = Math.min(Math.floor(rng() * pool.length), pool.length - 1);
    const row = pool[offset];
    if (!row) {
      throw referenceMissing();
    }
    const bonus = departementPopulationBonus(row.population);
    const reservation = new DrawReservation('DEPARTEMENT', rarity, -1, null);
    reservation.card = {
      card: { category: 'DEPARTEMENT', ref_code: row.code, rarity },
      nom: row.nom,
      score: editionScore(rarity) + bonus,
      editionBonus: bonus,
    };
    return reservation;
  }

  private async reserveReference(
    category: 'COMMUNE' | 'RUE',
    rarity: Rarity,
    rng: Rng,
  ): Promise<DrawReservation> {
    const counts =
      category === 'COMMUNE' ? await this.loadCommuneCounts() : await this.loadOdonymeCounts();
    for (const tier of fallbackRarities(rarity)) {
      const total = counts.get(tier) ?? 0;
      if (total === 0) {
        continue;
      }
      const offset = Math.min(Math.floor(rng() * total), total - 1);
      const reservation = new DrawReservation(category, tier, this.nextSlot++, offset);
      this.pending.push(reservation);
      return reservation;
    }
    throw referenceMissing();
  }

  /** Consomme le RNG comme `drawCard` et réserve la carte (sans fetch pour COMMUNE/RUE). */
  async reserve(
    category: CardCategory,
    rarity: Rarity | undefined,
    rng: Rng,
  ): Promise<DrawReservation> {
    switch (category) {
      case 'REGION':
        return this.reserveRegion(rarity ?? weightedRarity(rng), rng);
      case 'DEPARTEMENT':
        return this.reserveDepartement(rarity ?? weightedRarity(rng), rng);
      case 'COMMUNE':
        return this.reserveReference('COMMUNE', rarity ?? weightedRarity(rng), rng);
      case 'RUE':
        return this.reserveReference('RUE', rarity ?? weightedRarity(rng), rng);
      case 'MONUMENT':
        throw new HttpError(
          422,
          'MONUMENT_NOT_DRAWABLE',
          'Un monument ne peut pas être tiré par un ticket.',
        );
    }
  }

  private referencePart(
    reservation: DrawReservation,
    category: 'COMMUNE' | 'RUE',
  ): RawBuilder<FetchedReferenceRow> | null {
    const offset = reservation.offset;
    if (offset === null) return null;
    // Ordre global historique (et non bucket-major) : une seed v1 doit rejouer
    // exactement la même ligne pour le même offset. Ne pas filtrer sur
    // `draw_bucket` ici, sous peine de casser le rejeu des tickets existants.
    if (category === 'COMMUNE') {
      return sql<FetchedReferenceRow>`
        (select ${reservation.slot}::int as slot, code_insee as ref_code, nom, score_base, rarete
         from ref_communes
         where rarete = ${reservation.rarity}
         order by code_insee
         offset ${offset}::int limit 1)`;
    }
    return sql<FetchedReferenceRow>`
      (select ${reservation.slot}::int as slot, id::text as ref_code, nom_affichage as nom,
              score_base, rarete
       from ref_odonymes
       where rarete = ${reservation.rarity}
       order by id
       offset ${offset}::int limit 1)`;
  }

  private async fetchReferenceRows(
    reservations: readonly DrawReservation[],
    category: 'COMMUNE' | 'RUE',
  ): Promise<void> {
    if (reservations.length === 0) return;
    const parts: RawBuilder<FetchedReferenceRow>[] = [];
    for (const reservation of reservations) {
      const part = this.referencePart(reservation, category);
      if (part) parts.push(part);
    }
    const first = parts[0];
    if (!first) return;
    let query: RawBuilder<FetchedReferenceRow> = first;
    for (let index = 1; index < parts.length; index++) {
      const part = parts[index];
      if (part) query = sql<FetchedReferenceRow>`${query} union all ${part}`;
    }
    const result = await query.execute(this.exec);
    const rowsBySlot = new Map<number, FetchedReferenceRow>();
    for (const row of result.rows) {
      rowsBySlot.set(row.slot, row);
    }
    for (const reservation of reservations) {
      const row = rowsBySlot.get(reservation.slot);
      if (!row) {
        throw referenceMissing();
      }
      reservation.card = fetchedDrawnCard(category, row);
    }
  }

  /** Résout immédiatement une réservation (chemin du trésor, avant `drawTwins`). */
  async resolve(reservation: DrawReservation): Promise<DrawnCard> {
    if (reservation.card) {
      return reservation.card;
    }
    if (reservation.category !== 'COMMUNE' && reservation.category !== 'RUE') {
      throw referenceMissing();
    }
    await this.fetchReferenceRows([reservation], reservation.category);
    if (!reservation.card) {
      throw referenceMissing();
    }
    return reservation.card;
  }

  /** Résout en lots toutes les réservations en attente (une requête par table au plus). */
  async flush(): Promise<void> {
    const unresolved = this.pending.filter((reservation) => reservation.card === null);
    const communes = unresolved.filter((reservation) => reservation.category === 'COMMUNE');
    const rues = unresolved.filter((reservation) => reservation.category === 'RUE');
    await this.fetchReferenceRows(communes, 'COMMUNE');
    await this.fetchReferenceRows(rues, 'RUE');
  }
}

/** Palier supérieur (plafonné à MYTHIQUE). */
export function rarityUp(r: Rarity): Rarity {
  const index = RARITY.indexOf(r);
  return RARITY[Math.min(index + 1, RARITY.length - 1)] ?? 'MYTHIQUE';
}

/** Rareté pondérée sur `allowed` (défaut : toutes), poids renormalisés. */
export function weightedRarity(rng: Rng, allowed?: readonly Rarity[]): Rarity {
  const pool = allowed ?? [...RARITY];
  return pickWeighted(
    pool.map((r) => ({ value: r, weight: RARITY_WEIGHTS[r] })),
    rng,
  );
}

/** Catégorie pondérée sur `allowed` (défaut : toutes), poids renormalisés. */
export function weightedCategory(rng: Rng, allowed?: Category[]): Category {
  const pool = allowed ?? [...CATEGORY];
  return pickWeighted(
    pool.map((c) => ({ value: c, weight: CATEGORY_WEIGHTS[c] })),
    rng,
  );
}

/** Palier demandé d'abord, puis les voisins par distance croissante (palier plus bas prioritaire). */
export function fallbackRarities(requested: Rarity): Rarity[] {
  const index = RARITY.indexOf(requested);
  const order: Rarity[] = [];
  for (let distance = 0; distance < RARITY.length; distance++) {
    const lower = RARITY[index - distance];
    const upper = RARITY[index + distance];
    if (distance === 0) {
      if (lower) order.push(lower);
      continue;
    }
    if (lower) order.push(lower);
    if (upper) order.push(upper);
  }
  return order;
}

async function drawRegion(exec: Executor, rarity: Rarity, rng: Rng): Promise<DrawnCard> {
  const countRow = await exec
    .selectFrom('ref_regions')
    .select(exec.fn.countAll().as('total'))
    .executeTakeFirstOrThrow();
  const total = Number(countRow.total);
  if (total === 0) {
    throw referenceMissing();
  }
  const offset = Math.min(Math.floor(rng() * total), total - 1);
  const row = await exec
    .selectFrom('ref_regions')
    .select(['code', 'nom'])
    .orderBy('code')
    .offset(offset)
    .limit(1)
    .executeTakeFirst();
  if (!row) {
    throw referenceMissing();
  }
  return {
    card: { category: 'REGION', ref_code: row.code, rarity },
    nom: row.nom,
    score: editionScore(rarity),
    editionBonus: 0,
  };
}

async function drawDepartement(exec: Executor, rarity: Rarity, rng: Rng): Promise<DrawnCard> {
  const countRow = await exec
    .selectFrom('ref_departements')
    .select(exec.fn.countAll().as('total'))
    .executeTakeFirstOrThrow();
  const total = Number(countRow.total);
  if (total === 0) {
    throw referenceMissing();
  }
  const offset = Math.min(Math.floor(rng() * total), total - 1);
  const row = await exec
    .selectFrom('ref_departements')
    .select(['code', 'nom', 'population'])
    .orderBy('code')
    .offset(offset)
    .limit(1)
    .executeTakeFirst();
  if (!row) {
    throw referenceMissing();
  }
  const bonus = departementPopulationBonus(row.population);
  return {
    card: { category: 'DEPARTEMENT', ref_code: row.code, rarity },
    nom: row.nom,
    score: editionScore(rarity) + bonus,
    editionBonus: bonus,
  };
}

// COMMUNE/RUE : la rareté intrinsèque et le `score_base` viennent du référentiel
// (une commune/rue possède une seule rareté intrinsèque). Un `rarityUp`
// ultérieur (panneau RENOVATION) élève le *libellé d'édition* ET le score : la
// carte rénovée vaut `score_base + différentiel du barème d'édition`
// (`renovationBonus`), sans plafond (Archi §2.4). Le bonus est appliqué dans
// `resolveCardMeta`, au moment de l'octroi, pas au tirage.
// Palier demandé vide : repli sur le palier voisin, la rareté retournée restant
// celle de la ligne référentielle (pour garder rareté et score_base cohérents).
async function drawCommune(exec: Executor, rarity: Rarity, rng: Rng): Promise<DrawnCard> {
  for (const tier of fallbackRarities(rarity)) {
    const countRow = await exec
      .selectFrom('ref_communes')
      .select(exec.fn.countAll().as('total'))
      .where('rarete', '=', tier)
      .executeTakeFirstOrThrow();
    const total = Number(countRow.total);
    if (total === 0) {
      continue;
    }
    const offset = Math.min(Math.floor(rng() * total), total - 1);
    const row = await exec
      .selectFrom('ref_communes')
      .select(['code_insee', 'nom', 'score_base', 'rarete'])
      .where('rarete', '=', tier)
      .orderBy('code_insee')
      .offset(offset)
      .limit(1)
      .executeTakeFirst();
    if (!row) {
      continue;
    }
    return {
      card: { category: 'COMMUNE', ref_code: row.code_insee, rarity: row.rarete },
      nom: row.nom,
      score: row.score_base,
      editionBonus: 0,
    };
  }
  throw referenceMissing();
}

async function drawRue(exec: Executor, rarity: Rarity, rng: Rng): Promise<DrawnCard> {
  for (const tier of fallbackRarities(rarity)) {
    const countRow = await exec
      .selectFrom('ref_odonymes')
      .select(exec.fn.countAll().as('total'))
      .where('rarete', '=', tier)
      .executeTakeFirstOrThrow();
    const total = Number(countRow.total);
    if (total === 0) {
      continue;
    }
    const offset = Math.min(Math.floor(rng() * total), total - 1);
    const row = await exec
      .selectFrom('ref_odonymes')
      .select(['id', 'nom_affichage', 'score_base', 'rarete'])
      .where('rarete', '=', tier)
      .orderBy('id')
      .offset(offset)
      .limit(1)
      .executeTakeFirst();
    if (!row) {
      continue;
    }
    return {
      card: { category: 'RUE', ref_code: row.id, rarity: row.rarete },
      nom: row.nom_affichage,
      score: row.score_base,
      editionBonus: 0,
    };
  }
  throw referenceMissing();
}

/**
 * Tire une carte d'une catégorie et d'une rareté (optionnelle : pondérée).
 * REGION/DEPARTEMENT : tirage uniforme, rareté d'édition.
 * COMMUNE/RUE : tirage uniforme dans le palier `rarete = rarity`.
 */
export async function drawCard(
  exec: Executor,
  category: CardCategory,
  rarity: Rarity | undefined,
  rng: Rng,
): Promise<DrawnCard> {
  switch (category) {
    case 'REGION':
      return drawRegion(exec, rarity ?? weightedRarity(rng), rng);
    case 'DEPARTEMENT':
      return drawDepartement(exec, rarity ?? weightedRarity(rng), rng);
    case 'COMMUNE':
      return drawCommune(exec, rarity ?? weightedRarity(rng), rng);
    case 'RUE':
      return drawRue(exec, rarity ?? weightedRarity(rng), rng);
    case 'MONUMENT':
      throw new HttpError(
        422,
        'MONUMENT_NOT_DRAWABLE',
        'Un monument ne peut pas être tiré par un ticket.',
      );
  }
}

/**
 * Résout les métadonnées (nom, score) d'une carte par clé primaire, pour une
 * rareté donnée. Utilisé lors de l'octroi depuis une case de grille, qui ne
 * stocke que `{ category, ref_code, rarity }`.
 */
export async function resolveCardMeta(
  exec: Executor,
  category: CardCategory,
  refCode: string,
  rarity: Rarity,
): Promise<CardMeta> {
  switch (category) {
    case 'REGION': {
      const row = await exec
        .selectFrom('ref_regions')
        .select(['nom', 'blason_url', 'contour_url', 'blason_credit'])
        .where('code', '=', refCode)
        .executeTakeFirst();
      if (!row) {
        throw referenceMissing();
      }
      return {
        nom: row.nom,
        score: editionScore(rarity),
        editionBonus: 0,
        kind: 'BASE',
        ...blasonOf(row),
      };
    }
    case 'DEPARTEMENT': {
      const row = await exec
        .selectFrom('ref_departements')
        .select(['nom', 'population', 'blason_url', 'contour_url', 'blason_credit'])
        .where('code', '=', refCode)
        .executeTakeFirst();
      if (!row) {
        throw referenceMissing();
      }
      const bonus = departementPopulationBonus(row.population);
      return {
        nom: row.nom,
        score: editionScore(rarity) + bonus,
        editionBonus: bonus,
        kind: 'BASE',
        ...blasonOf(row),
      };
    }
    case 'COMMUNE': {
      const row = await exec
        .selectFrom('ref_communes')
        .select(['nom', 'score_base', 'rarete', 'blason_url', 'contour_url', 'blason_credit'])
        .where('code_insee', '=', refCode)
        .executeTakeFirst();
      if (!row) {
        throw referenceMissing();
      }
      return {
        nom: row.nom,
        score: row.score_base + renovationBonus(row.rarete, rarity),
        editionBonus: 0,
        kind: renovationBonus(row.rarete, rarity) > 0 ? 'RENOVATED' : 'BASE',
        ...blasonOf(row),
      };
    }
    case 'RUE': {
      const row = await exec
        .selectFrom('ref_odonymes')
        .select(['nom_affichage', 'score_base', 'rarete'])
        .where('id', '=', refCode)
        .executeTakeFirst();
      if (!row) {
        throw referenceMissing();
      }
      // Une rue n'a pas de blason : `ref_odonymes` ne porte aucune colonne d'image.
      return {
        nom: row.nom_affichage,
        score: row.score_base + renovationBonus(row.rarete, rarity),
        editionBonus: 0,
        kind: renovationBonus(row.rarete, rarity) > 0 ? 'RENOVATED' : 'BASE',
        blasonUrl: null,
        blasonCredit: null,
      };
    }
    case 'MONUMENT': {
      const row = await exec
        .selectFrom('ref_monuments')
        .select(['nom'])
        .where('code', '=', refCode)
        .executeTakeFirst();
      if (!row) {
        throw referenceMissing();
      }
      // Un monument n'est jamais tiré par un ticket ni octroyé par une case :
      // ce cas est inatteignable. Le score neutre `0` n'est jamais écrit en
      // base ; un monument est une collection pure, sans rareté ni score.
      return {
        nom: row.nom,
        score: 0,
        editionBonus: 0,
        kind: 'BASE',
        blasonUrl: null,
        blasonCredit: null,
      };
    }
  }
}

export function cardNomKey(category: CardCategory, refCode: string): string {
  return `${category}:${refCode}`;
}

/** Un nom résolu, indexé par `category:ref_code`. */
type NomEntry = readonly [key: string, nom: string];

/** Les noms d'une catégorie, en une seule requête. */
async function nomsOfCategory(
  exec: Executor,
  category: CardCategory,
  refs: string[],
): Promise<NomEntry[]> {
  switch (category) {
    case 'REGION': {
      const rows = await exec
        .selectFrom('ref_regions')
        .select(['code', 'nom'])
        .where('code', 'in', refs)
        .execute();
      return rows.map((row) => [cardNomKey('REGION', row.code), row.nom] as const);
    }
    case 'DEPARTEMENT': {
      const rows = await exec
        .selectFrom('ref_departements')
        .select(['code', 'nom'])
        .where('code', 'in', refs)
        .execute();
      return rows.map((row) => [cardNomKey('DEPARTEMENT', row.code), row.nom] as const);
    }
    case 'COMMUNE': {
      const rows = await exec
        .selectFrom('ref_communes')
        .select(['code_insee', 'nom'])
        .where('code_insee', 'in', refs)
        .execute();
      return rows.map((row) => [cardNomKey('COMMUNE', row.code_insee), row.nom] as const);
    }
    case 'RUE': {
      const rows = await exec
        .selectFrom('ref_odonymes')
        .select(['id', 'nom_affichage'])
        .where('id', 'in', refs)
        .execute();
      return rows.map((row) => [cardNomKey('RUE', row.id), row.nom_affichage] as const);
    }
    case 'MONUMENT': {
      const rows = await exec
        .selectFrom('ref_monuments')
        .select(['code', 'nom'])
        .where('code', 'in', refs)
        .execute();
      return rows.map((row) => [cardNomKey('MONUMENT', row.code), row.nom] as const);
    }
  }
}

/**
 * Résout les noms d'une liste de cartes par lots groupés par catégorie
 * (au plus 4 requêtes). Retourne une map indexée par `category:ref_code`.
 */
export async function resolveCardNoms(
  exec: Executor,
  cards: ReadonlyArray<{ category: CardCategory; ref_code: string }>,
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const byCategory = new Map<CardCategory, string[]>();

  for (const card of cards) {
    const list = byCategory.get(card.category) ?? [];
    list.push(card.ref_code);
    byCategory.set(card.category, list);
  }

  for (const [category, refs] of byCategory) {
    for (const [key, nom] of await nomsOfCategory(exec, category, [...new Set(refs)])) {
      result.set(key, nom);
    }
  }

  return result;
}

/**
 * Codes postaux des seules cartes `COMMUNE` de la liste (une requête au plus).
 * Une région, un département, une rue ou un monument n'a pas de code postal de
 * carte : l'appelant rend `null` pour ces catégories, jamais une valeur inventée.
 */
export async function resolveCardPostalCodes(
  exec: Executor,
  cards: ReadonlyArray<{ category: CardCategory; ref_code: string }>,
): Promise<Map<string, string | null>> {
  const result = new Map<string, string | null>();
  const codes = [...new Set(cards.filter((c) => c.category === 'COMMUNE').map((c) => c.ref_code))];
  if (codes.length === 0) return result;

  const rows = await exec
    .selectFrom('ref_communes')
    .select(['code_insee', 'code_postal'])
    .where('code_insee', 'in', codes)
    .execute();

  for (const r of rows) {
    result.set(cardNomKey('COMMUNE', r.code_insee), r.code_postal);
  }
  return result;
}

/** Assets de blason résolus pour une carte. */
export interface CardAssets {
  blasonUrl: string | null;
  blasonCredit: string | null;
}

/**
 * Règle unique du repli visuel : le blason, sinon le contour géographique.
 * Toutes les lectures d'assets (cartes, marché, révélation) passent par ici.
 */
export function blasonOf(row: {
  blason_url: string | null;
  contour_url: string | null;
  blason_credit: string | null;
}): CardAssets {
  return {
    blasonUrl: row.blason_url ?? row.contour_url,
    blasonCredit: row.blason_credit,
  };
}

/**
 * Résout les assets de blason d'une liste de cartes par lots groupés par
 * catégorie (au plus 3 requêtes ; les rues n'ont pas de blason). Retourne une
 * map indexée par `category:ref_code`, avec `{ blasonUrl: null, blasonCredit:
 * null }` pour les codes sans correspondance.
 */
export async function resolveCardAssets(
  exec: Executor,
  cards: ReadonlyArray<{ category: CardCategory; ref_code: string }>,
): Promise<Map<string, CardAssets>> {
  const result = new Map<string, CardAssets>();
  const byCategory = new Map<CardCategory, string[]>();

  for (const card of cards) {
    result.set(cardNomKey(card.category, card.ref_code), {
      blasonUrl: null,
      blasonCredit: null,
    });
    const list = byCategory.get(card.category) ?? [];
    list.push(card.ref_code);
    byCategory.set(card.category, list);
  }

  for (const [category, refs] of byCategory) {
    const uniqueRefs = [...new Set(refs)];
    switch (category) {
      case 'REGION': {
        const rows = await exec
          .selectFrom('ref_regions')
          .select(['code', 'blason_url', 'contour_url', 'blason_credit'])
          .where('code', 'in', uniqueRefs)
          .execute();
        for (const r of rows) {
          result.set(cardNomKey('REGION', r.code), blasonOf(r));
        }
        break;
      }
      case 'DEPARTEMENT': {
        const rows = await exec
          .selectFrom('ref_departements')
          .select(['code', 'blason_url', 'contour_url', 'blason_credit'])
          .where('code', 'in', uniqueRefs)
          .execute();
        for (const r of rows) {
          result.set(cardNomKey('DEPARTEMENT', r.code), blasonOf(r));
        }
        break;
      }
      case 'COMMUNE': {
        const rows = await exec
          .selectFrom('ref_communes')
          .select(['code_insee', 'blason_url', 'contour_url', 'blason_credit'])
          .where('code_insee', 'in', uniqueRefs)
          .execute();
        for (const r of rows) {
          result.set(cardNomKey('COMMUNE', r.code_insee), blasonOf(r));
        }
        break;
      }
      case 'RUE': {
        // Pas de blason : la plaque émaillée CSS suffit.
        break;
      }
      case 'MONUMENT': {
        // Pas de blason : la planche Monument porte son propre visuel optionnel.
        break;
      }
    }
  }

  return result;
}
