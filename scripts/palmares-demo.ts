/**
 * Données de démonstration du Palmarès, pour la base de développement.
 *
 * Le classement ne lit que `tableaux.score` et `ticket_reveals` : ce script pose
 * quatre comptes jetables, leurs cartes réelles — raretés et scores lus dans le
 * référentiel — et quatre tableaux dont le score vient d'`evaluateTableau`, jamais
 * d'une constante. Il ajoute un podium de la semaine précédente déjà réglé
 * (compositions couronnées, badges, primes en écus et charges bonus), une égalité
 * au sommet du jour (deux révélations de même score, deux primes quotidiennes) et,
 * sur `--attach`, un tableau, des badges posés sur ses cartes et ses tableaux, et
 * des charges bonus au compte réel visé.
 *
 * Tout ce qu'il écrit est reconnaissable : les tableaux portent le préfixe
 * `Démo — `, les comptes `demo-palmares-*@hexamap.local`. Chaque exécution
 * supprime **ses** lignes avant de les réécrire, et `--clear` ne touche rien
 * d'autre.
 */

// Chemins relatifs, pas les noms de paquets : `scripts/` n'est pas un workspace,
// donc `bun run scripts/palmares-demo.ts` ne résout pas `@hexamap/*` depuis la
// racine — alors que `packages/*` résout ses propres dépendances normalement.
import { createDb, sql } from '../packages/db/src/index';
import {
  addWeeks,
  type Category,
  currentWeekLabel,
  departementPopulationBonus,
  editionScore,
  evaluateTableau,
  isoWeekRange,
  type PalmaresBadgeKey,
  RARITY_LABELS,
  type Rarity,
  type TableauGeography,
  type TableauScores,
  tableauSignature,
  utcDay,
} from '../packages/shared/src/index';

const NAME_PREFIX = 'Démo — ';
const DEMO_EMAIL_LIKE = 'demo-palmares-%@hexamap.local';
const PLAYER_COUNT = 4;
/** Quatre profils pour la semaine courante, trois de plus pour le podium passé. */
const PROFILE_COUNT = PLAYER_COUNT + 3;
const REGION_RARITIES: readonly Rarity[] = [
  'LEGENDAIRE',
  'RARE',
  'EPIQUE',
  'MYTHIQUE',
  'INHABITUELLE',
  'RARE',
  'LEGENDAIRE',
];
const DEPARTEMENT_RARITIES: readonly Rarity[] = [
  'EPIQUE',
  'LEGENDAIRE',
  'MYTHIQUE',
  'RARE',
  'INHABITUELLE',
  'EPIQUE',
  'RARE',
];
const DEMO_PSEUDOS: readonly string[] = ['Camille', 'Étienne', 'Marguerite', 'Gaspard'];
const SLOT_ORDER = ['REGION', 'DEPARTEMENT', 'COMMUNE', 'RUE'] as const;

/** Charges bonus ajoutées au compte passé en `--attach`, et retirées au nettoyage. */
const ATTACH_BONUS_CHARGES = 2;
/** Semaines reculées du badge posé sur le compte attaché : jamais le podium courant. */
const ATTACH_BADGE_OFFSET_WEEKS = -2;

/**
 * Badges de **jour** posés sur les cartes du compte attaché : trois jours passés,
 * un métal par jour. La carte la mieux notée porte l'or, la suivante l'argent, la
 * troisième le bronze — l'appariement est fixe, jamais tiré au sort.
 */
const ATTACH_DAY_BADGES: readonly { offsetDays: number; badgeKey: PalmaresBadgeKey }[] = [
  { offsetDays: -3, badgeKey: 'OR' },
  { offsetDays: -4, badgeKey: 'ARGENT' },
  { offsetDays: -5, badgeKey: 'BRONZE' },
];

/**
 * Badges de **semaine** posés sur les tableaux du compte attaché. Le plus récent
 * porte l'or, le suivant l'argent ; l'argent de `S−2`, déjà posé par la
 * démonstration, reste en place.
 */
const ATTACH_WEEK_BADGES: readonly { offsetWeeks: number; badgeKey: PalmaresBadgeKey }[] = [
  { offsetWeeks: -3, badgeKey: 'OR' },
  { offsetWeeks: -4, badgeKey: 'ARGENT' },
];

const DEFAULT_START_CHARGES = 6;
const DEFAULT_WEEKLY_ECUS = [60, 30, 10] as const;
const DEFAULT_WEEKLY_CHARGES = [3, 1, 0] as const;
const DEFAULT_DAILY_ECUS = 10;

const MS_PER_DAY = 86_400_000;

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error('[palmares-demo] DATABASE_URL manquant');
  process.exit(1);
}

if (process.env.NODE_ENV === 'production') {
  console.error('[palmares-demo] refusé : NODE_ENV=production');
  process.exit(1);
}

const loweredUrl = databaseUrl.toLowerCase();

if (loweredUrl.includes('_e2e') || loweredUrl.includes('test')) {
  console.error('[palmares-demo] refusé : cette URL désigne une base de test ou E2E');
  process.exit(1);
}

const args = process.argv.slice(2);
const clearOnly = args.includes('--clear');
const attachIndex = args.indexOf('--attach');
const attachIdent = attachIndex === -1 ? null : (args[attachIndex + 1] ?? null);

if (attachIndex !== -1 && (attachIdent === null || attachIdent.startsWith('--'))) {
  console.error('[palmares-demo] --attach attend un courriel ou un pseudo');
  process.exit(1);
}

type Db = ReturnType<typeof createDb>;
type Trx = Parameters<Parameters<ReturnType<Db['transaction']>['execute']>[0]>[0];
type Exec = Db | Trx;

interface Profile {
  regionCode: string;
  regionNom: string;
  regionRarity: Rarity;
  departementCode: string;
  departementNom: string;
  departementPopulation: number;
  departementRarity: Rarity;
  communeCode: string;
  communeNom: string;
  communeRarete: Rarity;
  communeScore: number;
  rueId: string;
  rueNom: string;
  rueRarete: Rarity;
  rueScore: number;
  /** `true` seulement quand `commune_odonymes` atteste le lien (§2.5). */
  rueInCommune: boolean;
}

interface DemoCard {
  id: string;
  category: Category;
  refCode: string;
  nom: string;
  rarity: Rarity;
  score: number;
}

interface DemoPlayer {
  id: string;
  email: string;
  pseudo: string;
  profile: Profile;
  cards: DemoCard[];
}

interface TableauPlan {
  id: string;
  name: string;
  userId: string;
  cards: DemoCard[];
  score: number;
  createdAt: Date;
}

/** Un badge à poser sur le compte attaché, apparié à son objet et à sa période. */
interface AttachBadgeSeed {
  periodKind: 'WEEK' | 'DAY';
  periodLabel: string;
  badgeKey: PalmaresBadgeKey;
  sourceTableauId: string | null;
  sourceCardId: string | null;
}

interface AttachResult {
  plan: Omit<TableauPlan, 'id' | 'createdAt'> | null;
  badges: AttachBadgeSeed[];
  message: string;
}

/** Les cartes du référentiel, lues en base pour la démonstration. */
interface TieCommune {
  code: string;
  nom: string;
  rarete: Rarity;
  score: number;
}

const formatScore = (value: number): string => value.toLocaleString('fr-FR');

const cardOf = (cards: readonly DemoCard[], category: Category): DemoCard | undefined =>
  cards.find((card) => card.category === category);

const cardIdOf = (cards: readonly DemoCard[], category: Category): string | null =>
  cardOf(cards, category)?.id ?? null;

const tableauScores = (cards: readonly DemoCard[]): TableauScores => {
  const scoreOf = (category: Category): number => cardOf(cards, category)?.score ?? 0;

  return {
    region: scoreOf('REGION'),
    departement: scoreOf('DEPARTEMENT'),
    commune: scoreOf('COMMUNE'),
    rue: scoreOf('RUE'),
  };
};

function buildCards(profile: Profile): DemoCard[] {
  return [
    {
      id: crypto.randomUUID(),
      category: 'REGION',
      refCode: profile.regionCode,
      nom: profile.regionNom,
      rarity: profile.regionRarity,
      score: editionScore(profile.regionRarity),
    },
    {
      id: crypto.randomUUID(),
      category: 'DEPARTEMENT',
      refCode: profile.departementCode,
      nom: profile.departementNom,
      rarity: profile.departementRarity,
      score:
        editionScore(profile.departementRarity) +
        departementPopulationBonus(profile.departementPopulation),
    },
    {
      id: crypto.randomUUID(),
      category: 'COMMUNE',
      refCode: profile.communeCode,
      nom: profile.communeNom,
      rarity: profile.communeRarete,
      score: profile.communeScore,
    },
    {
      id: crypto.randomUUID(),
      category: 'RUE',
      refCode: profile.rueId,
      nom: profile.rueNom,
      rarity: profile.rueRarete,
      score: profile.rueScore,
    },
  ];
}

function profileGeography(profile: Profile): TableauGeography {
  return {
    regionCode: profile.regionCode,
    departementCode: profile.departementCode,
    departementRegionCode: profile.regionCode,
    communeInsee: profile.communeCode,
    communeDepartementCode: profile.departementCode,
    rueOdonymeId: profile.rueId,
    rueInCommune: profile.rueInCommune,
  };
}

async function selectProfiles(db: Db): Promise<Profile[]> {
  // La base de développement ne porte que les liens `commune_odonymes` des
  // fixtures E2E : on part donc des communes réelles les plus peuplées, et on
  // lit le lien rue ↔ commune au lieu de le supposer.
  const communes = await db
    .selectFrom('ref_communes')
    .select(['code_insee', 'nom', 'code_departement', 'code_region', 'rarete', 'score_base'])
    .where('blason_url', 'is not', null)
    .where('population', '>=', 50_000)
    // Les fixtures E2E fuient en base de développement (BUG-001) : leurs communes
    // portent des populations de 900 000 hab. et squatteraient tout le classement.
    .where('code_insee', 'not like', 'E2E%')
    .where('code_departement', 'not like', 'E2E%')
    .where('code_region', 'not like', 'E2E%')
    .orderBy('population', 'desc')
    .orderBy('code_insee', 'asc')
    .execute();

  const profiles: Profile[] = [];
  const usedRegions = new Set<string>();

  for (const commune of communes) {
    if (usedRegions.has(commune.code_region)) {
      continue;
    }

    const region = await db
      .selectFrom('ref_regions')
      .select(['code', 'nom'])
      .where('code', '=', commune.code_region)
      .executeTakeFirst();

    const departement = await db
      .selectFrom('ref_departements')
      .select(['code', 'nom', 'code_region', 'population'])
      .where('code', '=', commune.code_departement)
      .executeTakeFirst();

    if (!region || !departement) {
      continue;
    }

    const linked = await db
      .selectFrom('commune_odonymes')
      .innerJoin('ref_odonymes', 'ref_odonymes.id', 'commune_odonymes.odonyme_id')
      .select([
        'ref_odonymes.id as id',
        'ref_odonymes.nom_affichage as nom',
        'ref_odonymes.rarete as rarete',
        'ref_odonymes.score_base as score',
      ])
      .where('commune_odonymes.code_insee', '=', commune.code_insee)
      .orderBy('ref_odonymes.nb_communes', 'asc')
      .orderBy('ref_odonymes.id', 'asc')
      .limit(1)
      .executeTakeFirst();

    // Sans lien attesté, la rue reste une vraie rue du référentiel — un nom rare,
    // donc une planche lisible — mais l'alignement ne la compte pas.
    const rue =
      linked ??
      (await db
        .selectFrom('ref_odonymes')
        .select(['id', 'nom_affichage as nom', 'rarete', 'score_base as score'])
        .where('nb_communes', '<=', 4)
        .where('nom_affichage', 'not like', '%E2E%')
        // Tri déterministe : le tirage aléatoire rendait le score, donc le rang
        // et le versement, différents d'une exécution à l'autre.
        .orderBy('nb_communes', 'asc')
        .orderBy('id', 'asc')
        .limit(1)
        .executeTakeFirst());

    if (!rue) {
      continue;
    }

    const index = profiles.length;
    profiles.push({
      regionCode: region.code,
      regionNom: region.nom,
      regionRarity: REGION_RARITIES[index] ?? 'RARE',
      departementCode: departement.code,
      departementNom: departement.nom,
      departementPopulation: departement.population,
      departementRarity: DEPARTEMENT_RARITIES[index] ?? 'RARE',
      communeCode: commune.code_insee,
      communeNom: commune.nom,
      communeRarete: commune.rarete,
      communeScore: commune.score_base,
      rueId: rue.id,
      rueNom: rue.nom,
      rueRarete: rue.rarete,
      rueScore: rue.score,
      rueInCommune: linked !== undefined,
    });
    usedRegions.add(commune.code_region);

    if (profiles.length === PROFILE_COUNT) {
      break;
    }
  }

  if (profiles.length < PLAYER_COUNT) {
    throw new Error(
      `référentiel insuffisant : ${profiles.length} profil(s) complet(s) sur ${PLAYER_COUNT}`,
    );
  }

  if (profiles.length < PROFILE_COUNT) {
    throw new Error(
      `référentiel insuffisant pour le podium passé : ${profiles.length} profil(s) complet(s) sur ${PROFILE_COUNT}`,
    );
  }

  return profiles;
}

/**
 * La carte de l'égalité du jour : la commune réelle au plus haut score du
 * référentiel, hors fixtures E2E. Deux joueurs en reçoivent chacun une copie,
 * donc deux `user_cards` de même score — c'est la mécanique des ex æquo du jour.
 */
async function selectTieCommune(db: Db): Promise<TieCommune> {
  const commune = await db
    .selectFrom('ref_communes')
    .select(['code_insee', 'nom', 'rarete', 'score_base'])
    .where('code_insee', 'not like', 'E2E%')
    .where('code_departement', 'not like', 'E2E%')
    .where('code_region', 'not like', 'E2E%')
    .orderBy('score_base', 'desc')
    .orderBy('code_insee', 'asc')
    .limit(1)
    .executeTakeFirst();

  if (!commune) {
    throw new Error('référentiel vide : aucune commune réelle pour l’égalité du jour');
  }

  return {
    code: commune.code_insee,
    nom: commune.nom,
    rarete: commune.rarete,
    score: commune.score_base,
  };
}

/**
 * Les libellés exacts que `--attach` écrit : trois jours et trois semaines. Ce
 * sont les seuls que le nettoyage retire, et rien d'autre : un badge réel du
 * compte survit à `--clear`.
 */
function attachBadgeLabels(now: Date): { days: string[]; weeks: string[] } {
  const days = ATTACH_DAY_BADGES.map(({ offsetDays }) =>
    utcDay(new Date(now.getTime() + offsetDays * MS_PER_DAY)),
  );
  const current = currentWeekLabel(now);
  const weeks = [
    ...ATTACH_WEEK_BADGES.map(({ offsetWeeks }) => addWeeks(current, offsetWeeks)),
    addWeeks(current, ATTACH_BADGE_OFFSET_WEEKS),
  ];
  return { days, weeks };
}

/** Retire les seuls badges que ce script pose, désignés par `(période, libellé)`. */
async function clearAttachBadges(exec: Exec, userId: string, now: Date): Promise<void> {
  const { days, weeks } = attachBadgeLabels(now);
  await exec
    .deleteFrom('user_badges')
    .where('user_id', '=', userId)
    .where((eb) =>
      eb.or([
        eb.and([eb('period_kind', '=', 'DAY'), eb('period_label', 'in', days)]),
        eb.and([eb('period_kind', '=', 'WEEK'), eb('period_label', 'in', weeks)]),
      ]),
    )
    .execute();
}

async function resolveAttachPlan(db: Db, ident: string, now: Date): Promise<AttachResult> {
  const target = await db
    .selectFrom('user')
    .select(['id', 'pseudo', 'email', 'name'])
    .where((eb) => eb.or([eb('email', '=', ident), eb('pseudo', '=', ident)]))
    .executeTakeFirst();

  if (!target) {
    return { plan: null, badges: [], message: `aucun compte pour « ${ident} »` };
  }

  const label = target.pseudo ?? target.email;

  const cards = await db
    .selectFrom('user_cards')
    .select(['id', 'category', 'ref_code', 'rarity', 'score'])
    .where('user_id', '=', target.id)
    .where('locked', '=', false)
    .execute();

  type ScoredGameCard = (typeof cards)[number] & { rarity: Rarity; score: number };
  const isScoredGameCard = (card: (typeof cards)[number]): card is ScoredGameCard =>
    card.rarity !== null && card.score !== null;

  const best = (category: Category) =>
    cards
      .filter((card) => card.category === category)
      .filter(isScoredGameCard)
      .reduce<ScoredGameCard | null>(
        (top, card) => (top === null || card.score > top.score ? card : top),
        null,
      );

  const region = best('REGION');
  const departement = best('DEPARTEMENT');
  const commune = best('COMMUNE');
  const rue = best('RUE');

  const missing = [
    region ? null : 'Région',
    departement ? null : 'Département',
    commune ? null : 'Commune',
    rue ? null : 'Rue',
  ].filter((entry): entry is string => entry !== null);

  if (!region || !departement || !commune || !rue) {
    return {
      plan: null,
      badges: [],
      message: `aucun tableau composé pour ${label} : aucune carte ${missing.join(', ')}`,
    };
  }

  const departementRef = await db
    .selectFrom('ref_departements')
    .select(['nom', 'code_region'])
    .where('code', '=', departement.ref_code)
    .executeTakeFirst();

  const communeRef = await db
    .selectFrom('ref_communes')
    .select(['nom', 'code_departement'])
    .where('code_insee', '=', commune.ref_code)
    .executeTakeFirst();

  const regionRef = await db
    .selectFrom('ref_regions')
    .select(['nom'])
    .where('code', '=', region.ref_code)
    .executeTakeFirst();

  const rueRef = await db
    .selectFrom('ref_odonymes')
    .select(['nom_affichage'])
    .where('id', '=', rue.ref_code)
    .executeTakeFirst();

  const link = await db
    .selectFrom('commune_odonymes')
    .select('odonyme_id')
    .where('code_insee', '=', commune.ref_code)
    .where('odonyme_id', '=', rue.ref_code)
    .executeTakeFirst();

  const detail: DemoCard[] = [
    {
      id: region.id,
      category: 'REGION',
      refCode: region.ref_code,
      nom: regionRef?.nom ?? region.ref_code,
      rarity: region.rarity,
      score: region.score,
    },
    {
      id: departement.id,
      category: 'DEPARTEMENT',
      refCode: departement.ref_code,
      nom: departementRef?.nom ?? departement.ref_code,
      rarity: departement.rarity,
      score: departement.score,
    },
    {
      id: commune.id,
      category: 'COMMUNE',
      refCode: commune.ref_code,
      nom: communeRef?.nom ?? commune.ref_code,
      rarity: commune.rarity,
      score: commune.score,
    },
    {
      id: rue.id,
      category: 'RUE',
      refCode: rue.ref_code,
      nom: rueRef?.nom_affichage ?? rue.ref_code,
      rarity: rue.rarity,
      score: rue.score,
    },
  ];

  // La rue est le seul lien que le client ne sait pas trancher (§2.5) : il est
  // lu dans `commune_odonymes`, jamais déduit d'un nom.
  const geography: TableauGeography = {
    regionCode: region.ref_code,
    departementCode: departement.ref_code,
    departementRegionCode: departementRef?.code_region ?? null,
    communeInsee: commune.ref_code,
    communeDepartementCode: communeRef?.code_departement ?? null,
    rueOdonymeId: rue.ref_code,
    rueInCommune: link !== undefined,
  };

  // Les objets badgés sont **déterministes** : ses trois meilleures cartes par
  // score puis identifiant, et ses deux tableaux les plus récents — les tableaux
  // de démonstration (`Démo — `) sont écartés, puisque celui de `--attach` est
  // supprimé puis réinséré à chaque exécution.
  const badgeCards = await db
    .selectFrom('user_cards')
    .select(['id'])
    .where('user_id', '=', target.id)
    .orderBy('score', 'desc')
    .orderBy('id', 'asc')
    .limit(ATTACH_DAY_BADGES.length)
    .execute();

  const badgeTableaux = await db
    .selectFrom('tableaux')
    .select(['id'])
    .where('user_id', '=', target.id)
    .where('name', 'not like', `${NAME_PREFIX}%`)
    .orderBy('created_at', 'desc')
    .orderBy('id', 'asc')
    .limit(ATTACH_WEEK_BADGES.length)
    .execute();

  const { days, weeks } = attachBadgeLabels(now);
  const badges: AttachBadgeSeed[] = [];

  for (const [index, spec] of ATTACH_DAY_BADGES.entries()) {
    const card = badgeCards[index];
    const periodLabel = days[index];
    if (!card || !periodLabel) {
      continue;
    }
    badges.push({
      periodKind: 'DAY',
      periodLabel,
      badgeKey: spec.badgeKey,
      sourceTableauId: null,
      sourceCardId: card.id,
    });
  }

  for (const [index, spec] of ATTACH_WEEK_BADGES.entries()) {
    const tableau = badgeTableaux[index];
    const periodLabel = weeks[index];
    if (!tableau || !periodLabel) {
      continue;
    }
    badges.push({
      periodKind: 'WEEK',
      periodLabel,
      badgeKey: spec.badgeKey,
      sourceTableauId: tableau.id,
      sourceCardId: null,
    });
  }

  const dayCount = badges.filter((badge) => badge.periodKind === 'DAY').length;
  const weekCount = badges.filter((badge) => badge.periodKind === 'WEEK').length;

  return {
    plan: {
      name: `${NAME_PREFIX}Vos cartes`,
      userId: target.id,
      cards: detail,
      score: evaluateTableau(tableauScores(detail), geography).total,
    },
    badges,
    message: `un tableau « ${NAME_PREFIX}Vos cartes », ${dayCount} badge(s) de jour sur ses cartes, ${weekCount} badge(s) de semaine sur ses tableaux, un badge Argent (${addWeeks(
      currentWeekLabel(now),
      ATTACH_BADGE_OFFSET_WEEKS,
    )}) et ${ATTACH_BONUS_CHARGES} charges bonus ont été posés pour ${label}`,
  };
}

/** Lit un nombre de `game_config`, avec un repli explicite pour une base de démo. */
async function readConfigNumber(exec: Exec, key: string, fallback: number): Promise<number> {
  const row = await exec
    .selectFrom('game_config')
    .select('value')
    .where('key', '=', key)
    .executeTakeFirst();
  return typeof row?.value === 'number' ? row.value : fallback;
}

function weekRangeOfLabel(label: string): { start: Date; end: Date } {
  const match = /^(\d{4})-W(\d{2})$/.exec(label);
  if (match === null) {
    throw new Error(`libellé de semaine invalide « ${label} »`);
  }
  const range = isoWeekRange({ year: Number(match[1]), week: Number(match[2]) });
  if (range === null) {
    throw new Error(`la semaine « ${label} » n’existe pas`);
  }
  return range;
}

/** Un instant au milieu de la semaine, pour que le tableau tombe dans la bonne. */
function midWeekInstant(label: string): Date {
  const range = weekRangeOfLabel(label);
  return new Date(range.start.getTime() + 3 * MS_PER_DAY + 12 * 3_600_000);
}

interface TicketCellCard {
  category: Category;
  ref_code: string;
  rarity: Rarity;
}

type TicketCell =
  | { kind: 'CARD'; card: TicketCellCard }
  | { kind: 'TREASURE'; card: TicketCellCard };

/**
 * Une grille de 16 cases cohérente : la Pépite en case 0 porte la carte de
 * l'égalité, les quinze autres répètent les cartes du joueur. La grille n'est
 * jamais transmise au client — elle est seulement lisible par un opérateur.
 */
function buildGrid(tieCard: TicketCellCard, cards: readonly DemoCard[]): TicketCell[] {
  const pool: TicketCellCard[] = cards.map((card) => ({
    category: card.category,
    ref_code: card.refCode,
    rarity: card.rarity,
  }));
  if (pool.length === 0) {
    return [{ kind: 'TREASURE', card: tieCard }];
  }

  return Array.from({ length: 16 }, (_, index) =>
    index === 0
      ? { kind: 'TREASURE', card: tieCard }
      : { kind: 'CARD', card: pool[index % pool.length] as TicketCellCard },
  );
}

interface SeedTableau extends TableauPlan {
  composition: unknown;
}

function compositionOf(cards: readonly DemoCard[]): unknown {
  return {
    slots: SLOT_ORDER.map((category) => {
      const card = cardOf(cards, category);
      return card === null || card === undefined
        ? null
        : { category: card.category, refCode: card.refCode, rarity: card.rarity };
    }),
  };
}

function signatureOf(cards: readonly DemoCard[]): string {
  return tableauSignature(
    SLOT_ORDER.map((category) => {
      const card = cardOf(cards, category);
      return card === undefined
        ? null
        : { category: card.category, ref_code: card.refCode, rarity: card.rarity };
    }),
  );
}

const db = createDb(databaseUrl);

async function run(): Promise<void> {
  const profiles = clearOnly ? [] : await selectProfiles(db);
  const tieCommune = clearOnly ? null : await selectTieCommune(db);
  const now = new Date();
  const todayLabel = utcDay(now);
  const currentLabel = currentWeekLabel(now);
  const lastWeekLabel = addWeeks(currentLabel, -1);
  const attachBadgeLabel = addWeeks(currentLabel, ATTACH_BADGE_OFFSET_WEEKS);

  const players: DemoPlayer[] = profiles.slice(0, PLAYER_COUNT).map((profile, index) => ({
    id: crypto.randomUUID(),
    email: `demo-palmares-${index + 1}@hexamap.local`,
    pseudo: DEMO_PSEUDOS[index] ?? `Joueur ${index + 1}`,
    profile,
    cards: buildCards(profile),
  }));

  const currentPlan: SeedTableau[] = [];
  const legacyPlan: SeedTableau[] = [];

  if (!clearOnly) {
    for (const player of players.slice(0, 3)) {
      const score = evaluateTableau(
        tableauScores(player.cards),
        profileGeography(player.profile),
      ).total;

      currentPlan.push({
        id: crypto.randomUUID(),
        name: `${NAME_PREFIX}${player.profile.regionNom} en long et en large`,
        userId: player.id,
        cards: player.cards,
        score,
        createdAt: now,
        composition: compositionOf(player.cards),
      });
    }

    // Le tableau dispersé mélange les profils : les trois liens tombent, le
    // multiplicateur vaut ×1, et le classement montre deux échelles.
    const [first, second, third, fourth] = players;

    if (first && second && third && fourth) {
      const regionCard = cardOf(first.cards, 'REGION');
      const departementCard = cardOf(second.cards, 'DEPARTEMENT');
      const communeCard = cardOf(third.cards, 'COMMUNE');
      const rueCard = cardOf(fourth.cards, 'RUE');

      if (regionCard && departementCard && communeCard && rueCard) {
        const cards = [regionCard, departementCard, communeCard, rueCard];
        const score = evaluateTableau(tableauScores(cards), {
          regionCode: first.profile.regionCode,
          departementCode: second.profile.departementCode,
          departementRegionCode: second.profile.regionCode,
          communeInsee: third.profile.communeCode,
          communeDepartementCode: third.profile.departementCode,
          rueOdonymeId: fourth.profile.rueId,
          rueInCommune: false,
        }).total;

        currentPlan.push({
          id: crypto.randomUUID(),
          name: `${NAME_PREFIX}Itinéraire buissonnier`,
          userId: fourth.id,
          cards,
          score,
          createdAt: now,
          composition: compositionOf(cards),
        });
      }
    }

    // Le podium de la semaine précédente : trois compositions **différentes** de
    // celles de la semaine courante, sinon leur couronne rendrait aussi les
    // tableaux courants inéligibles (la couronne est personnelle par signature).
    const legacyCreatedAt = midWeekInstant(lastWeekLabel);
    for (const [index, player] of players.slice(0, 3).entries()) {
      const profile = profiles[PLAYER_COUNT + index];
      if (!profile) {
        continue;
      }
      const cards = buildCards(profile);
      const score = evaluateTableau(tableauScores(cards), profileGeography(profile)).total;
      legacyPlan.push({
        id: crypto.randomUUID(),
        name: `${NAME_PREFIX}${profile.regionNom}, la semaine passée`,
        userId: player.id,
        cards,
        score,
        createdAt: legacyCreatedAt,
        composition: compositionOf(cards),
      });
    }
  }

  // Tri stable : à score égal, l'ordre des joueurs reste celui du script, sinon
  // deux exécutions pourraient échanger les 60 et 30 écus.
  const legacyRanked = [...legacyPlan].sort((left, right) => right.score - left.score);

  // Les cartes de l'égalité du jour : une copie de la même commune réelle pour
  // deux joueurs distincts, donc deux scores égaux au sommet.
  const tieCards: DemoCard[] = [];
  if (!clearOnly && tieCommune && players[0] && players[1]) {
    const copy = (): DemoCard => ({
      id: crypto.randomUUID(),
      category: 'COMMUNE',
      refCode: tieCommune.code,
      nom: tieCommune.nom,
      rarity: tieCommune.rarete,
      score: tieCommune.score,
    });
    tieCards.push(copy(), copy());
  }

  let attach: AttachResult | null = null;
  let attachPlan: TableauPlan | null = null;

  if (!clearOnly && attachIdent) {
    attach = await resolveAttachPlan(db, attachIdent, now);
    if (attach.plan) {
      // Le tableau de démonstration est supprimé puis réinséré à chaque
      // exécution : réutiliser l'identifiant déjà en base garde le badge `S−2`
      // stable d'une exécution à l'autre. Sa date, elle, est réécrite.
      const previous = await db
        .selectFrom('tableaux')
        .select(['id'])
        .where('user_id', '=', attach.plan.userId)
        .where('name', '=', `${NAME_PREFIX}Vos cartes`)
        .orderBy('created_at', 'desc')
        .executeTakeFirst();
      attachPlan = {
        ...attach.plan,
        id: previous?.id ?? crypto.randomUUID(),
        createdAt: now,
      };
    }
  }

  const startCharges = clearOnly
    ? DEFAULT_START_CHARGES
    : await readConfigNumber(db, 'SCRATCH_START_CHARGES', DEFAULT_START_CHARGES);
  const weeklyEcus = clearOnly
    ? [...DEFAULT_WEEKLY_ECUS]
    : [
        await readConfigNumber(db, 'PALMARES_WEEKLY_ECUS_1', DEFAULT_WEEKLY_ECUS[0]),
        await readConfigNumber(db, 'PALMARES_WEEKLY_ECUS_2', DEFAULT_WEEKLY_ECUS[1]),
        await readConfigNumber(db, 'PALMARES_WEEKLY_ECUS_3', DEFAULT_WEEKLY_ECUS[2]),
      ];
  const weeklyCharges = clearOnly
    ? [...DEFAULT_WEEKLY_CHARGES]
    : [
        await readConfigNumber(db, 'PALMARES_WEEKLY_CHARGES_1', DEFAULT_WEEKLY_CHARGES[0]),
        await readConfigNumber(db, 'PALMARES_WEEKLY_CHARGES_2', DEFAULT_WEEKLY_CHARGES[1]),
      ];
  const dailyEcus = clearOnly
    ? DEFAULT_DAILY_ECUS
    : await readConfigNumber(db, 'PALMARES_DAILY_ECUS', DEFAULT_DAILY_ECUS);

  const weekWinners = legacyRanked.slice(0, 3).map((seed, index) => ({
    rank: index + 1,
    userId: seed.userId,
    tableauId: seed.id,
    score: seed.score,
  }));
  const dayWinners =
    tieCommune && players[0] && players[1] && tieCards[0] && tieCards[1]
      ? [
          {
            rank: 1,
            userId: players[0].id,
            cardId: tieCards[0].id,
            score: tieCommune.score,
          },
          {
            rank: 1,
            userId: players[1].id,
            cardId: tieCards[1].id,
            score: tieCommune.score,
          },
        ]
      : [];

  await db.transaction().execute(async (trx) => {
    const demoUsers = await trx
      .selectFrom('user')
      .select('id')
      .where('email', 'like', DEMO_EMAIL_LIKE)
      .execute();
    const demoIds = demoUsers.map((row) => row.id);
    const demoIdSet = new Set(demoIds);

    const demoTableaux = await trx
      .selectFrom('tableaux')
      .select(['id', 'user_id'])
      .where((eb) =>
        eb.or([
          eb('name', 'like', `${NAME_PREFIX}%`),
          ...(demoIds.length > 0 ? [eb('user_id', 'in', demoIds)] : []),
        ]),
      )
      .execute();
    const tableauIds = demoTableaux.map((row) => row.id);

    // Le badge et les charges bonus du compte attaché ne sont pas portés par un
    // compte de démo : le tableau qu'on lui a composé est le marqueur, lu avant
    // que `on delete set null` n'efface le lien du badge.
    const attachUsers = [
      ...new Set(
        demoTableaux.filter((row) => !demoIdSet.has(row.user_id)).map((row) => row.user_id),
      ),
    ];

    if (tableauIds.length > 0) {
      await trx.deleteFrom('user_badges').where('source_tableau_id', 'in', tableauIds).execute();
    }

    for (const userId of attachUsers) {
      await sql`
        update user_scratch_charges
        set bonus_charges = greatest(0, bonus_charges - ${ATTACH_BONUS_CHARGES})
        where user_id = ${userId}
      `.execute(trx);
    }

    // Les badges posés sur les cartes et les tableaux du compte attaché ne sont
    // liés ni à un tableau de démonstration ni à `--attach` : `--clear` les
    // retrouve donc par le compte qui porte le tableau de démonstration, et les
    // retire par leurs libellés exacts. Aucun autre badge du compte n'est touché.
    const attachOwners = new Set(attachUsers);
    if (attachPlan) {
      attachOwners.add(attachPlan.userId);
    }

    for (const userId of attachOwners) {
      await clearAttachBadges(trx, userId, now);
    }

    // Les règlements de démonstration n'ont pas de clé étrangère vers `"user"` :
    // on ne supprime que ceux dont **tous** les gagnants sont nos comptes jetables.
    const settlements = await trx
      .selectFrom('palmares_settlements')
      .select(['period_kind', 'period_label', 'winners'])
      .execute();
    for (const settlement of settlements) {
      const winners = Array.isArray(settlement.winners) ? settlement.winners : [];
      const owned =
        winners.length > 0 &&
        winners.every((winner) => {
          if (typeof winner !== 'object' || winner === null) {
            return false;
          }
          const userId = (winner as { userId?: unknown }).userId;
          return typeof userId === 'string' && demoIdSet.has(userId);
        });
      // Une période vide de la base de dev (le vrai ordonnanceur a fermé une
      // semaine sans trois joueurs) est remplacée : c'est exactement le trou que
      // ce jeu de démonstration comble. Une période gagnée par de vrais joueurs,
      // elle, n'est jamais touchée.
      const isTargetPeriod =
        (settlement.period_kind === 'WEEK' && settlement.period_label === lastWeekLabel) ||
        (settlement.period_kind === 'DAY' && settlement.period_label === todayLabel);
      if (owned || (isTargetPeriod && winners.length === 0)) {
        await trx
          .deleteFrom('palmares_settlements')
          .where('period_kind', '=', settlement.period_kind)
          .where('period_label', '=', settlement.period_label)
          .execute();
      }
    }

    if (tableauIds.length > 0) {
      await trx.deleteFrom('tableaux').where('id', 'in', tableauIds).execute();
    }

    if (demoIds.length > 0) {
      await trx.deleteFrom('user_cards').where('user_id', 'in', demoIds).execute();
      await trx.deleteFrom('user').where('id', 'in', demoIds).execute();
    }

    if (clearOnly) {
      return;
    }

    // Le solde affiché suit le grand-livre : chaque compte de démo reçoit la somme
    // de ses primes, comme le ferait le règlement réel.
    const ecusByUser = new Map<string, number>();
    const addEcus = (userId: string, delta: number) => {
      ecusByUser.set(userId, (ecusByUser.get(userId) ?? 0) + delta);
    };
    weekWinners.forEach((winner) => {
      addEcus(winner.userId, weeklyEcus[winner.rank - 1] ?? 0);
    });
    dayWinners.forEach((winner) => {
      addEcus(winner.userId, dailyEcus);
    });

    for (const player of players) {
      await trx
        .insertInto('user')
        .values({
          id: player.id,
          name: player.pseudo,
          email: player.email,
          emailVerified: true,
          image: null,
          createdAt: now,
          updatedAt: now,
          pseudo: player.pseudo,
          currency: ecusByUser.get(player.id) ?? 0,
        })
        .execute();
    }

    const cardRows = [
      ...players.flatMap((player) => player.cards.map((card) => ({ card, userId: player.id }))),
      ...legacyPlan.flatMap((seed) => seed.cards.map((card) => ({ card, userId: seed.userId }))),
      ...(tieCards[0] && players[0] ? [{ card: tieCards[0], userId: players[0].id }] : []),
      ...(tieCards[1] && players[1] ? [{ card: tieCards[1], userId: players[1].id }] : []),
    ];

    await trx
      .insertInto('user_cards')
      .values(
        cardRows.map(({ card, userId }) => ({
          id: card.id,
          user_id: userId,
          category: card.category,
          ref_code: card.refCode,
          rarity: card.rarity,
          score: card.score,
          acquired_at: now,
          source: 'REWARD' as const,
          locked: false,
        })),
      )
      .execute();

    const allPlan: SeedTableau[] = [...currentPlan, ...legacyPlan];
    const allTableaux = attachPlan ? [...allPlan, { ...attachPlan, composition: null }] : allPlan;

    if (allTableaux.length > 0) {
      await trx
        .insertInto('tableaux')
        .values(
          allTableaux.map((entry) => ({
            id: entry.id,
            user_id: entry.userId,
            name: entry.name,
            region_card_id: cardIdOf(entry.cards, 'REGION'),
            departement_card_id: cardIdOf(entry.cards, 'DEPARTEMENT'),
            commune_card_id: cardIdOf(entry.cards, 'COMMUNE'),
            rue_card_id: cardIdOf(entry.cards, 'RUE'),
            score: entry.score,
            created_at: entry.createdAt,
          })),
        )
        .execute();
    }

    // Les compositions des comptes de démo. Celle du compte attaché n'est pas
    // écrite : elle porterait sur ses vraies cartes et n'a pas à lui survivre.
    if (allPlan.length > 0) {
      await trx
        .insertInto('tableau_compositions')
        .values(
          allPlan.map((entry) => ({
            user_id: entry.userId,
            signature: signatureOf(entry.cards),
            composition: entry.composition,
          })),
        )
        .execute();
    }

    // Le règlement du podium passé : la couronne est posée sur la composition du
    // tableau gagnant, personnelle par `(user_id, signature)`.
    for (const winner of weekWinners) {
      const seed = legacyRanked[winner.rank - 1];
      if (!seed) {
        continue;
      }
      await trx
        .updateTable('tableau_compositions')
        .set({ last_crowned_period: lastWeekLabel })
        .where('user_id', '=', winner.userId)
        .where('signature', '=', signatureOf(seed.cards))
        .execute();
    }

    if (weekWinners.length > 0) {
      await trx
        .insertInto('palmares_settlements')
        .values({ period_kind: 'WEEK', period_label: lastWeekLabel, winners: weekWinners })
        .onConflict((oc) => oc.doNothing())
        .execute();
    }

    if (dayWinners.length > 0) {
      await trx
        .insertInto('palmares_settlements')
        .values({ period_kind: 'DAY', period_label: todayLabel, winners: dayWinners })
        .onConflict((oc) => oc.doNothing())
        .execute();
    }

    const badgeKeys = ['OR', 'ARGENT', 'BRONZE'] as const;
    for (const winner of weekWinners) {
      await trx
        .insertInto('user_badges')
        .values({
          user_id: winner.userId,
          period_kind: 'WEEK',
          period_label: lastWeekLabel,
          badge_key: badgeKeys[winner.rank - 1] ?? 'BRONZE',
          source_tableau_id: winner.tableauId,
          source_card_id: null,
          earned_at: now,
        })
        .execute();
    }

    for (const winner of dayWinners) {
      await trx
        .insertInto('user_badges')
        .values({
          user_id: winner.userId,
          period_kind: 'DAY',
          period_label: todayLabel,
          badge_key: 'OR',
          source_tableau_id: null,
          source_card_id: winner.cardId,
          earned_at: now,
        })
        .execute();
    }

    for (const winner of weekWinners) {
      const delta = weeklyEcus[winner.rank - 1] ?? 0;
      if (delta === 0) {
        continue;
      }
      await trx
        .insertInto('currency_ledger')
        .values({
          user_id: winner.userId,
          delta,
          reason: `PALMARES_WEEK:${lastWeekLabel}`,
        })
        .execute();
    }

    for (const winner of dayWinners) {
      if (dailyEcus === 0) {
        continue;
      }
      await trx
        .insertInto('currency_ledger')
        .values({
          user_id: winner.userId,
          delta: dailyEcus,
          reason: `PALMARES_DAY:${todayLabel}`,
        })
        .execute();
    }

    // Le carnet à deux seaux : les charges normales au démarrage, les bonus du
    // podium hors plafond et hors régénération.
    for (const winner of weekWinners) {
      const bonus = weeklyCharges[winner.rank - 1] ?? 0;
      if (bonus <= 0) {
        continue;
      }
      await trx
        .insertInto('user_scratch_charges')
        .values({
          user_id: winner.userId,
          charges: startCharges,
          last_regen_at: now,
          bonus_charges: bonus,
        })
        .execute();
    }

    // Les révélations de l'égalité du jour : une carte, un ticket, une case.
    const tieCardA = tieCards[0];
    const tieCardB = tieCards[1];
    if (
      tieCommune &&
      tieCards.length === 2 &&
      tieCardA !== undefined &&
      tieCardB !== undefined &&
      players[0] &&
      players[1]
    ) {
      const ticketOwners = [
        { player: players[0], card: tieCardA },
        { player: players[1], card: tieCardB },
      ] as const;

      for (const { player, card } of ticketOwners) {
        const ticketId = crypto.randomUUID();
        const ticketCard: TicketCellCard = {
          category: card.category,
          ref_code: card.refCode,
          rarity: card.rarity,
        };

        await trx
          .insertInto('tickets')
          .values({
            id: ticketId,
            user_id: player.id,
            status: 'ACTIVE',
            grid: buildGrid(ticketCard, player.cards),
            treasure_index: 0,
            scrapes_remaining: 4,
            renovation_pending: false,
            created_at: now,
            expires_at: null,
          })
          .execute();

        await trx
          .insertInto('ticket_reveals')
          .values({
            ticket_id: ticketId,
            cell_index: 0,
            card_user_id: card.id,
            card_score: card.score,
            card_ref_code: card.refCode,
            card_rarity: card.rarity,
            card_category: card.category,
            distance: 0,
            revealed_at: now,
          })
          .execute();
      }
    }

    if (attachPlan && attach) {
      const attachUserId = attachPlan.userId;

      // Les badges posés sur ses propres cartes et tableaux : trois jours, deux
      // semaines. Les conflits ont été supprimés juste avant, l'`on conflict`
      // n'est qu'une ceinture — deux exécutions laissent le même état.
      if (attach.badges.length > 0) {
        await trx
          .insertInto('user_badges')
          .values(
            attach.badges.map((badge) => ({
              user_id: attachUserId,
              period_kind: badge.periodKind,
              period_label: badge.periodLabel,
              badge_key: badge.badgeKey,
              source_tableau_id: badge.sourceTableauId,
              source_card_id: badge.sourceCardId,
              earned_at: now,
            })),
          )
          .onConflict((oc) => oc.doNothing())
          .execute();
      }

      await trx
        .insertInto('user_badges')
        .values({
          user_id: attachPlan.userId,
          period_kind: 'WEEK',
          period_label: attachBadgeLabel,
          badge_key: 'ARGENT',
          source_tableau_id: attachPlan.id,
          source_card_id: null,
          earned_at: now,
        })
        .onConflict((oc) => oc.doNothing())
        .execute();

      await sql`
        insert into user_scratch_charges (user_id, charges, last_regen_at, bonus_charges)
        values (${attachPlan.userId}, ${startCharges}, ${now}, ${ATTACH_BONUS_CHARGES})
        on conflict (user_id) do update
        set bonus_charges = user_scratch_charges.bonus_charges + ${ATTACH_BONUS_CHARGES}
      `.execute(trx);
    }
  });

  if (clearOnly) {
    console.log('Démo du Palmarès retirée — rien d’autre n’a été touché.');
    return;
  }

  const ranked = [...currentPlan].sort((left, right) => right.score - left.score);

  console.log(
    `Palmarès — ${ranked.length} tableau(x) de démonstration, semaine courante ${currentLabel}`,
  );
  for (const [index, entry] of ranked.entries()) {
    console.log('');
    console.log(`${index + 1}. ${formatScore(entry.score)} pts · ${entry.name}`);

    for (const category of SLOT_ORDER) {
      const card = cardOf(entry.cards, category);
      if (!card) {
        continue;
      }

      const label = `${card.category} · ${card.nom}`;
      const detail = `${RARITY_LABELS[card.rarity]} · ${formatScore(card.score)}`;
      console.log(`   ${label} · ${detail}`);
    }
  }

  console.log('');
  console.log(
    `Semaine ${lastWeekLabel} réglée : ${weekWinners
      .map(
        (winner) =>
          `rang ${winner.rank} · ${formatScore(winner.score)} pts · ${weeklyEcus[winner.rank - 1] ?? 0} écus · ${weeklyCharges[winner.rank - 1] ?? 0} charge(s) bonus`,
      )
      .join(' / ')}`,
  );
  if (tieCommune && dayWinners.length === 2) {
    console.log(
      `Jour ${todayLabel} : égalité au sommet sur ${tieCommune.nom} (${formatScore(tieCommune.score)} pts), ${dayWinners.length} premiers payés ${dailyEcus} écus`,
    );
  }
  if (attach) {
    console.log(attach.message);
  }
  console.log('');
  console.log(
    'Ouvrez /palmares?period=week (ou ?period=day) : semaine courante et égalité du jour.',
  );
  console.log(
    '`--attach <courriel-ou-pseudo>` compose un tableau, pose des badges sur ses cartes et ses tableaux, et des charges bonus.',
  );
  console.log('`--clear` retire ces lignes de démonstration, et rien d’autre.');
}

try {
  await run();
} catch (error) {
  const message = error instanceof Error ? error.message : 'échec inattendu';
  console.error(`[palmares-demo] ${message}`);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
