import type { BadgeKey, CardCategory, PalmaresPeriodKind } from '@hexamap/db';
import {
  badgePeriodLabel,
  type Category,
  type CommuneOdonymeRef,
  evaluateTableau,
  RARITY_LABELS,
  type Rarity,
  rueExistsInCommune,
  type TableauGeography,
} from '@hexamap/shared';
import { type SecretKey, secretByKey } from '@hexamap/shared/secrets';
import { sql } from 'kysely';
import { db } from '../db';
import { requireScore } from '../lib/card-fields';
import { type CardBadge, loadCardBadges } from './card-detail';
import { blasonOf, type Executor } from './draw';
import { secretTitle } from './secrets';

/** Relation du lecteur avec le joueur affiché ; `null` quand les amitiés ne sont pas migrées. */
export type FriendState = 'SELF' | 'NONE' | 'PENDING_SENT' | 'PENDING_RECEIVED' | 'FRIENDS' | null;

export interface ProfileCompleteness {
  /** Les quatre catégories géographiques de la vitrine ; un monument n'entre pas dans la complétude. */
  category: Category;
  owned: number;
  total: number;
}

export interface PlayerBestTableauSlot {
  category: Category;
  refCode: string;
  rarity: Rarity;
  score: number;
  nom: string;
  blasonUrl: string | null;
  badge: CardBadge | null;
}

/** Quatre positions, dans l'ordre `REGION`, `DEPARTEMENT`, `COMMUNE`, `RUE`. */
export type PlayerBestTableauSlots = [
  PlayerBestTableauSlot | null,
  PlayerBestTableauSlot | null,
  PlayerBestTableauSlot | null,
  PlayerBestTableauSlot | null,
];

export interface PlayerBestTableau {
  id: string;
  name: string;
  score: number;
  multiplier: number;
  links: number;
  slots: PlayerBestTableauSlots;
}

/**
 * Vitrine publique d'un joueur.
 *
 * La projection est une liste blanche : elle ne contient ni adresse
 * électronique, ni solde, ni session, ni `locked`, ni `grid`, ni
 * `treasure_index`. Aucun champ de la table d'authentification n'est sélectionné
 * par `selectAll`.
 */
export interface PlayerProfile {
  id: string;
  pseudo: string;
  displayName: string;
  memberSince: string;
  bio: string | null;
  /**
   * Le titre public du joueur, déjà résolu en libellé : la clé stockée ne sort
   * jamais d'ici. `null` tant que le joueur n'en a pas choisi un.
   */
  title: string | null;
  cardsOwned: number;
  completeness: ProfileCompleteness[];
  bestTableau: PlayerBestTableau | null;
  achievements: string[];
  badges: PlayerBadge[];
  openListings: number;
  friendCount: number;
  friendState: FriendState;
}

/** Un badge de concours, trié par métal puis par date. */
export interface PlayerBadge {
  key: BadgeKey;
  periodKind: PalmaresPeriodKind;
  periodLabel: string;
  label: string;
  earnedAt: string;
  tableauId: string | null;
  cardId: string | null;
}

/** Totaux de référence d'une édition ; communes et rues sont comptées en base. */
const EDITION_TOTALS: Record<'REGION' | 'DEPARTEMENT', number> = {
  REGION: 18,
  DEPARTEMENT: 101,
};

/**
 * La complétude de vitrine reste géographique : les quatre catégories de jeu.
 * Les monuments sont comptés dans `cardsOwned` (toutes cartes confondues) mais
 * n'ont ni total de référence ni case dans la vitrine.
 */
const CARD_CATEGORIES: Category[] = ['REGION', 'DEPARTEMENT', 'COMMUNE', 'RUE'];

/** L'ordre des planches de la vitrine : la position **est** la catégorie. */
const TABLEAU_SLOT_CATEGORIES = ['REGION', 'DEPARTEMENT', 'COMMUNE', 'RUE'] as const;

/** Le catalogue des libellés de `packages/shared` est la seule autorité sur les paliers. */
function isRarity(value: string): value is Rarity {
  return Object.hasOwn(RARITY_LABELS, value);
}

/**
 * Les tables des phases 26 à 28 (`blocks`, `friendships`, `user_achievements`)
 * ne sont pas migrées dans cette branche. La sonde est **transitoire** : elle
 * interroge `to_regclass` une fois par processus et permet à la vitrine de
 * fonctionner avant leur migration. Une table absente rend des valeurs neutres
 * au lieu d'une erreur. À supprimer quand les trois migrations seront livrées.
 */
type OptionalTable = 'blocks' | 'friendships' | 'user_achievements';

/** Mesures effectives de la sonde, et rien d'autre : un échec n'entre jamais ici. */
const tablePresence = new Map<OptionalTable, boolean>();

/**
 * Sonde tri-état. `true` et `false` sont des **mesures** et sont mémorisées ;
 * `null` signifie « la sonde a échoué » et n'est jamais mis en cache, sans quoi
 * une erreur transitoire désactiverait définitivement le blocage, les médailles
 * et les amis pour tout le processus.
 *
 * `to_regclass` reçoit le nom **nu** de la table : la résolution passe par
 * `search_path`, donc le schéma isolé par worker (§4.8) continue de fonctionner.
 */
async function probeTable(exec: Executor, table: OptionalTable): Promise<boolean | null> {
  const cached = tablePresence.get(table);
  if (cached !== undefined) {
    return cached;
  }

  try {
    const result = await sql<{ present: string | null }>`
      select to_regclass(${table})::text as present
    `.execute(exec);
    const present = Boolean(result.rows[0]?.present);
    tablePresence.set(table, present);
    return present;
  } catch (error) {
    console.warn('[profile] sonde de table indisponible', table, error);
    return null;
  }
}

/** Une table dont la sonde a échoué est traitée comme absente : l'appelant rend une valeur neutre. */
async function tableExists(exec: Executor, table: OptionalTable): Promise<boolean> {
  return (await probeTable(exec, table)) === true;
}

interface ReferenceTotals {
  communes: number;
  odonymes: number;
}

/**
 * Totaux de référence des communes et des rues, servis à la complétude d'une
 * route **publique et non authentifiée**. Le référentiel est figé entre deux
 * imports : une seule lecture par processus suffit, et un `count(*)` par requête
 * coûterait un parcours d'index à chaque vitrine affichée. Seul un résultat
 * effectif est mémorisé — une erreur remonte et sera retentée à l'appel suivant.
 */
let referenceTotals: ReferenceTotals | null = null;

async function loadReferenceTotals(exec: Executor): Promise<ReferenceTotals> {
  if (referenceTotals) {
    return referenceTotals;
  }

  const [communeRow, odonymeRow] = await Promise.all([
    exec
      .selectFrom('ref_communes')
      .select((eb) => eb.fn.countAll().as('count'))
      .executeTakeFirst(),
    exec
      .selectFrom('ref_odonymes')
      .select((eb) => eb.fn.countAll().as('count'))
      .executeTakeFirst(),
  ]);

  const totals: ReferenceTotals = {
    communes: Number(communeRow?.count ?? 0),
    odonymes: Number(odonymeRow?.count ?? 0),
  };
  referenceTotals = totals;
  return totals;
}

/** Un blocage est unilatéral et silencieux : il suffit dans un sens pour masquer la vitrine. */
async function isBlocked(exec: Executor, viewerId: string, playerId: string): Promise<boolean> {
  const result = await sql<{ blocked: boolean }>`
    select exists(
      select 1 from blocks
      where (blocker_id = ${viewerId} and blocked_id = ${playerId})
         or (blocker_id = ${playerId} and blocked_id = ${viewerId})
    ) as blocked
  `.execute(exec);
  return result.rows[0]?.blocked === true;
}

interface FriendshipRow {
  requester_id: string;
  addressee_id: string;
  status: string;
}

async function loadFriendState(
  exec: Executor,
  viewerId: string | null,
  playerId: string,
): Promise<FriendState> {
  if (!viewerId) {
    return 'NONE';
  }
  if (viewerId === playerId) {
    return 'SELF';
  }
  if (!(await tableExists(exec, 'friendships'))) {
    return null;
  }

  const result = await sql<FriendshipRow>`
    select requester_id, addressee_id, status from friendships
    where (requester_id = ${viewerId} and addressee_id = ${playerId})
       or (requester_id = ${playerId} and addressee_id = ${viewerId})
    limit 1
  `.execute(exec);

  const row = result.rows[0];
  if (!row) {
    return 'NONE';
  }
  if (row.status === 'ACCEPTED') {
    return 'FRIENDS';
  }
  if (row.status === 'PENDING') {
    return row.requester_id === viewerId ? 'PENDING_SENT' : 'PENDING_RECEIVED';
  }
  return 'NONE';
}

async function loadFriendCount(exec: Executor, playerId: string): Promise<number> {
  if (!(await tableExists(exec, 'friendships'))) {
    return 0;
  }
  const result = await sql<{ count: string }>`
    select count(*)::text as count from friendships
    where status = 'ACCEPTED' and (requester_id = ${playerId} or addressee_id = ${playerId})
  `.execute(exec);
  return Number(result.rows[0]?.count ?? 0);
}

async function loadAchievements(exec: Executor, playerId: string): Promise<string[]> {
  if (!(await tableExists(exec, 'user_achievements'))) {
    return [];
  }
  const result = await sql<{ achievement_key: string }>`
    select achievement_key from user_achievements
    where user_id = ${playerId}
    order by unlocked_at asc
  `.execute(exec);
  return result.rows.map((row) => row.achievement_key);
}

const BADGE_ORDER: Record<BadgeKey, number> = { OR: 0, ARGENT: 1, BRONZE: 2 };

/**
 * Les badges de concours du joueur, groupés par métal puis du plus récent au plus
 * ancien. Le badge porte sa période (`S12 2027`, `04/12/2026`) et ses deux
 * sources optionnelles : un badge survit à la suppression de son objet, donc les
 * deux identifiants peuvent être `null`.
 */
async function loadBadges(exec: Executor, playerId: string): Promise<PlayerBadge[]> {
  const rows = await exec
    .selectFrom('user_badges')
    .select([
      'badge_key',
      'period_kind',
      'period_label',
      'earned_at',
      'source_tableau_id',
      'source_card_id',
    ])
    .where('user_id', '=', playerId)
    .execute();

  return rows
    .sort(
      (a, b) =>
        BADGE_ORDER[a.badge_key] - BADGE_ORDER[b.badge_key] ||
        b.earned_at.getTime() - a.earned_at.getTime(),
    )
    .map((row) => ({
      key: row.badge_key,
      periodKind: row.period_kind,
      periodLabel: row.period_label,
      label: badgePeriodLabel(row.period_kind, row.period_label),
      earnedAt: row.earned_at.toISOString(),
      tableauId: row.source_tableau_id,
      cardId: row.source_card_id,
    }));
}

interface CardRow {
  id: string;
  category: CardCategory;
  ref_code: string;
  score: number;
}

interface SelectedCards {
  region: CardRow | null;
  departement: CardRow | null;
  commune: CardRow | null;
  rue: CardRow | null;
}

interface GeographyRefs {
  region: { code: string } | null;
  departement: { code_region: string } | null;
  commune: { code_departement: string } | null;
  odonymes: CommuneOdonymeRef[];
}

/** Même règle que le tableau de la Phase 8 : une référence absente rend un lien invalide. */
function buildGeography(cards: SelectedCards, refs: GeographyRefs): TableauGeography {
  const communeInsee = cards.commune ? cards.commune.ref_code : null;
  const rueOdonymeId = cards.rue ? cards.rue.ref_code : null;

  return {
    regionCode: cards.region ? (refs.region?.code ?? null) : null,
    departementCode: cards.departement?.ref_code ?? null,
    departementRegionCode: cards.departement ? (refs.departement?.code_region ?? null) : null,
    communeInsee,
    communeDepartementCode: cards.commune ? (refs.commune?.code_departement ?? null) : null,
    rueOdonymeId,
    rueInCommune: rueExistsInCommune(refs.odonymes, communeInsee, rueOdonymeId),
  };
}

interface TableauSlotRow {
  slot_index: number;
  card_id: string | null;
  ref_code: string | null;
  rarity: string | null;
  score: number | null;
  nom: string | null;
  blason_url: string | null;
  contour_url: string | null;
  blason_credit: string | null;
}

/**
 * Les quatre planches d'un tableau, en **une seule instruction** quel que soit
 * le nombre de cartes posées. La position est le contrat : `index = slot`, et
 * la catégorie vient de `TABLEAU_SLOT_CATEGORIES`, jamais de
 * `user_cards.category`. `blasonOf` reste le seul propriétaire du repli
 * `blason_url ?? contour_url`.
 */
async function loadBestTableauSlots(
  exec: Executor,
  tableauId: string,
): Promise<PlayerBestTableauSlots> {
  const result = await sql<TableauSlotRow>`
    with target as (
      select region_card_id, departement_card_id, commune_card_id, rue_card_id
      from tableaux
      where id = ${tableauId}
    ),
    showcase_slots as (
      select s.n as slot_index, t.*
      from target t
      cross join (values (0), (1), (2), (3)) as s(n)
    )
    select
      ss.slot_index as slot_index,
      uc.id as card_id,
      uc.ref_code as ref_code,
      uc.rarity as rarity,
      uc.score as score,
      coalesce(r.nom, d.nom, c.nom, o.nom_affichage) as nom,
      coalesce(r.blason_url, d.blason_url, c.blason_url) as blason_url,
      coalesce(r.contour_url, d.contour_url, c.contour_url) as contour_url,
      coalesce(r.blason_credit, d.blason_credit, c.blason_credit) as blason_credit
    from showcase_slots ss
    left join user_cards uc on uc.id = case ss.slot_index
        when 0 then ss.region_card_id
        when 1 then ss.departement_card_id
        when 2 then ss.commune_card_id
        else ss.rue_card_id
      end
    left join ref_regions r on ss.slot_index = 0 and r.code = uc.ref_code
    left join ref_departements d on ss.slot_index = 1 and d.code = uc.ref_code
    left join ref_communes c on ss.slot_index = 2 and c.code_insee = uc.ref_code
    left join ref_odonymes o on ss.slot_index = 3 and o.id::text = uc.ref_code
    order by ss.slot_index
  `.execute(exec);

  const rowsBySlot = new Map(result.rows.map((row) => [row.slot_index, row] as const));

  // Les badges des quatre planches en un seul appel : jamais une requête par slot.
  const badges = await loadCardBadges(
    exec,
    result.rows.map((row) => row.card_id).filter((id): id is string => id !== null),
  );

  const slotAt = (index: 0 | 1 | 2 | 3): PlayerBestTableauSlot | null => {
    const row = rowsBySlot.get(index);
    if (
      !row ||
      row.ref_code === null ||
      row.rarity === null ||
      row.score === null ||
      !isRarity(row.rarity)
    ) {
      return null;
    }

    return {
      category: TABLEAU_SLOT_CATEGORIES[index],
      refCode: row.ref_code,
      rarity: row.rarity,
      score: row.score,
      nom: row.nom ?? '',
      blasonUrl: blasonOf({
        blason_url: row.blason_url,
        contour_url: row.contour_url,
        blason_credit: row.blason_credit,
      }).blasonUrl,
      badge: row.card_id === null ? null : (badges.get(row.card_id) ?? null),
    };
  };

  return [slotAt(0), slotAt(1), slotAt(2), slotAt(3)];
}

/** Les cinquante derniers tableaux du joueur, en liste blanche. */
async function chargerTableauxCandidats(exec: Executor, playerId: string) {
  return exec
    .selectFrom('tableaux')
    .select([
      'id',
      'name',
      'score',
      'region_card_id',
      'departement_card_id',
      'commune_card_id',
      'rue_card_id',
    ])
    .where('user_id', '=', playerId)
    .orderBy('created_at', 'desc')
    .limit(50)
    .execute();
}

type TableauCandidat = Awaited<ReturnType<typeof chargerTableauxCandidats>>[number];

/** Les cartes de tous les candidats en une lecture, indexées par identifiant. */
async function chargerCartesDesTableaux(
  exec: Executor,
  tableaux: TableauCandidat[],
): Promise<Map<string, CardRow>> {
  const cardIds = [
    ...new Set(
      tableaux
        .flatMap((tableau) => [
          tableau.region_card_id,
          tableau.departement_card_id,
          tableau.commune_card_id,
          tableau.rue_card_id,
        ])
        .filter((value): value is string => value !== null),
    ),
  ];
  // Un joueur peut avoir des tableaux dont toutes les cartes ont été
  // transférées : la lecture en lot est sautée, pas le tableau.
  const cards =
    cardIds.length === 0
      ? ([] as CardRow[])
      : (
          await exec
            .selectFrom('user_cards')
            .select(['id', 'category', 'ref_code', 'score'])
            .where('id', 'in', cardIds)
            .execute()
        ).map((card) => ({ ...card, score: requireScore(card.score) }));
  return new Map(cards.map((card) => [card.id, card] as const));
}

/** Les quatre positions d'un tableau, résolues depuis les cartes chargées. */
function selectionDesCartes(
  tableau: TableauCandidat,
  cardsById: Map<string, CardRow>,
): SelectedCards {
  return {
    region: tableau.region_card_id ? (cardsById.get(tableau.region_card_id) ?? null) : null,
    departement: tableau.departement_card_id
      ? (cardsById.get(tableau.departement_card_id) ?? null)
      : null,
    commune: tableau.commune_card_id ? (cardsById.get(tableau.commune_card_id) ?? null) : null,
    rue: tableau.rue_card_id ? (cardsById.get(tableau.rue_card_id) ?? null) : null,
  };
}

/** Les codes de référentiel à charger, une fois tous les candidats parcourus. */
interface CodesReferentiels {
  regions: Set<string>;
  departements: Set<string>;
  communes: Set<string>;
  odonymes: Set<string>;
  pairs: { commune: string; odonyme: string }[];
}

function collecterCodesReferentiels(
  tableaux: TableauCandidat[],
  cardsById: Map<string, CardRow>,
): CodesReferentiels {
  const codes: CodesReferentiels = {
    regions: new Set<string>(),
    departements: new Set<string>(),
    communes: new Set<string>(),
    odonymes: new Set<string>(),
    pairs: [],
  };

  for (const tableau of tableaux) {
    const selection = selectionDesCartes(tableau, cardsById);
    if (selection.region) codes.regions.add(selection.region.ref_code);
    if (selection.departement) codes.departements.add(selection.departement.ref_code);
    if (selection.commune) codes.communes.add(selection.commune.ref_code);
    if (selection.rue) codes.odonymes.add(selection.rue.ref_code);
    if (selection.commune && selection.rue) {
      codes.pairs.push({ commune: selection.commune.ref_code, odonyme: selection.rue.ref_code });
    }
  }

  return codes;
}

async function chargerRegions(exec: Executor, regions: Set<string>): Promise<{ code: string }[]> {
  if (regions.size === 0) {
    return [];
  }
  return exec
    .selectFrom('ref_regions')
    .select(['code'])
    .where('code', 'in', [...regions])
    .execute();
}

async function chargerDepartements(
  exec: Executor,
  departements: Set<string>,
): Promise<{ code_region: string; code: string }[]> {
  if (departements.size === 0) {
    return [];
  }
  return exec
    .selectFrom('ref_departements')
    .select(['code', 'code_region'])
    .where('code', 'in', [...departements])
    .execute();
}

async function chargerCommunes(
  exec: Executor,
  communes: Set<string>,
): Promise<{ code_insee: string; code_departement: string }[]> {
  if (communes.size === 0) {
    return [];
  }
  return exec
    .selectFrom('ref_communes')
    .select(['code_insee', 'code_departement'])
    .where('code_insee', 'in', [...communes])
    .execute();
}

async function chargerOdonymes(
  exec: Executor,
  codes: CodesReferentiels,
): Promise<{ code_insee: string; odonyme_id: string }[]> {
  if (codes.pairs.length === 0) {
    return [];
  }
  return exec
    .selectFrom('commune_odonymes')
    .select(['code_insee', 'odonyme_id'])
    .where('code_insee', 'in', [...new Set(codes.pairs.map((pair) => pair.commune))])
    .where('odonyme_id', 'in', [...codes.odonymes])
    .execute();
}

function grouperOdonymesParCommune(
  rows: { code_insee: string; odonyme_id: string }[],
): Map<string, CommuneOdonymeRef[]> {
  const odonymesByCommune = new Map<string, CommuneOdonymeRef[]>();
  for (const row of rows) {
    const list = odonymesByCommune.get(row.code_insee) ?? [];
    list.push({ codeInsee: row.code_insee, odonymeId: row.odonyme_id });
    odonymesByCommune.set(row.code_insee, list);
  }
  return odonymesByCommune;
}

/** Les référentiels des candidats, indexés par le code que porte chaque carte. */
interface RéférentielsTableau {
  regionByCode: Map<string, { code: string }>;
  departementByCode: Map<string, { code_region: string; code: string }>;
  communeByInsee: Map<string, { code_insee: string; code_departement: string }>;
  odonymesByCommune: Map<string, CommuneOdonymeRef[]>;
}

async function chargerReferentiels(
  exec: Executor,
  codes: CodesReferentiels,
): Promise<RéférentielsTableau> {
  const [regionRows, departementRows, communeRows, odonymeRows] = await Promise.all([
    chargerRegions(exec, codes.regions),
    chargerDepartements(exec, codes.departements),
    chargerCommunes(exec, codes.communes),
    chargerOdonymes(exec, codes),
  ]);

  return {
    regionByCode: new Map(regionRows.map((row) => [row.code, row])),
    departementByCode: new Map(departementRows.map((row) => [row.code, row])),
    communeByInsee: new Map(communeRows.map((row) => [row.code_insee, row])),
    odonymesByCommune: grouperOdonymesParCommune(odonymeRows),
  };
}

function geographieDeSelection(
  selection: SelectedCards,
  referentiels: RéférentielsTableau,
): TableauGeography {
  return buildGeography(selection, {
    region: selection.region
      ? (referentiels.regionByCode.get(selection.region.ref_code) ?? null)
      : null,
    departement: selection.departement
      ? (referentiels.departementByCode.get(selection.departement.ref_code) ?? null)
      : null,
    commune: selection.commune
      ? (referentiels.communeByInsee.get(selection.commune.ref_code) ?? null)
      : null,
    odonymes: selection.commune
      ? (referentiels.odonymesByCommune.get(selection.commune.ref_code) ?? [])
      : [],
  });
}

function meilleurTableau(
  tableaux: TableauCandidat[],
  cardsById: Map<string, CardRow>,
  referentiels: RéférentielsTableau,
): Omit<PlayerBestTableau, 'slots'> | null {
  let best: Omit<PlayerBestTableau, 'slots'> | null = null;

  for (const tableau of tableaux) {
    const selection = selectionDesCartes(tableau, cardsById);
    // Un tableau troué reste candidat : un emplacement vide vaut 0 et abaisse
    // le multiplicateur, donc un tableau complet gagne toujours.
    const geography = geographieDeSelection(selection, referentiels);

    const alignment = evaluateTableau(
      { region: 0, departement: 0, commune: 0, rue: 0 },
      geography,
    ).alignment;

    if (!best || tableau.score > best.score) {
      best = {
        id: tableau.id,
        name: tableau.name,
        score: tableau.score,
        multiplier: alignment.multiplier,
        links: alignment.links,
      };
    }
  }

  return best;
}

/**
 * Meilleur tableau du joueur, recalculé avec les fonctions partagées de
 * `packages/shared/src/tableau.ts` : aucune formule n'est recopiée ici.
 * `null` quand le joueur n'a aucun tableau — un tableau troué reste rendu,
 * ses emplacements vides valant `null`.
 */
async function loadBestTableau(
  exec: Executor,
  playerId: string,
): Promise<PlayerBestTableau | null> {
  const tableaux = await chargerTableauxCandidats(exec, playerId);

  if (tableaux.length === 0) {
    return null;
  }

  const cardsById = await chargerCartesDesTableaux(exec, tableaux);
  const referentiels = await chargerReferentiels(
    exec,
    collecterCodesReferentiels(tableaux, cardsById),
  );
  const best = meilleurTableau(tableaux, cardsById, referentiels);

  if (!best) {
    return null;
  }

  return { ...best, slots: await loadBestTableauSlots(exec, best.id) };
}

/**
 * Charge la vitrine d'un joueur. Rend `null` pour les trois cas sémantiques
 * seulement — compte inconnu, vitrine privée lue par un autre, blocage — que la
 * route traduit en 404. Aucun `catch` global : une erreur SQL réelle remonte et
 * Elysia répond 500, plutôt que de mentir « ce joueur n'a pas de vitrine ».
 */
export async function loadPlayerProfile(
  exec: Executor,
  playerId: string,
  viewerId: string | null,
): Promise<PlayerProfile | null> {
  const user = await exec
    .selectFrom('user')
    .select(['id', 'pseudo', 'name', 'createdAt'])
    .where('id', '=', playerId)
    .executeTakeFirst();

  if (!user) {
    return null;
  }

  const isSelf = viewerId === playerId;

  // Un blocage masque la vitrine dans les deux sens, avant toute lecture de
  // contenu. Si la sonde échoue, on ne sait pas si un blocage existe : la
  // vitrine ne se rend pas (404). C'est la règle du « fail closed » — mieux vaut
  // cacher une vitrine à tort que l'exposer à quelqu'un que le joueur a bloqué.
  if (!isSelf && viewerId !== null) {
    const blocksPresent = await probeTable(exec, 'blocks');
    if (blocksPresent === null) {
      return null;
    }
    if (blocksPresent && (await isBlocked(exec, viewerId, playerId))) {
      return null;
    }
  }

  const profileRow = await exec
    .selectFrom('user_profiles')
    .select(['bio', 'profile_public', 'title'])
    .where('user_id', '=', playerId)
    .executeTakeFirst();

  if (!isSelf && profileRow?.profile_public === false) {
    return null;
  }

  const [cardRows, totals, openListingsRow] = await Promise.all([
    exec
      .selectFrom('user_cards')
      .select(['category', 'ref_code'])
      .where('user_id', '=', playerId)
      .execute(),
    loadReferenceTotals(exec),
    exec
      .selectFrom('market_listings')
      .select((eb) => eb.fn.countAll().as('count'))
      .where('seller_id', '=', playerId)
      .where('status', '=', 'OPEN')
      .executeTakeFirst(),
  ]);

  const completeness: ProfileCompleteness[] = CARD_CATEGORIES.map((category) => {
    const owned = new Set(
      cardRows.filter((row) => row.category === category).map((row) => row.ref_code),
    ).size;
    const total =
      category === 'COMMUNE'
        ? totals.communes
        : category === 'RUE'
          ? totals.odonymes
          : EDITION_TOTALS[category];
    return { category, owned, total };
  });

  const [bestTableau, achievements, badges, friendCount, friendState] = await Promise.all([
    loadBestTableau(exec, playerId),
    loadAchievements(exec, playerId),
    loadBadges(exec, playerId),
    loadFriendCount(exec, playerId),
    loadFriendState(exec, viewerId, playerId),
  ]);

  const pseudo = user.pseudo ?? user.name;

  return {
    id: user.id,
    pseudo,
    displayName: pseudo,
    memberSince: user.createdAt.toISOString(),
    bio: profileRow?.bio ?? null,
    title: secretTitle(profileRow?.title ?? null),
    cardsOwned: cardRows.length,
    completeness,
    bestTableau,
    achievements,
    badges,
    openListings: Number(openListingsRow?.count ?? 0),
    friendCount,
    friendState,
  };
}

/** Réglages de vitrine du compte lui-même, tels que `GET /profile` les rend. */
export interface AccountProfileSettings {
  bio: string | null;
  profilePublic: boolean;
  /** Le titre actif, résolu en libellé ; la clé stockée ne sort pas du service. */
  title: string | null;
}

/**
 * Le défaut de la table vaut aussi en lecture : sans ligne `user_profiles`, la
 * vitrine est publique et la biographie est vide, exactement comme le PATCH
 * écrit une première ligne. Aucune erreur n'est avalée : une panne SQL remonte.
 */
export async function loadAccountProfileSettings(
  exec: Executor,
  userId: string,
): Promise<AccountProfileSettings> {
  const row = await exec
    .selectFrom('user_profiles')
    .select(['bio', 'profile_public', 'title'])
    .where('user_id', '=', userId)
    .executeTakeFirst();

  return {
    bio: row?.bio ?? null,
    profilePublic: row?.profile_public ?? true,
    title: secretTitle(row?.title ?? null),
  };
}

/** Réglages de vitrine pour les routes, lus sur la base racine. */
export async function loadProfileSettings(userId: string): Promise<AccountProfileSettings> {
  return loadAccountProfileSettings(db, userId);
}

/** Écrit la biographie et la visibilité de la vitrine (upsert), sur la base racine. */
export async function saveProfileSettings(
  userId: string,
  input: { bio?: string | null; profilePublic?: boolean },
): Promise<void> {
  const bio =
    input.bio === undefined ? undefined : input.bio === null ? null : input.bio.trim() || null;

  await db
    .insertInto('user_profiles')
    .values({
      user_id: userId,
      bio: bio ?? null,
      profile_public: input.profilePublic ?? true,
    })
    .onConflict((oc) =>
      oc.column('user_id').doUpdateSet({
        updated_at: new Date(),
        ...(bio === undefined ? {} : { bio }),
        ...(input.profilePublic === undefined ? {} : { profile_public: input.profilePublic }),
      }),
    )
    .execute();
}

/** Résultat du choix de titre : refus quand le secret n'est pas débloqué. */
type ProfileTitleUpdate = { ok: true; title: string | null } | { ok: false };

/**
 * Choisit ou efface le titre cosmétique sur la base racine. L'appartenance à
 * `user_secrets` est vérifiée côté service ; `null` efface le titre.
 */
export async function setProfileTitle(
  userId: string,
  title: SecretKey | null,
): Promise<ProfileTitleUpdate> {
  if (title === null) {
    await db
      .insertInto('user_profiles')
      .values({ user_id: userId, title: null })
      .onConflict((oc) => oc.column('user_id').doUpdateSet({ title: null, updated_at: new Date() }))
      .execute();
    return { ok: true, title: null };
  }

  const unlocked = await db
    .selectFrom('user_secrets')
    .select('secret_key')
    .where('user_id', '=', userId)
    .where('secret_key', '=', title)
    .executeTakeFirst();

  if (!unlocked) {
    return { ok: false };
  }

  await db
    .insertInto('user_profiles')
    .values({ user_id: userId, title })
    .onConflict((oc) => oc.column('user_id').doUpdateSet({ title, updated_at: new Date() }))
    .execute();

  return { ok: true, title: secretByKey(title)?.title ?? null };
}

/** Vitrine publique pour la route `/players/:id`, lue sur la base racine. */
export async function loadPublicPlayerProfile(
  playerId: string,
  viewerId: string | null,
): Promise<PlayerProfile | null> {
  return loadPlayerProfile(db, playerId, viewerId);
}
