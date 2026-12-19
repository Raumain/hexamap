import {
  badgePeriodLabel,
  type Category,
  type CommuneOdonymeRef,
  currentWeekLabel,
  evaluateTableau,
  hasConstrainingSelection,
  isTableauCategory,
  slotMatchesCategory,
  TABLEAU_SLOTS,
  type TableauGeography,
  type TableauSlot,
} from '@hexamap/shared';
import { tableauSecrets } from '@hexamap/shared/secrets';
import { Elysia, t } from 'elysia';
import { db } from '../db';
import { requireGameCardFields } from '../lib/card-fields';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import { type CardBadge, loadCardBadges } from '../services/card-detail';
import { type PalmaresConfig, readPalmaresConfig } from '../services/config';
import { cardNomKey, type Executor, resolveCardNoms } from '../services/draw';
import { recordQuestEvent } from '../services/quests';
import { awardReferralMilestone } from '../services/referral';
import { unlockSecrets } from '../services/secrets';
import {
  buildTableauGeography,
  type CardRow,
  eligibilityOf,
  loadCompositionCrowns,
  registerComposition,
  resolveGeography,
  type SelectedCards,
  signatureOfSelected,
} from '../services/tableaux';
import { badgeSchema } from './cards';
import { unlockedSecretSchema } from './secrets';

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

const slotSchema = t.Union([
  t.Literal('REGION'),
  t.Literal('DEPARTEMENT'),
  t.Literal('COMMUNE'),
  t.Literal('RUE'),
]);

const linkKeySchema = t.Union([
  t.Literal('region-departement'),
  t.Literal('departement-commune'),
  t.Literal('commune-rue'),
]);

const slotCardSchema = t.Object(
  {
    id: t.String(),
    category: categorySchema,
    refCode: t.String(),
    nom: t.String(),
    rarity: raritySchema,
    score: t.Integer(),
    locked: t.Boolean(),
  },
  { additionalProperties: false },
);

const tableauCardSchema = t.Object(
  { ...slotCardSchema.properties, slot: slotSchema },
  { additionalProperties: false },
);

/** Carte d'un tableau listé : sa planche, plus le badge de concours qu'elle porte. */
const listedSlotCardSchema = t.Object(
  { ...tableauCardSchema.properties, badge: t.Union([badgeSchema, t.Null()]) },
  { additionalProperties: false },
);

const nullableListedSlotCardSchema = t.Union([listedSlotCardSchema, t.Null()]);

const linkResultSchema = t.Object(
  { key: linkKeySchema, valid: t.Boolean(), label: t.String() },
  { additionalProperties: false },
);

const alignmentSchema = t.Object(
  {
    links: t.Integer(),
    multiplier: t.Number(),
    breakdown: t.Array(linkResultSchema),
  },
  { additionalProperties: false },
);

const geographySchema = t.Object(
  {
    regionCode: t.Union([t.String(), t.Null()]),
    departementCode: t.Union([t.String(), t.Null()]),
    departementRegionCode: t.Union([t.String(), t.Null()]),
    communeInsee: t.Union([t.String(), t.Null()]),
    communeDepartementCode: t.Union([t.String(), t.Null()]),
    rueOdonymeId: t.Union([t.String(), t.Null()]),
    rueInCommune: t.Boolean(),
  },
  { additionalProperties: false },
);

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const eligibilitySchema = t.Object(
  { eligible: t.Boolean(), retryFromPeriod: t.Union([t.String(), t.Null()]) },
  { additionalProperties: false },
);

/** Un tableau écrit : le score figé et l'éligibilité de sa composition. */
const tableauSchema = t.Object(
  {
    id: t.String(),
    name: t.String(),
    createdAt: t.String(),
    cards: t.Object(
      {
        region: tableauCardSchema,
        departement: tableauCardSchema,
        commune: tableauCardSchema,
        rue: tableauCardSchema,
      },
      { additionalProperties: false },
    ),
    alignment: alignmentSchema,
    total: t.Integer(),
    eligibility: eligibilitySchema,
    // Additif : les secrets débloqués par **cette** écriture, tableau vide sinon.
    unlocked: t.Array(unlockedSecretSchema),
  },
  { additionalProperties: false },
);

const tableauResponseSchema = t.Object({ tableau: tableauSchema }, { additionalProperties: false });

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };
const cardNotOwned = {
  code: 'CARD_NOT_OWNED',
  message: 'Carte introuvable dans votre collection.',
};

/** Une carte chargée pour un emplacement : un monument est un refus métier, pas une erreur. */
function requireSlotCard(row: {
  id: string;
  category: CardRow['category'];
  ref_code: string;
  rarity: CardRow['rarity'] | null;
  score: CardRow['score'] | null;
  locked: boolean;
}): CardRow {
  if (!isTableauCategory(row.category)) {
    throw new HttpError(400, 'INVALID_CARD_SET', 'La carte ne correspond pas à son emplacement.');
  }
  return requireGameCardFields(row) as CardRow;
}

/** La catégorie d'une carte de slot : un monument n'a jamais sa place ici. */
function slotCardCategory(card: CardRow): Category {
  if (!isTableauCategory(card.category)) {
    throw new HttpError(400, 'INVALID_CARD_SET', 'La carte ne correspond pas à son emplacement.');
  }
  return card.category;
}

/** Projette une carte résolue en carte de slot (nom via la map des noms). */
function toSlotCard(noms: Map<string, string>, slot: TableauSlot, card: CardRow) {
  return {
    id: card.id,
    category: slotCardCategory(card),
    refCode: card.ref_code,
    nom: noms.get(cardNomKey(card.category, card.ref_code)) ?? '',
    rarity: card.rarity,
    score: card.score,
    locked: card.locked,
    slot,
  };
}

/** Une carte de tableau listé : la planche et son badge, jamais un tableau de badges. */
function toListedSlotCard(
  noms: Map<string, string>,
  slot: TableauSlot,
  card: CardRow,
  badge: CardBadge | null,
) {
  return { ...toSlotCard(noms, slot, card), badge };
}

/** Vérifie que chaque carte non nulle correspond à la catégorie de son slot. */
function assertSlotsMatch(cards: SelectedCards): void {
  const checks: Array<[TableauSlot, CardRow | null]> = [
    ['REGION', cards.region],
    ['DEPARTEMENT', cards.departement],
    ['COMMUNE', cards.commune],
    ['RUE', cards.rue],
  ];
  for (const [slot, card] of checks) {
    if (card !== null && !slotMatchesCategory(slot, card.category)) {
      throw new HttpError(400, 'INVALID_CARD_SET', 'La carte ne correspond pas à son emplacement.');
    }
  }
}

/** Identifiants demandés par emplacement : la requête les nomme un par un. */
type SlotIds = Record<TableauSlot, string | undefined>;

/** Couples (emplacement, identifiant) renseignés, dans l'ordre région → rue. Une
 *  chaîne vide (`?regionCardId=`) vaut absent, comme avant le refactor. */
function requestedSlots(ids: SlotIds): Array<[TableauSlot, string]> {
  return TABLEAU_SLOTS.flatMap((slot) => {
    const id = ids[slot];
    return id ? [[slot, id] as [TableauSlot, string]] : [];
  });
}

/** Cartes possédées parmi `ids`, bornées au joueur. */
async function loadOwnedCardRows(
  exec: Executor,
  userId: string,
  ids: string[],
): Promise<CardRow[]> {
  if (ids.length === 0) {
    return [];
  }
  const rows = await exec
    .selectFrom('user_cards')
    .select(['id', 'category', 'ref_code', 'score', 'rarity', 'locked'])
    .where('id', 'in', ids)
    .where('user_id', '=', userId)
    .execute();
  return rows.map(requireSlotCard);
}

/** Index des cartes par identifiant. */
function indexCards(rows: CardRow[]): Map<string, CardRow> {
  return new Map(rows.map((row) => [row.id, row]));
}

/** Vrai si chacune des cartes demandées a été trouvée dans la collection. */
function ownsAll(ids: string[], byId: Map<string, CardRow>): boolean {
  return ids.every((id) => byId.has(id));
}

/** Sélection lue par identifiant ; un emplacement absent ou inconnu reste vide. */
function selectionOf(byId: Map<string, CardRow>, ids: SlotIds): SelectedCards {
  const pick = (id: string | undefined): CardRow | null => (id ? (byId.get(id) ?? null) : null);
  return {
    region: pick(ids.REGION),
    departement: pick(ids.DEPARTEMENT),
    commune: pick(ids.COMMUNE),
    rue: pick(ids.RUE),
  };
}

const SLOT_FIELDS: Record<TableauSlot, keyof SelectedCards> = {
  REGION: 'region',
  DEPARTEMENT: 'departement',
  COMMUNE: 'commune',
  RUE: 'rue',
};

/** Emplacements effectivement occupés par une sélection. */
function filledSlots(cards: SelectedCards): Set<TableauSlot> {
  return new Set(TABLEAU_SLOTS.filter((slot) => cards[SLOT_FIELDS[slot]] !== null));
}

/** Les quatre scores d'une sélection ; 0 pour un emplacement vide. */
function scoresOf(cards: SelectedCards) {
  return {
    region: cards.region?.score ?? 0,
    departement: cards.departement?.score ?? 0,
    commune: cards.commune?.score ?? 0,
    rue: cards.rue?.score ?? 0,
  };
}

/** Vrai quand les quatre emplacements sont occupés. */
function isComplete(cards: SelectedCards): boolean {
  return filledSlots(cards).size === TABLEAU_SLOTS.length;
}

/** Ensemble à un seul code, ou vide quand la valeur géographique manque. */
function singleCode(value: string | null): Set<string> {
  return value === null ? new Set<string>() : new Set<string>([value]);
}

/** Départements d'une région ; ensemble vide si la région est inconnue. */
async function departementCodesOfRegion(regionCode: string | null): Promise<Set<string>> {
  if (regionCode === null) {
    return new Set<string>();
  }
  const rows = await db
    .selectFrom('ref_departements')
    .select('code')
    .where('code_region', '=', regionCode)
    .execute();
  return new Set(rows.map((row) => row.code));
}

/** Communes d'un département ; ensemble vide si le département est inconnu. */
async function communeCodesOfDepartement(departementCode: string | null): Promise<Set<string>> {
  if (departementCode === null) {
    return new Set<string>();
  }
  const rows = await db
    .selectFrom('ref_communes')
    .select('code_insee')
    .where('code_departement', '=', departementCode)
    .execute();
  return new Set(rows.map((row) => row.code_insee));
}

/** Communes où une rue est présente ; ensemble vide si l'odonyme est inconnu. */
async function communeCodesOfOdonyme(odonymeId: string | null): Promise<Set<string>> {
  if (odonymeId === null) {
    return new Set<string>();
  }
  const rows = await db
    .selectFrom('commune_odonymes')
    .select('code_insee')
    .where('odonyme_id', '=', odonymeId)
    .execute();
  return new Set(rows.map((row) => row.code_insee));
}

/** Odonymes d'une commune ; ensemble vide si la commune est inconnue. */
async function odonymeIdsOfCommune(communeInsee: string | null): Promise<Set<string>> {
  if (communeInsee === null) {
    return new Set<string>();
  }
  const rows = await db
    .selectFrom('commune_odonymes')
    .select('odonyme_id')
    .where('code_insee', '=', communeInsee)
    .execute();
  return new Set(rows.map((row) => String(row.odonyme_id)));
}

/** Contrainte imposée au slot REGION par le département déjà posé. */
function regionConstraints(filled: Set<TableauSlot>, geography: TableauGeography): Set<string>[] {
  return filled.has('DEPARTEMENT') ? [singleCode(geography.departementRegionCode)] : [];
}

/** Contraintes imposées au slot DEPARTEMENT par la région et la commune posées. */
async function departementConstraints(
  filled: Set<TableauSlot>,
  geography: TableauGeography,
): Promise<Set<string>[]> {
  const constraints: Set<string>[] = [];
  if (filled.has('REGION')) {
    constraints.push(await departementCodesOfRegion(geography.regionCode));
  }
  if (filled.has('COMMUNE')) {
    constraints.push(singleCode(geography.communeDepartementCode));
  }
  return constraints;
}

/** Contraintes imposées au slot COMMUNE par le département et la rue posés. */
async function communeConstraints(
  filled: Set<TableauSlot>,
  geography: TableauGeography,
): Promise<Set<string>[]> {
  const constraints: Set<string>[] = [];
  if (filled.has('DEPARTEMENT')) {
    constraints.push(await communeCodesOfDepartement(geography.departementCode));
  }
  if (filled.has('RUE')) {
    constraints.push(await communeCodesOfOdonyme(geography.rueOdonymeId));
  }
  return constraints;
}

/** Contrainte imposée au slot RUE par la commune posée. */
async function rueConstraints(
  filled: Set<TableauSlot>,
  geography: TableauGeography,
): Promise<Set<string>[]> {
  return filled.has('COMMUNE') ? [await odonymeIdsOfCommune(geography.communeInsee)] : [];
}

/** Contraintes de `ref_code` qu'un emplacement rempli impose au tiroir visé. */
async function candidateConstraints(
  slot: TableauSlot,
  filled: Set<TableauSlot>,
  geography: TableauGeography,
): Promise<Set<string>[]> {
  if (slot === 'REGION') {
    return regionConstraints(filled, geography);
  }
  if (slot === 'DEPARTEMENT') {
    return departementConstraints(filled, geography);
  }
  if (slot === 'COMMUNE') {
    return communeConstraints(filled, geography);
  }
  return rueConstraints(filled, geography);
}

/** Rétrécit l'ensemble autorisé par chaque contrainte ; `null` si aucune. */
function intersectCodes(constraints: ReadonlyArray<ReadonlySet<string>>): Set<string> | null {
  let allowed: Set<string> | null = null;
  for (const constraint of constraints) {
    if (allowed === null) {
      allowed = new Set(constraint);
      continue;
    }
    const narrowed = new Set<string>();
    for (const code of allowed) {
      if (constraint.has(code)) {
        narrowed.add(code);
      }
    }
    allowed = narrowed;
  }
  return allowed;
}

/** Les 200 dernières écritures du joueur, score figé inclus. */
function listUserTableaux(userId: string) {
  return db
    .selectFrom('tableaux')
    .select([
      'id',
      'name',
      'created_at',
      'score',
      'region_card_id',
      'departement_card_id',
      'commune_card_id',
      'rue_card_id',
    ])
    .where('user_id', '=', userId)
    .orderBy('created_at', 'desc')
    .limit(200)
    .execute();
}

type ListedTableau = Awaited<ReturnType<typeof listUserTableaux>>[number];

/** Badges de semaine des tableaux listés, du plus récent au plus ancien. */
function loadWeekBadges(userId: string, tableauIds: string[]) {
  return db
    .selectFrom('user_badges')
    .select(['source_tableau_id', 'badge_key', 'period_kind', 'period_label'])
    .where('user_id', '=', userId)
    .where('period_kind', '=', 'WEEK')
    .where('source_tableau_id', 'in', tableauIds)
    .orderBy('earned_at', 'desc')
    .execute();
}

type WeekBadgeRow = Awaited<ReturnType<typeof loadWeekBadges>>[number];

/** Premier badge de semaine par tableau : l'ordre décroissant d'obtention fait foi. */
function badgesByTableau(rows: WeekBadgeRow[]): Map<string, CardBadge> {
  const badges = new Map<string, CardBadge>();
  for (const row of rows) {
    if (row.source_tableau_id !== null && !badges.has(row.source_tableau_id)) {
      badges.set(row.source_tableau_id, {
        key: row.badge_key,
        periodKind: row.period_kind,
        periodLabel: row.period_label,
        label: badgePeriodLabel(row.period_kind, row.period_label),
      });
    }
  }
  return badges;
}

/** Identifiants de toutes les cartes référencées par une liste d'écritures. */
function referencedCardIds(tableaux: ListedTableau[]): string[] {
  return tableaux
    .flatMap((tableau) => [
      tableau.region_card_id,
      tableau.departement_card_id,
      tableau.commune_card_id,
      tableau.rue_card_id,
    ])
    .filter((id) => id !== null);
}

/** Référentiels d'une liste de cartes, indexés pour la géographie. */
type CardReferences = {
  regionByCode: Map<string, { code: string }>;
  departementByCode: Map<string, { code: string; code_region: string | null }>;
  communeByInsee: Map<string, { code_insee: string; code_departement: string | null }>;
  odonymeByCommune: Map<string, CommuneOdonymeRef[]>;
};

/** `ref_code` des cartes d'une catégorie. */
function refCodesOf(cards: CardRow[], category: CardRow['category']): string[] {
  return cards.filter((card) => card.category === category).map((card) => card.ref_code);
}

/** Charge les référentiels des cartes listées en 4 requêtes au plus, puis les indexe. */
async function loadCardReferences(cards: CardRow[]): Promise<CardReferences> {
  const regionCodes = refCodesOf(cards, 'REGION');
  const departementCodes = refCodesOf(cards, 'DEPARTEMENT');
  const communeCodes = refCodesOf(cards, 'COMMUNE');
  const rueCodes = refCodesOf(cards, 'RUE');

  const [regionRefs, departementRefs, communeRefs, odonymeRefs] = await Promise.all([
    regionCodes.length === 0
      ? Promise.resolve([] as { code: string }[])
      : db.selectFrom('ref_regions').select('code').where('code', 'in', regionCodes).execute(),
    departementCodes.length === 0
      ? Promise.resolve([] as { code: string; code_region: string | null }[])
      : db
          .selectFrom('ref_departements')
          .select(['code', 'code_region'])
          .where('code', 'in', departementCodes)
          .execute(),
    communeCodes.length === 0
      ? Promise.resolve([] as { code_insee: string; code_departement: string | null }[])
      : db
          .selectFrom('ref_communes')
          .select(['code_insee', 'code_departement'])
          .where('code_insee', 'in', communeCodes)
          .execute(),
    communeCodes.length === 0 || rueCodes.length === 0
      ? Promise.resolve([] as { code_insee: string; odonyme_id: string }[])
      : db
          .selectFrom('commune_odonymes')
          .select(['code_insee', 'odonyme_id'])
          .where('code_insee', 'in', communeCodes)
          .where('odonyme_id', 'in', rueCodes)
          .execute(),
  ]);

  const odonymeByCommune = new Map<string, CommuneOdonymeRef[]>();
  for (const row of odonymeRefs) {
    const list = odonymeByCommune.get(row.code_insee) ?? [];
    list.push({ codeInsee: row.code_insee, odonymeId: row.odonyme_id });
    odonymeByCommune.set(row.code_insee, list);
  }

  return {
    regionByCode: new Map(regionRefs.map((row) => [row.code, row])),
    departementByCode: new Map(departementRefs.map((row) => [row.code, row])),
    communeByInsee: new Map(communeRefs.map((row) => [row.code_insee, row])),
    odonymeByCommune,
  };
}

/** Géographie d'une sélection à partir des référentiels indexés. */
function geographyOf(cards: SelectedCards, refs: CardReferences): TableauGeography {
  return buildTableauGeography(cards, {
    region: cards.region ? (refs.regionByCode.get(cards.region.ref_code) ?? null) : null,
    departement: cards.departement
      ? (refs.departementByCode.get(cards.departement.ref_code) ?? null)
      : null,
    commune: cards.commune ? (refs.communeByInsee.get(cards.commune.ref_code) ?? null) : null,
    odonymes: cards.commune ? (refs.odonymeByCommune.get(cards.commune.ref_code) ?? []) : [],
  });
}

/** Contexte partagé par toutes les écritures d'une liste : une seule lecture. */
interface EnrichContext {
  cardsById: Map<string, CardRow>;
  refs: CardReferences;
  crowns: Map<string, string>;
  palmaresConfig: PalmaresConfig;
  targetWeek: string;
}

/** Écriture listée enrichie : sélection, géographie, évaluation, éligibilité. */
function enrichTableau(tableau: ListedTableau, context: EnrichContext) {
  const { cardsById, refs, crowns, palmaresConfig, targetWeek } = context;
  const cards = selectionOf(cardsById, {
    REGION: tableau.region_card_id ?? undefined,
    DEPARTEMENT: tableau.departement_card_id ?? undefined,
    COMMUNE: tableau.commune_card_id ?? undefined,
    RUE: tableau.rue_card_id ?? undefined,
  });
  const geography = geographyOf(cards, refs);
  const evaluation = evaluateTableau(scoresOf(cards), geography);
  const complete = isComplete(cards);
  const eligibility = eligibilityOf(
    crowns.get(signatureOfSelected(cards)) ?? null,
    targetWeek,
    palmaresConfig,
  );
  return { tableau, cards, evaluation, complete, eligibility };
}

/** Planches d'une écriture listée, chacune avec son badge de concours. */
function listedCards(
  cards: SelectedCards,
  noms: Map<string, string>,
  cardBadges: Map<string, CardBadge>,
) {
  const listed = (slot: TableauSlot, card: CardRow | null) =>
    card === null ? null : toListedSlotCard(noms, slot, card, cardBadges.get(card.id) ?? null);
  return {
    region: listed('REGION', cards.region),
    departement: listed('DEPARTEMENT', cards.departement),
    commune: listed('COMMUNE', cards.commune),
    rue: listed('RUE', cards.rue),
  };
}

/** Refuse une composition qui répète une carte. */
function assertDistinctCards(cardIds: readonly string[]): void {
  if (new Set(cardIds).size !== 4) {
    throw new HttpError(400, 'INVALID_CARD_SET', 'Les quatre cartes doivent être distinctes.');
  }
}

/** Cartes possédées et non verrouillées, verrouillées le temps de l'écriture. */
async function lockWritableCards(
  exec: Executor,
  userId: string,
  cardIds: string[],
): Promise<CardRow[]> {
  const rows = await exec
    .selectFrom('user_cards')
    .select(['id', 'category', 'ref_code', 'score', 'rarity', 'locked'])
    .where('id', 'in', cardIds)
    .where('user_id', '=', userId)
    .where('locked', '=', false)
    .forUpdate()
    .execute();
  if (rows.length !== 4) {
    throw new HttpError(
      403,
      'CARD_NOT_OWNED',
      'Vous ne possédez pas toutes ces cartes ou elles sont verrouillées.',
    );
  }
  return rows.map(requireSlotCard);
}

/** Planches d'une écriture : les quatre emplacements sont garantis occupés. */
function writtenCards(noms: Map<string, string>, cards: SelectedCards) {
  return {
    region: toSlotCard(noms, 'REGION', cards.region as CardRow),
    departement: toSlotCard(noms, 'DEPARTEMENT', cards.departement as CardRow),
    commune: toSlotCard(noms, 'COMMUNE', cards.commune as CardRow),
    rue: toSlotCard(noms, 'RUE', cards.rue as CardRow),
  };
}

/** Corps d'une modification : tout champ absent vaut « inchangé ». */
type PatchBody = {
  name?: string;
  regionCardId?: string;
  departementCardId?: string;
  communeCardId?: string;
  rueCardId?: string;
};

/** Refuse une modification qui ne fournit aucun champ. */
function assertPatchChanges(body: PatchBody): void {
  if (
    body.name !== undefined ||
    body.regionCardId !== undefined ||
    body.departementCardId !== undefined ||
    body.communeCardId !== undefined ||
    body.rueCardId !== undefined
  ) {
    return;
  }
  throw new HttpError(400, 'INVALID_CARD_SET', 'Aucune modification fournie.');
}

/** Les quatre cartes à écrire : celles du corps, à défaut celles déjà posées. */
function patchedCardIds(
  body: PatchBody,
  existing: {
    region_card_id: string | null;
    departement_card_id: string | null;
    commune_card_id: string | null;
    rue_card_id: string | null;
  },
): [string, string, string, string] {
  const regionCardId = body.regionCardId ?? existing.region_card_id;
  const departementCardId = body.departementCardId ?? existing.departement_card_id;
  const communeCardId = body.communeCardId ?? existing.commune_card_id;
  const rueCardId = body.rueCardId ?? existing.rue_card_id;
  if (
    regionCardId === null ||
    departementCardId === null ||
    communeCardId === null ||
    rueCardId === null
  ) {
    throw new HttpError(400, 'INVALID_CARD_SET', 'Les quatre cartes doivent être fournies.');
  }
  return [regionCardId, departementCardId, communeCardId, rueCardId];
}

/** Écriture du joueur, verrouillée pour la modification. */
function findTableauForUpdate(exec: Executor, userId: string, tableauId: string) {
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
    .where('id', '=', tableauId)
    .where('user_id', '=', userId)
    .forUpdate()
    .executeTakeFirst();
}

/** Vrai quand le corps ne change aucun emplacement (renommage seul ou mêmes cartes). */
function patchKeepsSlots(
  body: PatchBody,
  existing: {
    region_card_id: string | null;
    departement_card_id: string | null;
    commune_card_id: string | null;
    rue_card_id: string | null;
  },
): boolean {
  return (
    (body.regionCardId === undefined || body.regionCardId === existing.region_card_id) &&
    (body.departementCardId === undefined ||
      body.departementCardId === existing.departement_card_id) &&
    (body.communeCardId === undefined || body.communeCardId === existing.commune_card_id) &&
    (body.rueCardId === undefined || body.rueCardId === existing.rue_card_id)
  );
}

export const tableauRoutes = new Elysia({ name: 'routes.tableaux', prefix: '/tableaux' })
  .use(authPlugin)
  .get(
    '/preview',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const idsBySlot: SlotIds = {
        REGION: query.regionCardId,
        DEPARTEMENT: query.departementCardId,
        COMMUNE: query.communeCardId,
        RUE: query.rueCardId,
      };
      const ids = requestedSlots(idsBySlot).map(([, id]) => id);
      const byId = indexCards(await loadOwnedCardRows(db, user.id, ids));

      if (!ownsAll(ids, byId)) {
        set.status = 403;
        return cardNotOwned;
      }

      const cards = selectionOf(byId, idsBySlot);

      try {
        assertSlotsMatch(cards);
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        throw error;
      }

      const geography = await resolveGeography(db, cards);
      const evaluation = evaluateTableau(scoresOf(cards), geography);
      const complete = isComplete(cards);

      return {
        geography,
        alignment: evaluation.alignment,
        total: complete ? evaluation.total : null,
        complete,
      };
    },
    {
      query: t.Object({
        regionCardId: t.Optional(t.String({ format: 'uuid' })),
        departementCardId: t.Optional(t.String({ format: 'uuid' })),
        communeCardId: t.Optional(t.String({ format: 'uuid' })),
        rueCardId: t.Optional(t.String({ format: 'uuid' })),
      }),
      response: {
        200: t.Object(
          {
            geography: geographySchema,
            alignment: alignmentSchema,
            total: t.Union([t.Integer(), t.Null()]),
            complete: t.Boolean(),
          },
          { additionalProperties: false },
        ),
        400: errorSchema,
        401: errorSchema,
        403: errorSchema,
      },
    },
  )
  .get(
    '/candidates',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const slot = query.slot;

      // L'identifiant fourni pour l'emplacement visé est ignoré : le tiroir sert
      // aussi à remplacer une carte déjà posée, qui ne doit pas se contraindre
      // elle-même.
      const idsBySlot: SlotIds = {
        REGION: query.regionCardId,
        DEPARTEMENT: query.departementCardId,
        COMMUNE: query.communeCardId,
        RUE: query.rueCardId,
      };
      idsBySlot[slot] = undefined;

      const ids = requestedSlots(idsBySlot).map(([, id]) => id);
      const byId = indexCards(await loadOwnedCardRows(db, user.id, ids));

      if (!ownsAll(ids, byId)) {
        set.status = 403;
        return cardNotOwned;
      }

      const cards = selectionOf(byId, idsBySlot);

      try {
        assertSlotsMatch(cards);
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        throw error;
      }

      const filled = filledSlots(cards);
      if (!hasConstrainingSelection(slot, filled)) {
        return { slot, considered: false, cardIds: [] };
      }

      const geography = await resolveGeography(db, cards);
      const allowed = intersectCodes(await candidateConstraints(slot, filled, geography));

      // Une valeur géographique absente (ligne de référence manquante) rend la
      // comparaison impossible : l'ensemble est vide, mais `considered` reste vrai.
      if (allowed === null || allowed.size === 0) {
        return { slot, considered: true, cardIds: [] };
      }

      // Aucun filtre sur `locked` : cet endpoint décrit la compatibilité,
      // l'éligibilité (verrou, emplacement) reste au client.
      const candidates = await db
        .selectFrom('user_cards')
        .select('id')
        .where('user_id', '=', user.id)
        .where('category', '=', slot)
        .where('ref_code', 'in', [...allowed])
        .execute();

      return { slot, considered: true, cardIds: candidates.map((row) => row.id) };
    },
    {
      query: t.Object({
        slot: slotSchema,
        regionCardId: t.Optional(t.String({ format: 'uuid' })),
        departementCardId: t.Optional(t.String({ format: 'uuid' })),
        communeCardId: t.Optional(t.String({ format: 'uuid' })),
        rueCardId: t.Optional(t.String({ format: 'uuid' })),
      }),
      response: {
        200: t.Object(
          { slot: slotSchema, considered: t.Boolean(), cardIds: t.Array(t.String()) },
          { additionalProperties: false },
        ),
        400: errorSchema,
        401: errorSchema,
        403: errorSchema,
      },
    },
  )
  .get(
    '/',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const tableaux = await listUserTableaux(user.id);

      if (tableaux.length === 0) {
        return { items: [] };
      }

      // Une seule lecture des badges de semaine pour toute la liste : la carte
      // `(user_id, period_kind)` borne le parcours, la Map évite un N+1.
      const weekBadges = await loadWeekBadges(
        user.id,
        tableaux.map((tableau) => tableau.id),
      );
      const badgesByTableauId = badgesByTableau(weekBadges);

      // Une seule requête `user_cards` pour toutes les cartes référencées
      // (revérifie la possession : une FK ne garantit pas l'appartenance).
      const cardIds = referencedCardIds(tableaux);
      const cardRows = await loadOwnedCardRows(db, user.id, cardIds);
      const cardsById = indexCards(cardRows);
      const noms = await resolveCardNoms(db, cardRows);
      // Les badges des cartes de toute la liste se lisent en un appel, comme les noms.
      const cardBadges = await loadCardBadges(
        db,
        cardRows.map((row) => row.id),
      );

      // Résolution des référentiels en 4 requêtes max, puis index en Map O(1).
      const references = await loadCardReferences(cardRows);

      let palmaresConfig: PalmaresConfig;
      try {
        palmaresConfig = await readPalmaresConfig(db);
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        throw error;
      }
      const crowns = await loadCompositionCrowns(db, user.id);
      const targetWeek = currentWeekLabel();

      const enrichContext: EnrichContext = {
        cardsById,
        refs: references,
        crowns,
        palmaresConfig,
        targetWeek,
      };
      const enriched = tableaux.map((tableau) => enrichTableau(tableau, enrichContext));

      // Le total vient de la colonne **figée** à l'écriture : aucune lecture ne recalcule.
      enriched.sort(
        (a, b) =>
          b.tableau.score - a.tableau.score ||
          b.tableau.created_at.getTime() - a.tableau.created_at.getTime(),
      );

      const items = enriched.map(({ tableau, cards, evaluation, complete, eligibility }) => ({
        id: tableau.id,
        name: tableau.name,
        createdAt: tableau.created_at.toISOString(),
        complete,
        total: tableau.score,
        alignment: evaluation.alignment,
        eligibility,
        badge: badgesByTableauId.get(tableau.id) ?? null,
        cards: listedCards(cards, noms, cardBadges),
      }));

      return { items };
    },
    {
      response: {
        200: t.Object(
          {
            items: t.Array(
              t.Object(
                {
                  id: t.String(),
                  name: t.String(),
                  createdAt: t.String(),
                  complete: t.Boolean(),
                  total: t.Integer(),
                  alignment: alignmentSchema,
                  eligibility: eligibilitySchema,
                  badge: t.Union([badgeSchema, t.Null()]),
                  cards: t.Object(
                    {
                      region: nullableListedSlotCardSchema,
                      departement: nullableListedSlotCardSchema,
                      commune: nullableListedSlotCardSchema,
                      rue: nullableListedSlotCardSchema,
                    },
                    { additionalProperties: false },
                  ),
                },
                { additionalProperties: false },
              ),
            ),
          },
          { additionalProperties: false },
        ),
        401: errorSchema,
        503: errorSchema,
      },
    },
  )
  .post(
    '/',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const cardIds = [
        body.regionCardId,
        body.departementCardId,
        body.communeCardId,
        body.rueCardId,
      ];

      try {
        const result = await db.transaction().execute(async (trx) => {
          assertDistinctCards(cardIds);

          const owned = await lockWritableCards(trx, user.id, cardIds);
          const cards = selectionOf(indexCards(owned), {
            REGION: body.regionCardId,
            DEPARTEMENT: body.departementCardId,
            COMMUNE: body.communeCardId,
            RUE: body.rueCardId,
          });

          assertSlotsMatch(cards);

          const geography = await resolveGeography(trx, cards);
          const evaluation = evaluateTableau(scoresOf(cards), geography);

          const inserted = await trx
            .insertInto('tableaux')
            .values({
              user_id: user.id,
              name: body.name?.trim() || 'Mon tableau',
              region_card_id: body.regionCardId,
              departement_card_id: body.departementCardId,
              commune_card_id: body.communeCardId,
              rue_card_id: body.rueCardId,
              score: evaluation.total,
            })
            .returning(['id', 'name', 'created_at'])
            .executeTakeFirstOrThrow();

          const noms = await resolveCardNoms(trx, owned);
          const eligibility = await registerComposition(trx, user.id, cards);
          await recordQuestEvent(trx, user.id, 'SAVE_ONE_TABLEAU');

          const secretKeys = tableauSecrets({
            rarities: owned.map((row) => row.rarity),
            multiplier: evaluation.alignment.multiplier,
          });
          const unlocked = await unlockSecrets(trx, user.id, secretKeys);

          return {
            id: inserted.id,
            name: inserted.name,
            createdAt: inserted.created_at.toISOString(),
            cards: writtenCards(noms, cards),
            alignment: evaluation.alignment,
            total: evaluation.total,
            eligibility,
            unlocked,
          };
        });

        // Palier de parrainage hors transaction : un échec ne bloque jamais
        // l'enregistrement du tableau du filleul, mais il est journalisé.
        await db
          .transaction()
          .execute((trx) => awardReferralMilestone(trx, user.id, 'FIRST_TABLEAU'))
          .catch((error) => {
            console.warn(
              '[hexamap] palier de parrainage FIRST_TABLEAU non attribué',
              { userId: user.id },
              error,
            );
          });

        set.status = 201;
        return { tableau: result };
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        throw error;
      }
    },
    {
      body: t.Object({
        name: t.Optional(t.String({ minLength: 1, maxLength: 80 })),
        regionCardId: t.String({ format: 'uuid' }),
        departementCardId: t.String({ format: 'uuid' }),
        communeCardId: t.String({ format: 'uuid' }),
        rueCardId: t.String({ format: 'uuid' }),
      }),
      response: {
        201: tableauResponseSchema,
        400: errorSchema,
        401: errorSchema,
        403: errorSchema,
        503: errorSchema,
      },
    },
  )
  .patch(
    '/:id',
    async ({ user, params, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        const result = await db.transaction().execute(async (trx) => {
          const existing = await findTableauForUpdate(trx, user.id, params.id);

          if (!existing) {
            throw new HttpError(404, 'TABLEAU_NOT_FOUND', 'Tableau introuvable.');
          }

          assertPatchChanges(body);

          // Emplacements inchangés : renommer ne doit ni exiger des cartes
          // déverrouillées ni recalculer le score figé.
          if (patchKeepsSlots(body, existing)) {
            const [regionCardId, departementCardId, communeCardId, rueCardId] = [
              existing.region_card_id,
              existing.departement_card_id,
              existing.commune_card_id,
              existing.rue_card_id,
            ];
            if (
              regionCardId === null ||
              departementCardId === null ||
              communeCardId === null ||
              rueCardId === null
            ) {
              throw new HttpError(
                400,
                'INVALID_CARD_SET',
                'Les quatre cartes doivent être fournies.',
              );
            }
            const cardIds = [regionCardId, departementCardId, communeCardId, rueCardId];
            assertDistinctCards(cardIds);

            const owned = await loadOwnedCardRows(trx, user.id, cardIds);
            const byId = indexCards(owned);
            if (!ownsAll(cardIds, byId)) {
              throw new HttpError(
                403,
                'CARD_NOT_OWNED',
                'Vous ne possédez pas toutes ces cartes ou elles sont verrouillées.',
              );
            }
            const cards = selectionOf(byId, {
              REGION: regionCardId,
              DEPARTEMENT: departementCardId,
              COMMUNE: communeCardId,
              RUE: rueCardId,
            });
            assertSlotsMatch(cards);

            const geography = await resolveGeography(trx, cards);
            const evaluation = evaluateTableau(scoresOf(cards), geography);

            const updated = await trx
              .updateTable('tableaux')
              .set({ name: body.name?.trim() || existing.name })
              .where('id', '=', existing.id)
              .returning(['id', 'name', 'created_at'])
              .executeTakeFirstOrThrow();

            const noms = await resolveCardNoms(trx, owned);
            const eligibility = await registerComposition(trx, user.id, cards);
            const secretKeys = tableauSecrets({
              rarities: owned.map((row) => row.rarity),
              multiplier: evaluation.alignment.multiplier,
            });
            const unlocked = await unlockSecrets(trx, user.id, secretKeys);

            return {
              id: updated.id,
              name: updated.name,
              createdAt: updated.created_at.toISOString(),
              cards: writtenCards(noms, cards),
              alignment: evaluation.alignment,
              total: existing.score,
              eligibility,
              unlocked,
            };
          }

          const [regionCardId, departementCardId, communeCardId, rueCardId] = patchedCardIds(
            body,
            existing,
          );
          const cardIds = [regionCardId, departementCardId, communeCardId, rueCardId];
          assertDistinctCards(cardIds);

          const owned = await lockWritableCards(trx, user.id, cardIds);
          const cards = selectionOf(indexCards(owned), {
            REGION: regionCardId,
            DEPARTEMENT: departementCardId,
            COMMUNE: communeCardId,
            RUE: rueCardId,
          });

          assertSlotsMatch(cards);

          const geography = await resolveGeography(trx, cards);
          const evaluation = evaluateTableau(scoresOf(cards), geography);

          const updated = await trx
            .updateTable('tableaux')
            .set({
              name: body.name?.trim() || existing.name,
              region_card_id: regionCardId,
              departement_card_id: departementCardId,
              commune_card_id: communeCardId,
              rue_card_id: rueCardId,
              score: evaluation.total,
            })
            .where('id', '=', existing.id)
            .returning(['id', 'name', 'created_at'])
            .executeTakeFirstOrThrow();

          const noms = await resolveCardNoms(trx, owned);
          const eligibility = await registerComposition(trx, user.id, cards);

          const secretKeys = tableauSecrets({
            rarities: owned.map((row) => row.rarity),
            multiplier: evaluation.alignment.multiplier,
          });
          const unlocked = await unlockSecrets(trx, user.id, secretKeys);

          return {
            id: updated.id,
            name: updated.name,
            createdAt: updated.created_at.toISOString(),
            cards: writtenCards(noms, cards),
            alignment: evaluation.alignment,
            total: evaluation.total,
            eligibility,
            unlocked,
          };
        });

        return { tableau: result };
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        throw error;
      }
    },
    {
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      body: t.Object({
        name: t.Optional(t.String({ minLength: 1, maxLength: 80 })),
        regionCardId: t.Optional(t.String({ format: 'uuid' })),
        departementCardId: t.Optional(t.String({ format: 'uuid' })),
        communeCardId: t.Optional(t.String({ format: 'uuid' })),
        rueCardId: t.Optional(t.String({ format: 'uuid' })),
      }),
      response: {
        200: tableauResponseSchema,
        400: errorSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        503: errorSchema,
      },
    },
  )
  .delete(
    '/:id',
    async ({ user, params, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const removed = await db
        .deleteFrom('tableaux')
        .where('id', '=', params.id)
        .where('user_id', '=', user.id)
        .returning('id')
        .executeTakeFirst();

      if (!removed) {
        set.status = 404;
        return { code: 'TABLEAU_NOT_FOUND', message: 'Tableau introuvable.' };
      }

      // Ni la composition ni le badge ne sont effacés : la couronne et le trophée
      // survivent à la suppression du tableau (`tableau_compositions` référence
      // `user`, `user_badges.source_tableau_id` passe à `null`).
      set.status = 204;
      return;
    },
    {
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      response: {
        204: t.Void(),
        401: errorSchema,
        404: errorSchema,
      },
    },
  );
