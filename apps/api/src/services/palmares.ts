import type { Rarity } from '@hexamap/db';
import {
  type Category,
  DAY_MS,
  type IsoWeek,
  isoWeekLabel,
  isoWeekOf,
  isoWeekRange,
  PALMARES_THEME_SLOTS,
  type PalmaresTheme,
  type PalmaresThemeSlot,
  qualifiesForPalmaresTheme,
  TABLEAU_SLOTS,
  type TableauSlot,
  tableauSignature,
  utcDay,
} from '@hexamap/shared';
import { db } from '../db';
import { requireRarity, requireScore } from '../lib/card-fields';
import { HttpError } from '../lib/http-error';
import { type CardBadge, loadCardBadges } from './card-detail';
import { type PalmaresConfig, readPalmaresConfig } from './config';
import type { Executor } from './draw';
import { cardNomKey, resolveCardAssets, resolveCardNoms } from './draw';
import { ensurePalmaresTheme, readPalmaresTheme, resolveThemeCardInitials } from './palmares-theme';
import { secretTitle } from './secrets';
import { eligibilityOf } from './tableau-composition';

export interface PalmaresCard {
  /** `null` quand la carte a été fusionnée : il n'y a alors plus de fiche à lier. */
  cardId: string | null;
  category: Category;
  refCode: string;
  nom: string;
  rarity: Rarity;
  score: number;
  blasonUrl: string | null;
  blasonCredit: string | null;
  badge: CardBadge | null;
}

export interface PalmaresEntry {
  rank: number;
  tableauId: string;
  name: string;
  score: number;
  createdAt: string;
  yours: boolean;
  player: { id: string; pseudo: string; profilePublic: boolean; title: string | null };
  cards: PalmaresCard[];
  card: PalmaresCard | null;
}

/**
 * La réponse du Palmarès, à deux échelles. `week` et ses bornes sont **toujours**
 * présentes : un jour appartient à une semaine ISO. `day` et ses bornes ne le sont
 * que pour `period=day`, et une entrée de semaine porte `card: null`.
 */
export interface Palmares {
  period: 'week' | 'day' | 'theme';
  week: string;
  weekStart: string;
  weekEnd: string;
  day: string | null;
  dayStart: string | null;
  dayEnd: string | null;
  current: boolean;
  /** Le thème de la semaine pour `period=theme` ; `null` pour `week` et `day`. */
  theme: PalmaresTheme | null;
  total: number;
  items: PalmaresEntry[];
}

type SlotColumn = 'region_card_id' | 'departement_card_id' | 'commune_card_id' | 'rue_card_id';

interface WeekRow {
  id: string;
  name: string;
  score: number;
  created_at: Date;
  user_id: string;
  region_card_id: string | null;
  departement_card_id: string | null;
  commune_card_id: string | null;
  rue_card_id: string | null;
  pseudo: string | null;
  user_name: string;
  profile_public: boolean | null;
  title: string | null;
}

export interface WeekCardRow {
  id: string;
  category: Category;
  ref_code: string;
  rarity: Rarity;
  score: number;
}

export interface WeekEntry {
  tableauId: string;
  name: string;
  score: number;
  createdAt: Date;
  userId: string;
  pseudo: string;
  profilePublic: boolean;
  title: string | null;
  cardsBySlot: Record<TableauSlot, WeekCardRow | null>;
}

export interface WeekCollection {
  label: string;
  range: { start: Date; end: Date };
  entries: WeekEntry[];
  total: number;
}

/**
 * La carte d'un jour, lue depuis l'instantané de la révélation. `id` est `null`
 * quand la carte a été fusionnée à L'Atelier : l'entrée reste au classement, mais
 * elle n'a plus de fiche à lier.
 */
export interface DayCardRow {
  id: string | null;
  category: Category;
  ref_code: string;
  rarity: Rarity;
  score: number;
}

export interface DayEntry {
  userId: string;
  pseudo: string;
  profilePublic: boolean;
  title: string | null;
  score: number;
  card: DayCardRow;
  revealedAt: Date;
}

export interface DayCollection {
  label: string;
  range: { start: Date; end: Date };
  /** Tous les joueurs du jour, meilleure carte d'abord (`score desc`). */
  entries: DayEntry[];
  /** Les seuls ex æquo du sommet : ce que le règlement récompense, jamais plus. */
  winners: DayEntry[];
  total: number;
}

const SLOT_COLUMNS: Record<TableauSlot, SlotColumn> = {
  REGION: 'region_card_id',
  DEPARTEMENT: 'departement_card_id',
  COMMUNE: 'commune_card_id',
  RUE: 'rue_card_id',
};

const WEEK_LABEL_PATTERN = /^(\d{4})-W(\d{2})$/;
const DAY_LABEL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Bornes d'une semaine ISO depuis son libellé ; une semaine inexistante est refusée. */
function weekRangeOfLabel(label: string): { start: Date; end: Date } {
  const match = WEEK_LABEL_PATTERN.exec(label);
  if (match === null) {
    throw new RangeError(`libellé de semaine invalide « ${label} »`);
  }
  const range = isoWeekRange({ year: Number(match[1]), week: Number(match[2]) });
  if (range === null) {
    throw new RangeError(`la semaine « ${label} » n’existe pas`);
  }
  return range;
}

/** Bornes d'un jour UTC depuis son libellé `YYYY-MM-DD`. */
function dayRangeOfLabel(label: string): { start: Date; end: Date } {
  const match = DAY_LABEL_PATTERN.exec(label);
  if (match === null) {
    throw new RangeError(`libellé de jour invalide « ${label} »`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const start = new Date(Date.UTC(year, month - 1, day));
  if (
    start.getUTCFullYear() !== year ||
    start.getUTCMonth() !== month - 1 ||
    start.getUTCDate() !== day
  ) {
    throw new RangeError(`le jour « ${label} » n’existe pas`);
  }
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** La planche d'une carte, résolue en lot par l'appelant. */
function toPalmaresCard(
  row: WeekCardRow | DayCardRow,
  noms: Map<string, string>,
  assets: Map<string, { blasonUrl: string | null; blasonCredit: string | null }>,
  badges: Map<string, CardBadge>,
): PalmaresCard {
  const key = cardNomKey(row.category, row.ref_code);
  const asset = assets.get(key);
  return {
    cardId: row.id,
    category: row.category,
    refCode: row.ref_code,
    // Un référentiel incomplet ne rend jamais un libellé vide : le code de
    // référence est laid mais cliquable et identifiable (symptôme de BUG-002).
    nom: noms.get(key) ?? row.ref_code,
    rarity: row.rarity,
    score: row.score,
    blasonUrl: asset?.blasonUrl ?? null,
    blasonCredit: asset?.blasonCredit ?? null,
    badge: row.id === null ? null : (badges.get(row.id) ?? null),
  };
}

async function loadCardRows(exec: Executor, ids: string[]): Promise<Map<string, WeekCardRow>> {
  if (ids.length === 0) {
    return new Map();
  }
  const rows = await exec
    .selectFrom('user_cards')
    .select(['id', 'category', 'ref_code', 'rarity', 'score'])
    .where('id', 'in', ids)
    .execute();
  const cards = new Map<string, WeekCardRow>();
  for (const row of rows) {
    // Un Tableau ne contient jamais de monument : la garde refuse aussi une
    // ligne corrompue plutôt que de la faire entrer dans un classement.
    if (!isCardCategory(row.category)) continue;
    cards.set(row.id, {
      id: row.id,
      category: row.category,
      ref_code: row.ref_code,
      rarity: requireRarity(row.rarity),
      score: requireScore(row.score),
    });
  }
  return cards;
}

/** Les identifiants des cartes posées dans les tableaux, sans doublon. */
function slotCardIdsOf(rows: readonly WeekRow[]): string[] {
  const cardIds = rows.flatMap((row) =>
    TABLEAU_SLOTS.flatMap((slot) => {
      const id = row[SLOT_COLUMNS[slot]];
      return id === null ? [] : [id];
    }),
  );
  return [...new Set(cardIds)];
}

/** Les couronnes déjà posées, indexées par `user_id\0signature`. */
async function loadCrowns(exec: Executor, userIds: string[]): Promise<Map<string, string>> {
  const crowns = new Map<string, string>();
  if (userIds.length === 0) return crowns;

  const crownRows = await exec
    .selectFrom('tableau_compositions')
    .select(['user_id', 'signature', 'last_crowned_period'])
    .where('user_id', 'in', userIds)
    .where('last_crowned_period', 'is not', null)
    .execute();
  for (const row of crownRows) {
    if (row.last_crowned_period !== null) {
      crowns.set(`${row.user_id}\u0000${row.signature}`, row.last_crowned_period);
    }
  }
  return crowns;
}

/** Les quatre cartes d'un tableau, résolues depuis le lot déjà chargé. */
function cardsBySlotOf(
  row: WeekRow,
  cardsById: Map<string, WeekCardRow>,
): Record<TableauSlot, WeekCardRow | null> {
  const cardsBySlot = {} as Record<TableauSlot, WeekCardRow | null>;
  for (const slot of TABLEAU_SLOTS) {
    const id = row[SLOT_COLUMNS[slot]];
    cardsBySlot[slot] = id === null ? null : (cardsById.get(id) ?? null);
  }
  return cardsBySlot;
}

/**
 * Une composition couronnée dans la fenêtre de verrou est écartée, joueur par joueur.
 *
 * Une couronne posée pendant la semaine `label` ne peut provenir que du règlement de
 * cette même semaine (WEEK puis THEME) : elle vaut pour les semaines suivantes, jamais
 * pour les classements de `label`, sinon le second règlement (et toute relecture)
 * perdrait les gagnants du premier.
 */
function isEligibleForWeek(
  row: WeekRow,
  cardsBySlot: Record<TableauSlot, WeekCardRow | null>,
  crowns: Map<string, string>,
  label: string,
  config: PalmaresConfig,
): boolean {
  const signature = tableauSignature(TABLEAU_SLOTS.map((slot) => cardsBySlot[slot]));
  const crown = crowns.get(`${row.user_id}\u0000${signature}`) ?? null;
  if (crown === label) {
    return true;
  }
  return eligibilityOf(crown, label, config).eligible;
}

/**
 * Les initiales des trois types géographiques d'un tableau, pour le prédicat du thème. La rue
 * n'y entre jamais ; une carte absente ou sans référentiel donne `null`.
 */
function themeInitialsBySlot(
  cardsBySlot: Record<TableauSlot, WeekCardRow | null>,
  initials: Map<string, string>,
): Partial<Record<PalmaresThemeSlot, string | null>> {
  const result: Partial<Record<PalmaresThemeSlot, string | null>> = {};
  for (const slot of PALMARES_THEME_SLOTS) {
    const card = cardsBySlot[slot];
    result[slot] =
      card === null ? null : (initials.get(`${card.category}:${card.ref_code}`) ?? null);
  }
  return result;
}

/** L'entrée de semaine d'une ligne retenue. */
function toWeekEntry(
  row: WeekRow,
  cardsBySlot: Record<TableauSlot, WeekCardRow | null>,
): WeekEntry {
  return {
    tableauId: row.id,
    name: row.name,
    score: row.score,
    createdAt: row.created_at,
    userId: row.user_id,
    pseudo: row.pseudo ?? row.user_name,
    profilePublic: row.profile_public ?? true,
    title: secretTitle(row.title ?? null),
    cardsBySlot,
  };
}

/**
 * Collecte le classement d'une semaine ISO. **Une entrée par joueur** : son
 * meilleur tableau **éligible**, dans l'ordre `score desc, created_at asc, id asc`
 * (un seul `ORDER BY` serveur). Les compositions couronnées dans la fenêtre de
 * verrou sont écartées, joueur par joueur — la couronne est personnelle.
 *
 * `limit` ne borne que les entrées rendues, jamais le total : celui-ci compte des
 * **joueurs distincts**.
 */
export async function collectWeekEntries(
  exec: Executor,
  label: string,
  limit: number,
  config?: PalmaresConfig,
  theme?: PalmaresTheme | null,
): Promise<WeekCollection> {
  const range = weekRangeOfLabel(label);
  const palmaresConfig = config ?? (await readPalmaresConfig(exec));

  const rows: WeekRow[] = await exec
    .selectFrom('tableaux')
    .innerJoin('user', 'user.id', 'tableaux.user_id')
    .leftJoin('user_profiles', 'user_profiles.user_id', 'tableaux.user_id')
    .select([
      'tableaux.id',
      'tableaux.name',
      'tableaux.score',
      'tableaux.created_at',
      'tableaux.user_id',
      'tableaux.region_card_id',
      'tableaux.departement_card_id',
      'tableaux.commune_card_id',
      'tableaux.rue_card_id',
      'user.pseudo',
      'user.name as user_name',
      'user_profiles.profile_public',
      'user_profiles.title',
    ])
    .where('tableaux.created_at', '>=', range.start)
    .where('tableaux.created_at', '<', range.end)
    .orderBy('tableaux.score', 'desc')
    .orderBy('tableaux.created_at', 'asc')
    .orderBy('tableaux.id', 'asc')
    .execute();

  const cardsById = await loadCardRows(exec, slotCardIdsOf(rows));
  const themeInitials =
    theme === undefined || theme === null
      ? null
      : await resolveThemeCardInitials(
          exec,
          theme,
          [...cardsById.values()].map((card) => ({
            category: card.category,
            ref_code: card.ref_code,
          })),
        );

  const userIds = [...new Set(rows.map((row) => row.user_id))];
  const crowns = await loadCrowns(exec, userIds);

  const seen = new Set<string>();
  const entries: WeekEntry[] = [];

  for (const row of rows) {
    if (seen.has(row.user_id)) {
      continue;
    }

    const cardsBySlot = cardsBySlotOf(row, cardsById);
    // La qualification au thème est vérifiée avant le `seen` : un tableau non conforme ne
    // masque jamais le meilleur tableau conforme du même joueur.
    if (
      theme !== undefined &&
      theme !== null &&
      themeInitials !== null &&
      !qualifiesForPalmaresTheme(theme, themeInitialsBySlot(cardsBySlot, themeInitials))
    ) {
      continue;
    }
    if (!isEligibleForWeek(row, cardsBySlot, crowns, label, palmaresConfig)) {
      continue;
    }

    seen.add(row.user_id);
    if (entries.length < limit) {
      entries.push(toWeekEntry(row, cardsBySlot));
    }
  }

  return { label, range, entries, total: seen.size };
}

/**
 * Les deux énumérations fermées, écrites par `user_cards` et relues depuis
 * l'instantané. Le Palmarès reste sur les quatre catégories de jeu : `MONUMENT`
 * n'entre dans aucun Tableau ni classement.
 */
function isCardCategory(value: string): value is Category {
  return value === 'REGION' || value === 'DEPARTEMENT' || value === 'COMMUNE' || value === 'RUE';
}

function isRarity(value: string): value is Rarity {
  return (
    value === 'COMMUNE' ||
    value === 'INHABITUELLE' ||
    value === 'RARE' ||
    value === 'EPIQUE' ||
    value === 'LEGENDAIRE' ||
    value === 'MYTHIQUE'
  );
}

/**
 * Collecte le classement d'un jour UTC, lu par `ticket_reveals` — jamais par
 * `user_cards.acquired_at` : un achat au marché transfère la carte sans réécrire
 * la révélation, qui seule nomme l'auteur vrai du grattage.
 *
 * Le classement lit l'**instantané figé** de la révélation (`card_score`,
 * `card_ref_code`, `card_rarity`, `card_category`), jamais `user_cards` : une
 * carte fusionnée à L'Atelier ne retire pas l'entrée du jour. `card_user_id` ne
 * sert plus qu'à exposer `cardId` ; il est `null` quand la carte n'existe plus,
 * et le lien vers la fiche rend alors 404 — c'est assumé.
 *
 * Une entrée par joueur (sa meilleure carte), **toutes** rendues dans l'ordre du
 * classement (`score desc, revealed_at asc, card_user_id asc`). Les seuls ex æquo
 * du sommet sont exposés à part dans `winners` : c'est cette liste, et elle seule,
 * que le règlement consomme — jamais `entries`, qui contient tous les joueurs.
 */
export async function collectDayEntries(exec: Executor, label: string): Promise<DayCollection> {
  const range = dayRangeOfLabel(label);

  const rows = await exec
    .selectFrom('ticket_reveals as r')
    .innerJoin('tickets as t', 't.id', 'r.ticket_id')
    .innerJoin('user as u', 'u.id', 't.user_id')
    .leftJoin('user_profiles as p', 'p.user_id', 't.user_id')
    .select([
      't.user_id as user_id',
      'u.pseudo as pseudo',
      'u.name as user_name',
      'p.profile_public as profile_public',
      'p.title as title',
      'r.card_user_id as card_user_id',
      'r.card_category as card_category',
      'r.card_ref_code as card_ref_code',
      'r.card_rarity as card_rarity',
      'r.card_score as card_score',
      'r.revealed_at as revealed_at',
    ])
    .where('r.revealed_at', '>=', range.start)
    .where('r.revealed_at', '<', range.end)
    .where('r.card_score', 'is not', null)
    // Même clé qu'avant la migration : pour toute carte vivante,
    // `r.card_user_id` vaut exactement `c.id`. Une carte fusionnée (`null`) se
    // range après les autres, mais deux lignes ne partagent jamais `revealed_at`.
    .orderBy('r.card_score', 'desc')
    .orderBy('r.revealed_at', 'asc')
    .orderBy('r.card_user_id', 'asc')
    .execute();

  const best = new Map<string, DayEntry>();
  for (const row of rows) {
    if (best.has(row.user_id)) {
      continue;
    }
    const { card_category: category, card_ref_code: refCode, card_rarity: rarity } = row;
    const score = row.card_score;
    if (score === null || category === null || refCode === null || rarity === null) {
      continue;
    }
    if (!isCardCategory(category) || !isRarity(rarity)) {
      continue;
    }
    best.set(row.user_id, {
      userId: row.user_id,
      pseudo: row.pseudo ?? row.user_name,
      profilePublic: row.profile_public ?? true,
      title: secretTitle(row.title ?? null),
      score,
      card: {
        // La carte peut être fusionnée : l'identifiant de lien a disparu avec elle.
        id: row.card_user_id,
        category,
        ref_code: refCode,
        rarity,
        score,
      },
      revealedAt: row.revealed_at,
    });
  }

  const all = [...best.values()];
  // La lecture est déjà triée par score décroissant : la première ligne d'un
  // joueur est sa meilleure carte, donc `all` reste monotone.
  const top = all[0]?.score ?? 0;
  const winners = all.filter((entry) => entry.score === top);

  return { label, range, entries: all, winners, total: all.length };
}

/** Les entrées d'une collection de semaine, enrichies en lot (noms, blasons, badges). */
async function buildWeekItems(
  collection: WeekCollection,
  viewerId: string,
): Promise<PalmaresEntry[]> {
  const cardRows: WeekCardRow[] = [];
  const seenCards = new Set<string>();
  for (const entry of collection.entries) {
    for (const slot of TABLEAU_SLOTS) {
      const card = entry.cardsBySlot[slot];
      if (card !== null && !seenCards.has(card.id)) {
        seenCards.add(card.id);
        cardRows.push(card);
      }
    }
  }
  const noms = await resolveCardNoms(db, cardRows);
  // Les blasons de toute la page se résolvent en un appel : jamais une requête par entrée.
  const assets = await resolveCardAssets(db, cardRows);
  const badges = await loadCardBadges(
    db,
    cardRows.map((card) => card.id),
  );

  return collection.entries.map((entry, index) => ({
    rank: index + 1,
    tableauId: entry.tableauId,
    name: entry.name,
    score: entry.score,
    createdAt: entry.createdAt.toISOString(),
    yours: entry.userId === viewerId,
    player: {
      id: entry.userId,
      pseudo: entry.pseudo,
      profilePublic: entry.profilePublic,
      title: entry.title,
    },
    cards: TABLEAU_SLOTS.flatMap((slot) => {
      const card = entry.cardsBySlot[slot];
      return card === null ? [] : [toPalmaresCard(card, noms, assets, badges)];
    }),
    card: null,
  }));
}

/**
 * Le classement d'une semaine ISO, servi depuis `tableaux.score` figé. **La seule
 * implémentation du rang** : le score est lu tel qu'il a été écrit, jamais
 * recalculé, et le départage est un unique `ORDER BY` serveur.
 *
 * L'horloge est résolue **une seule fois** : sans cela, une requête à cheval sur
 * le passage dimanche → lundi pouvait annoncer la semaine 47 avec `current: false`.
 */
export async function loadPalmares(
  isoWeek: IsoWeek | null,
  limit: number,
  viewerId: string,
  now?: Date,
): Promise<Palmares> {
  const instant = now ?? new Date();
  const target = isoWeek ?? isoWeekOf(instant);
  const label = isoWeekLabel(target);

  const range = isoWeekRange(target);
  if (range === null) {
    throw new HttpError(400, 'PALMARES_INVALID_WEEK', `La semaine ${label} n'existe pas.`);
  }

  const collection = await collectWeekEntries(db, label, limit);
  const items = await buildWeekItems(collection, viewerId);

  return {
    period: 'week',
    week: label,
    weekStart: range.start.toISOString(),
    weekEnd: range.end.toISOString(),
    day: null,
    dayStart: null,
    dayEnd: null,
    current: isoWeekLabel(isoWeekOf(instant)) === label,
    theme: null,
    total: collection.total,
    items,
  };
}

/**
 * Le classement du thème de la semaine ISO. Seule la **semaine courante** crée son thème
 * (`ensurePalmaresTheme`) ; une semaine passée ou future ne lit qu'une ligne existante. Sans
 * thème, la réponse garde les bornes de la semaine, `theme: null`, `items: []` et `total: 0`.
 */
export async function loadPalmaresTheme(
  isoWeek: IsoWeek | null,
  limit: number,
  viewerId: string,
  now?: Date,
): Promise<Palmares> {
  const instant = now ?? new Date();
  const target = isoWeek ?? isoWeekOf(instant);
  const label = isoWeekLabel(target);

  const range = isoWeekRange(target);
  if (range === null) {
    throw new HttpError(400, 'PALMARES_INVALID_WEEK', `La semaine ${label} n'existe pas.`);
  }

  const current = isoWeekLabel(isoWeekOf(instant)) === label;
  const theme = current ? await ensurePalmaresTheme(db, label) : await readPalmaresTheme(db, label);

  const base = {
    period: 'theme' as const,
    week: label,
    weekStart: range.start.toISOString(),
    weekEnd: range.end.toISOString(),
    day: null,
    dayStart: null,
    dayEnd: null,
    current,
  };

  if (theme === null) {
    return { ...base, theme: null, total: 0, items: [] };
  }

  const collection = await collectWeekEntries(db, label, limit, undefined, theme);
  const items = await buildWeekItems(collection, viewerId);

  return { ...base, theme, total: collection.total, items };
}

/**
 * Le classement du jour UTC : **tous** les joueurs, chacun avec sa meilleure
 * carte, dans l'ordre du serveur. Aucun plafond, aucun numéro de rang affiché.
 *
 * Le rang est un rang de compétition (les ex æquo partagent celui du premier),
 * calculé ici pour que le web n'ait jamais à trier ni à numéroter.
 */
export async function loadPalmaresDay(now: Date, viewerId: string): Promise<Palmares> {
  const label = utcDay(now);
  const collection = await collectDayEntries(db, label);
  const entries = collection.entries;

  const cardRows = entries.map((entry) => entry.card);
  const noms = await resolveCardNoms(db, cardRows);
  const assets = await resolveCardAssets(db, cardRows);
  // Une carte fusionnée n'a plus d'identifiant : elle n'entre pas dans la requête.
  const badges = await loadCardBadges(
    db,
    cardRows.map((card) => card.id).filter((id): id is string => id !== null),
  );

  const items: PalmaresEntry[] = [];
  let rank = 0;
  let previousScore: number | null = null;
  for (const [index, entry] of entries.entries()) {
    if (previousScore === null || entry.score !== previousScore) {
      rank = index + 1;
      previousScore = entry.score;
    }

    const card = toPalmaresCard(entry.card, noms, assets, badges);
    items.push({
      // Une entrée du jour n'est pas un tableau : la source est la carte, portée
      // à part. `tableauId` reste vide plutôt que de mentir sur l'objet gagnant.
      rank,
      tableauId: '',
      name: card.nom,
      score: entry.score,
      createdAt: entry.revealedAt.toISOString(),
      yours: entry.userId === viewerId,
      player: {
        id: entry.userId,
        pseudo: entry.pseudo,
        profilePublic: entry.profilePublic,
        title: entry.title,
      },
      cards: [card],
      card,
    });
  }

  const week = isoWeekOf(collection.range.start);
  const weekRange = isoWeekRange(week);
  if (weekRange === null) {
    throw new Error('le jour rendu appartient toujours à une semaine ISO');
  }

  return {
    period: 'day',
    week: isoWeekLabel(week),
    weekStart: weekRange.start.toISOString(),
    weekEnd: weekRange.end.toISOString(),
    day: label,
    dayStart: collection.range.start.toISOString(),
    dayEnd: collection.range.end.toISOString(),
    current: utcDay(now) === label,
    theme: null,
    total: collection.total,
    items,
  };
}
