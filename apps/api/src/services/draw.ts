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
import type { Kysely, Transaction } from 'kysely';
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
  rng: Rng = Math.random,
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
