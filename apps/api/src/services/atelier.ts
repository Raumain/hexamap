import type { CardCategory, CardSource, Database, Rarity } from '@hexamap/db';
import { sql } from '@hexamap/db';
import {
  CRAFT_THRESHOLD,
  craftedScore,
  craftGroupKey,
  EDITION_SCORE,
  nextCraftRarity,
  RARITY,
} from '@hexamap/shared';
import type { Transaction } from 'kysely';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { cardNomKey, resolveCardAssets, resolveCardNoms } from './draw';

/**
 * L'Atelier — les grappes de doublons et la fonte.
 *
 * Écart assumé : `listCraftGroups` émet **une** instruction écrite en `sql` brut
 * et non par le constructeur typé. L'agrégat a besoin de
 * `count(*) filter (where …)`, d'une tranche de tableau (`array_agg(…)[1:3]`) et
 * de trois `exists` corrélés par carte ; Kysely ne les exprime pas sans détour,
 * et le détour coûterait plus de lisibilité qu'il n'en rendrait. Précédent
 * assumé : le résumé d'Atlas (`services/atlas.ts`), dont le SQL brut est composé
 * dans un `selectNoFrom`. Le paramètre passe par `sql` de Kysely, jamais par une
 * concaténation de chaînes.
 */

/** Plafond de grappes rendues par `GET /atelier`. */
export const CRAFT_GROUP_LIMIT = 100;

/** Groupe visé : même catégorie, même référence, même rareté. */
export interface CraftInput {
  category: CardCategory;
  refCode: string;
  rarity: Rarity;
}

export type CraftGroupStatus = 'READY' | 'NEAR' | 'BLOCKED';

export interface CraftGroupView {
  key: string;
  category: CardCategory;
  refCode: string;
  nom: string;
  blasonUrl: string | null;
  blasonCredit: string | null;
  rarity: Rarity;
  targetRarity: Rarity;
  score: number;
  targetScore: number;
  bonus: number;
  total: number;
  /** Copies libres — la seule valeur qui fait foi pour la fonte. */
  free: number;
  /**
   * `blocked` peut recouvrir ses trois compteurs : une carte verrouillée *et*
   * posée dans un tableau compte dans `listed` et dans `tabled`. Seul `free`
   * fait foi — il exclut l'union des trois engagements, jamais une somme.
   */
  blocked: { listed: number; traded: number; tabled: number };
  status: CraftGroupStatus;
  missing: number;
}

export interface CraftGroupsView {
  threshold: number;
  groups: CraftGroupView[];
  summary: { ready: number; near: number; blocked: number };
  truncated: boolean;
}

export interface CraftedCardView {
  id: string;
  category: CardCategory;
  refCode: string;
  nom: string;
  blasonUrl: string | null;
  blasonCredit: string | null;
  rarity: Rarity;
  score: number;
  acquiredAt: string;
  source: CardSource;
  locked: boolean;
}

export interface CraftResult {
  craftedCard: CraftedCardView;
  consumed: number;
  /** Copies libres restantes dans le même groupe après la fonte. */
  remaining: number;
  /** `score − EDITION_SCORE[palier cible]`. */
  bonus: number;
}

/** Ligne d'agrégat rendue par le SQL de `listCraftGroups`. */
interface GroupRow {
  category: CardCategory;
  ref_code: string;
  rarity: Rarity;
  total: number;
  free: number;
  listed: number;
  traded: number;
  tabled: number;
  base_scores: number[];
  group_mean: number;
}

const RARITY_RANK = new Map(RARITY.map((rarity, index) => [rarity, index]));

const STATUS_RANK: Record<CraftGroupStatus, number> = { READY: 0, NEAR: 1, BLOCKED: 2 };

function mean(scores: readonly number[]): number {
  if (scores.length === 0) return 0;
  return scores.reduce((sum, score) => sum + score, 0) / scores.length;
}

/**
 * Ordre de la salle : `READY` d'abord (palier cible décroissant, puis volume,
 * puis nom), puis `NEAR`, puis `BLOCKED`. Départage total : deux grappes ne
 * peuvent pas être égales, `craftGroupKey` étant unique par utilisateur.
 */
function compareGroups(a: CraftGroupView, b: CraftGroupView): number {
  const byStatus = STATUS_RANK[a.status] - STATUS_RANK[b.status];
  if (byStatus !== 0) return byStatus;

  const byRarity = (RARITY_RANK.get(b.targetRarity) ?? 0) - (RARITY_RANK.get(a.targetRarity) ?? 0);
  if (byRarity !== 0) return byRarity;

  if (b.total !== a.total) return b.total - a.total;

  return a.nom.localeCompare(b.nom, 'fr');
}

/**
 * Les grappes fondables d'un joueur : au moins deux copies du même
 * `(catégorie, ref_code, rareté)`, palier non plafonné. Une seule instruction.
 */
export async function listCraftGroups(userId: string): Promise<CraftGroupsView> {
  const result = await sql<GroupRow>`
    with cards as (
      select uc.id, uc.category, uc.ref_code, uc.rarity, uc.score, uc.acquired_at,
        (uc.locked or exists (select 1 from market_listings ml
           where ml.user_card_id = uc.id and ml.status = 'OPEN')) as listed,
        exists (select 1 from trade_offers t
           where t.status = 'PENDING'
             and (t.offered_card_id = uc.id or t.requested_card_id = uc.id)) as traded,
        exists (select 1 from tableaux tb
           where tb.region_card_id = uc.id or tb.departement_card_id = uc.id
              or tb.commune_card_id = uc.id or tb.rue_card_id = uc.id) as tabled
      from user_cards uc
      where uc.user_id = ${userId}
    )
    select category, ref_code, rarity,
      (count(*))::int as total,
      (count(*) filter (where not listed and not traded and not tabled))::int as free,
      (count(*) filter (where listed))::int as listed,
      (count(*) filter (where traded))::int as traded,
      (count(*) filter (where tabled))::int as tabled,
      coalesce(
        (array_agg(score order by acquired_at, id)
          filter (where not listed and not traded and not tabled))[1:3],
        '{}'
      ) as base_scores,
      avg(score)::float8 as group_mean
    from cards
    group by category, ref_code, rarity
    having count(*) >= 2
  `.execute(db);

  const groups: CraftGroupView[] = [];
  for (const row of result.rows) {
    const targetRarity = nextCraftRarity(row.rarity);
    // `LEGENDAIRE` et `MYTHIQUE` n'ont pas de successeur : la grappe n'existe
    // pas pour L'Atelier, elle n'est donc ni listée ni comptée.
    if (targetRarity === null) continue;

    const freeScores = row.base_scores ?? [];
    // Ce que la fonte consommerait : les trois copies libres les plus anciennes.
    // À défaut, la moyenne du groupe reste une valeur indicative.
    const consumedScores = freeScores.length > 0 ? freeScores : [row.group_mean];
    const targetScore = craftedScore(targetRarity, consumedScores);

    let status: CraftGroupStatus;
    let missing: number;
    if (row.free >= CRAFT_THRESHOLD) {
      status = 'READY';
      missing = 0;
    } else if (row.total === 2) {
      status = 'NEAR';
      missing = 1;
    } else {
      status = 'BLOCKED';
      missing = CRAFT_THRESHOLD - row.free;
    }

    groups.push({
      key: craftGroupKey({
        category: row.category,
        refCode: row.ref_code,
        rarity: row.rarity,
      }),
      category: row.category,
      refCode: row.ref_code,
      nom: '',
      blasonUrl: null,
      blasonCredit: null,
      rarity: row.rarity,
      targetRarity,
      score: Math.round(mean(consumedScores)),
      targetScore,
      bonus: targetScore - EDITION_SCORE[targetRarity],
      total: row.total,
      free: row.free,
      blocked: { listed: row.listed, traded: row.traded, tabled: row.tabled },
      status,
      missing,
    });
  }

  // Noms et blasons en lot : au plus sept requêtes pour la page entière, jamais
  // une par grappe (`resolveCardNoms` et `resolveCardAssets` groupent).
  const refs = groups.map((group) => ({ category: group.category, ref_code: group.refCode }));
  if (refs.length > 0) {
    const [noms, assets] = await Promise.all([
      resolveCardNoms(db, refs),
      resolveCardAssets(db, refs),
    ]);
    for (const group of groups) {
      const key = cardNomKey(group.category, group.refCode);
      group.nom = noms.get(key) ?? '';
      const asset = assets.get(key);
      group.blasonUrl = asset?.blasonUrl ?? null;
      group.blasonCredit = asset?.blasonCredit ?? null;
    }
  }

  groups.sort(compareGroups);

  const summary = { ready: 0, near: 0, blocked: 0 };
  for (const group of groups) {
    if (group.status === 'READY') summary.ready += 1;
    else if (group.status === 'NEAR') summary.near += 1;
    else summary.blocked += 1;
  }

  return {
    threshold: CRAFT_THRESHOLD,
    groups: groups.slice(0, CRAFT_GROUP_LIMIT),
    summary,
    truncated: groups.length > CRAFT_GROUP_LIMIT,
  };
}

type Exec = Transaction<Database>;

interface Engagements {
  listed: Set<string>;
  traded: Set<string>;
  tabled: Set<string>;
}

/**
 * Les trois exclusivités, lues pour un lot de copies déjà verrouillées.
 * `listed` inclut le verrou de vente (`locked`) et l'annonce ouverte : les deux
 * empêchent la disparition de la carte.
 */
async function loadEngagements(
  trx: Exec,
  ids: string[],
  lockedIds: string[],
): Promise<Engagements> {
  const [listings, offers, tableaux] = await Promise.all([
    trx
      .selectFrom('market_listings')
      .select('user_card_id')
      .where('user_card_id', 'in', ids)
      .where('status', '=', 'OPEN')
      .execute(),
    trx
      .selectFrom('trade_offers')
      .select(['offered_card_id', 'requested_card_id'])
      .where('status', '=', 'PENDING')
      .where((eb) => eb.or([eb('offered_card_id', 'in', ids), eb('requested_card_id', 'in', ids)]))
      .execute(),
    trx
      .selectFrom('tableaux')
      .select(['region_card_id', 'departement_card_id', 'commune_card_id', 'rue_card_id'])
      .where((eb) =>
        eb.or([
          eb('region_card_id', 'in', ids),
          eb('departement_card_id', 'in', ids),
          eb('commune_card_id', 'in', ids),
          eb('rue_card_id', 'in', ids),
        ]),
      )
      .execute(),
  ]);

  const listed = new Set<string>(lockedIds);
  for (const row of listings) listed.add(row.user_card_id);

  const traded = new Set<string>();
  for (const row of offers) {
    if (row.offered_card_id !== null) traded.add(row.offered_card_id);
    if (row.requested_card_id !== null) traded.add(row.requested_card_id);
  }

  const tabled = new Set<string>();
  for (const row of tableaux) {
    for (const id of [
      row.region_card_id,
      row.departement_card_id,
      row.commune_card_id,
      row.rue_card_id,
    ]) {
      if (id !== null) tabled.add(id);
    }
  }

  return { listed, traded, tabled };
}

/**
 * Fond **trois** copies libres du groupe `(catégorie, ref_code, rareté)` en une
 * carte du palier suivant. Déterministe : aucune entrée aléatoire, aucun RNG.
 *
 * L'idempotence est portée par l'état : après une fonte, le groupe n'a plus le
 * seuil de copies libres, donc un rejeu répond `CRAFT_NOT_ENOUGH` sans rien
 * produire.
 */
export async function craftCards(userId: string, input: CraftInput): Promise<CraftResult> {
  const target = nextCraftRarity(input.rarity);
  if (target === null) {
    throw new HttpError(
      409,
      'CRAFT_CEILING',
      'Ce palier est le plus haut : il n’existe pas de rareté supérieure à produire.',
    );
  }

  const crafted = await db.transaction().execute(async (trx) => {
    // Un seul verrou, sur le groupe entier : la mise en vente verrouille elle
    // aussi la carte, donc les deux chemins se sérialisent sur les mêmes lignes.
    const copies = await trx
      .selectFrom('user_cards')
      .select(['id', 'score', 'locked'])
      .where('user_id', '=', userId)
      .where('category', '=', input.category)
      .where('ref_code', '=', input.refCode)
      .where('rarity', '=', input.rarity)
      .orderBy('acquired_at')
      .orderBy('id')
      .forUpdate()
      .execute();

    if (copies.length < CRAFT_THRESHOLD) {
      throw new HttpError(
        409,
        'CRAFT_NOT_ENOUGH',
        `Il faut ${CRAFT_THRESHOLD} exemplaires identiques pour fondre une carte.`,
      );
    }

    const ids = copies.map((copy) => copy.id);
    const lockedIds = copies.filter((copy) => copy.locked).map((copy) => copy.id);
    const engagements = await loadEngagements(trx, ids, lockedIds);

    const free = copies.filter(
      (copy) =>
        !engagements.listed.has(copy.id) &&
        !engagements.traded.has(copy.id) &&
        !engagements.tabled.has(copy.id),
    );

    if (free.length < CRAFT_THRESHOLD) {
      const count = (set: Set<string>) => ids.filter((id) => set.has(id)).length;
      throw new HttpError(
        409,
        'CARD_ENGAGED',
        `Il faut ${CRAFT_THRESHOLD} exemplaires libres : ${count(engagements.listed)} en vente, ` +
          `${count(engagements.traded)} en troc, ${count(engagements.tabled)} dans un tableau.`,
      );
    }

    // Les trois plus anciennes copies libres : exactement celles dont
    // `listCraftGroups` annonce le score.
    const consumed = free.slice(0, CRAFT_THRESHOLD);
    const consumedIds = consumed.map((copy) => copy.id);

    await trx.deleteFrom('user_cards').where('id', 'in', consumedIds).execute();

    const created = await trx
      .insertInto('user_cards')
      .values({
        user_id: userId,
        category: input.category,
        ref_code: input.refCode,
        rarity: target,
        score: craftedScore(
          target,
          consumed.map((copy) => copy.score),
        ),
        source: 'CRAFT',
      })
      .returning([
        'id',
        'category',
        'ref_code',
        'rarity',
        'score',
        'acquired_at',
        'source',
        'locked',
      ])
      .executeTakeFirstOrThrow();

    return { created, remaining: free.length - CRAFT_THRESHOLD };
  });

  const row = crafted.created;
  const key = cardNomKey(row.category, row.ref_code);
  const [noms, assets] = await Promise.all([
    resolveCardNoms(db, [row]),
    resolveCardAssets(db, [row]),
  ]);
  const asset = assets.get(key);

  return {
    craftedCard: {
      id: row.id,
      category: row.category,
      refCode: row.ref_code,
      nom: noms.get(key) ?? '',
      blasonUrl: asset?.blasonUrl ?? null,
      blasonCredit: asset?.blasonCredit ?? null,
      rarity: row.rarity,
      score: row.score,
      acquiredAt: row.acquired_at.toISOString(),
      source: row.source,
      locked: row.locked,
    },
    consumed: CRAFT_THRESHOLD,
    remaining: crafted.remaining,
    bonus: row.score - EDITION_SCORE[row.rarity],
  };
}
