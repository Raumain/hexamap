import {
  type CommuneOdonymeRef,
  currentWeekLabel,
  evaluateTableau,
  hasConstrainingSelection,
  type TableauGeography,
  type TableauSlot,
} from '@hexamap/shared';
import { tableauSecrets } from '@hexamap/shared/secrets';
import { Elysia, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import {
  badgesByTableau,
  type CardReferences,
  geographyOf,
  listedCards,
  refCodesOf,
  writtenCards,
} from '../lib/tableau-projection';
import {
  assertDistinctCards,
  assertPatchChanges,
  assertSlotsMatch,
  filledSlots,
  indexCards,
  intersectCodes,
  isComplete,
  ownsAll,
  patchedCardIds,
  patchKeepsSlots,
  requestedSlots,
  requireSlotCard,
  type SlotIds,
  scoresOf,
  selectionOf,
  singleCode,
} from '../lib/tableau-validation';
import { authPlugin } from '../middleware/auth';
import { loadCardBadges } from '../services/card-detail';
import { type PalmaresConfig, readPalmaresConfig } from '../services/config';
import { type Executor, resolveCardNoms } from '../services/draw';
import { recordQuestEvent } from '../services/quests';
import { awardReferralMilestone } from '../services/referral';
import { unlockSecrets } from '../services/secrets';
import {
  type CardRow,
  eligibilityOf,
  loadCompositionCrowns,
  registerComposition,
  resolveGeography,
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

/** Cartes possédées et non verrouillées, verrouillées pour modification. */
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
