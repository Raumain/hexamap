import {
  badgePeriodLabel,
  type CommuneOdonymeRef,
  currentWeekLabel,
  evaluateTableau,
  hasConstrainingSelection,
  slotMatchesCategory,
  TABLEAU_SLOTS,
  type TableauSlot,
} from '@hexamap/shared';
import { tableauSecrets } from '@hexamap/shared/secrets';
import { Elysia, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import { type CardBadge, loadCardBadges } from '../services/card-detail';
import { type PalmaresConfig, readPalmaresConfig } from '../services/config';
import { cardNomKey, resolveCardNoms } from '../services/draw';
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

/** Projette une carte résolue en carte de slot (nom via la map des noms). */
function toSlotCard(noms: Map<string, string>, slot: TableauSlot, card: CardRow) {
  return {
    id: card.id,
    category: card.category,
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

export const tableauRoutes = new Elysia({ name: 'routes.tableaux', prefix: '/tableaux' })
  .use(authPlugin)
  .get(
    '/preview',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const requested: Array<[TableauSlot, string]> = [];
      if (query.regionCardId) requested.push(['REGION', query.regionCardId]);
      if (query.departementCardId) requested.push(['DEPARTEMENT', query.departementCardId]);
      if (query.communeCardId) requested.push(['COMMUNE', query.communeCardId]);
      if (query.rueCardId) requested.push(['RUE', query.rueCardId]);

      const ids = requested.map(([, id]) => id);
      const rows =
        ids.length === 0
          ? []
          : await db
              .selectFrom('user_cards')
              .select(['id', 'category', 'ref_code', 'score', 'rarity', 'locked'])
              .where('id', 'in', ids)
              .where('user_id', '=', user.id)
              .execute();

      const byId = new Map(rows.map((row) => [row.id, row]));
      for (const id of ids) {
        if (!byId.has(id)) {
          set.status = 403;
          return { code: 'CARD_NOT_OWNED', message: 'Carte introuvable dans votre collection.' };
        }
      }

      const cards: SelectedCards = {
        region: query.regionCardId ? (byId.get(query.regionCardId) ?? null) : null,
        departement: query.departementCardId ? (byId.get(query.departementCardId) ?? null) : null,
        commune: query.communeCardId ? (byId.get(query.communeCardId) ?? null) : null,
        rue: query.rueCardId ? (byId.get(query.rueCardId) ?? null) : null,
      };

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
      const complete =
        cards.region !== null &&
        cards.departement !== null &&
        cards.commune !== null &&
        cards.rue !== null;

      const scores = {
        region: cards.region?.score ?? 0,
        departement: cards.departement?.score ?? 0,
        commune: cards.commune?.score ?? 0,
        rue: cards.rue?.score ?? 0,
      };
      const evaluation = evaluateTableau(scores, geography);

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
      const requestedBySlot: Record<TableauSlot, string | undefined> = {
        REGION: query.regionCardId,
        DEPARTEMENT: query.departementCardId,
        COMMUNE: query.communeCardId,
        RUE: query.rueCardId,
      };
      requestedBySlot[slot] = undefined;

      const ids = TABLEAU_SLOTS.flatMap((target) => {
        const id = requestedBySlot[target];
        return id === undefined ? [] : [id];
      });

      const rows =
        ids.length === 0
          ? []
          : await db
              .selectFrom('user_cards')
              .select(['id', 'category', 'ref_code', 'score', 'rarity', 'locked'])
              .where('id', 'in', ids)
              .where('user_id', '=', user.id)
              .execute();

      const byId = new Map(rows.map((row) => [row.id, row]));
      for (const id of ids) {
        if (!byId.has(id)) {
          set.status = 403;
          return { code: 'CARD_NOT_OWNED', message: 'Carte introuvable dans votre collection.' };
        }
      }

      const pick = (target: TableauSlot): CardRow | null => {
        const id = requestedBySlot[target];
        return id === undefined ? null : (byId.get(id) ?? null);
      };
      const bySlot: Record<TableauSlot, CardRow | null> = {
        REGION: pick('REGION'),
        DEPARTEMENT: pick('DEPARTEMENT'),
        COMMUNE: pick('COMMUNE'),
        RUE: pick('RUE'),
      };
      const cards: SelectedCards = {
        region: bySlot.REGION,
        departement: bySlot.DEPARTEMENT,
        commune: bySlot.COMMUNE,
        rue: bySlot.RUE,
      };

      try {
        assertSlotsMatch(cards);
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        throw error;
      }

      const filled = new Set<TableauSlot>(
        TABLEAU_SLOTS.filter((target) => bySlot[target] !== null),
      );
      const considered = hasConstrainingSelection(slot, filled);
      if (!considered) {
        return { slot, considered: false, cardIds: [] };
      }

      const geography = await resolveGeography(db, cards);

      // Chaque contrainte réduit l'ensemble des `ref_code` acceptés ; deux
      // contraintes simultanées (DEPARTEMENT, COMMUNE) se cumulent.
      const constraints: Set<string>[] = [];
      const only = (value: string | null): Set<string> =>
        value === null ? new Set<string>() : new Set<string>([value]);

      if (slot === 'REGION' && filled.has('DEPARTEMENT')) {
        constraints.push(only(geography.departementRegionCode));
      }

      if (slot === 'DEPARTEMENT') {
        if (filled.has('REGION')) {
          const codes =
            geography.regionCode === null
              ? []
              : (
                  await db
                    .selectFrom('ref_departements')
                    .select('code')
                    .where('code_region', '=', geography.regionCode)
                    .execute()
                ).map((row) => row.code);
          constraints.push(new Set(codes));
        }
        if (filled.has('COMMUNE')) {
          constraints.push(only(geography.communeDepartementCode));
        }
      }

      if (slot === 'COMMUNE') {
        if (filled.has('DEPARTEMENT')) {
          const codes =
            geography.departementCode === null
              ? []
              : (
                  await db
                    .selectFrom('ref_communes')
                    .select('code_insee')
                    .where('code_departement', '=', geography.departementCode)
                    .execute()
                ).map((row) => row.code_insee);
          constraints.push(new Set(codes));
        }
        if (filled.has('RUE')) {
          const codes =
            geography.rueOdonymeId === null
              ? []
              : (
                  await db
                    .selectFrom('commune_odonymes')
                    .select('code_insee')
                    .where('odonyme_id', '=', geography.rueOdonymeId)
                    .execute()
                ).map((row) => row.code_insee);
          constraints.push(new Set(codes));
        }
      }

      if (slot === 'RUE' && filled.has('COMMUNE')) {
        const odonymeIds =
          geography.communeInsee === null
            ? []
            : (
                await db
                  .selectFrom('commune_odonymes')
                  .select('odonyme_id')
                  .where('code_insee', '=', geography.communeInsee)
                  .execute()
              ).map((row) => String(row.odonyme_id));
        constraints.push(new Set(odonymeIds));
      }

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

      const tableaux = await db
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
        .where('user_id', '=', user.id)
        .orderBy('created_at', 'desc')
        .limit(200)
        .execute();

      if (tableaux.length === 0) {
        return { items: [] };
      }

      // Une seule lecture des badges de semaine pour toute la liste : la carte
      // `(user_id, period_kind)` borne le parcours, la Map évite un N+1.
      const badgeRows = await db
        .selectFrom('user_badges')
        .select(['source_tableau_id', 'badge_key', 'period_kind', 'period_label'])
        .where('user_id', '=', user.id)
        .where('period_kind', '=', 'WEEK')
        .where(
          'source_tableau_id',
          'in',
          tableaux.map((tableau) => tableau.id),
        )
        .orderBy('earned_at', 'desc')
        .execute();

      const badgesByTableau = new Map<string, CardBadge>();
      for (const row of badgeRows) {
        if (row.source_tableau_id === null || badgesByTableau.has(row.source_tableau_id)) {
          continue;
        }
        badgesByTableau.set(row.source_tableau_id, {
          key: row.badge_key,
          periodKind: row.period_kind,
          periodLabel: row.period_label,
          label: badgePeriodLabel(row.period_kind, row.period_label),
        });
      }

      // Une seule requête `user_cards` pour toutes les cartes référencées
      // (revérifie la possession : une FK ne garantit pas l'appartenance).
      const cardIds = tableaux
        .flatMap((tableau) => [
          tableau.region_card_id,
          tableau.departement_card_id,
          tableau.commune_card_id,
          tableau.rue_card_id,
        ])
        .filter((id) => id !== null);

      const cardRows =
        cardIds.length === 0
          ? []
          : await db
              .selectFrom('user_cards')
              .select(['id', 'category', 'ref_code', 'score', 'rarity', 'locked'])
              .where('id', 'in', cardIds)
              .where('user_id', '=', user.id)
              .execute();
      const cardsById = new Map(cardRows.map((row) => [row.id, row]));
      const noms = await resolveCardNoms(db, cardRows);
      // Les badges des cartes de toute la liste se lisent en un appel, comme les noms.
      const cardBadges = await loadCardBadges(
        db,
        cardRows.map((row) => row.id),
      );

      // Résolution des référentiels en 4 requêtes max, puis index en Map O(1).
      const regionCodes = cardRows
        .filter((row) => row.category === 'REGION')
        .map((row) => row.ref_code);
      const departementCodes = cardRows
        .filter((row) => row.category === 'DEPARTEMENT')
        .map((row) => row.ref_code);
      const communeCodes = cardRows
        .filter((row) => row.category === 'COMMUNE')
        .map((row) => row.ref_code);
      const rueCodes = cardRows.filter((row) => row.category === 'RUE').map((row) => row.ref_code);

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

      const regionByCode = new Map(regionRefs.map((row) => [row.code, row]));
      const departementByCode = new Map(departementRefs.map((row) => [row.code, row]));
      const communeByInsee = new Map(communeRefs.map((row) => [row.code_insee, row]));
      const odonymeByCommune = new Map<string, CommuneOdonymeRef[]>();
      for (const row of odonymeRefs) {
        const list = odonymeByCommune.get(row.code_insee) ?? [];
        list.push({ codeInsee: row.code_insee, odonymeId: row.odonyme_id });
        odonymeByCommune.set(row.code_insee, list);
      }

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

      const enriched = tableaux.map((tableau) => {
        const cards: SelectedCards = {
          region: tableau.region_card_id ? (cardsById.get(tableau.region_card_id) ?? null) : null,
          departement: tableau.departement_card_id
            ? (cardsById.get(tableau.departement_card_id) ?? null)
            : null,
          commune: tableau.commune_card_id
            ? (cardsById.get(tableau.commune_card_id) ?? null)
            : null,
          rue: tableau.rue_card_id ? (cardsById.get(tableau.rue_card_id) ?? null) : null,
        };

        const geography = buildTableauGeography(cards, {
          region: cards.region ? (regionByCode.get(cards.region.ref_code) ?? null) : null,
          departement: cards.departement
            ? (departementByCode.get(cards.departement.ref_code) ?? null)
            : null,
          commune: cards.commune ? (communeByInsee.get(cards.commune.ref_code) ?? null) : null,
          odonymes: cards.commune ? (odonymeByCommune.get(cards.commune.ref_code) ?? []) : [],
        });

        const scores = {
          region: cards.region?.score ?? 0,
          departement: cards.departement?.score ?? 0,
          commune: cards.commune?.score ?? 0,
          rue: cards.rue?.score ?? 0,
        };
        const evaluation = evaluateTableau(scores, geography);
        const complete =
          cards.region !== null &&
          cards.departement !== null &&
          cards.commune !== null &&
          cards.rue !== null;
        const signature = signatureOfSelected(cards);
        const eligibility = eligibilityOf(
          crowns.get(signature) ?? null,
          targetWeek,
          palmaresConfig,
        );

        return { tableau, cards, evaluation, complete, eligibility };
      });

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
        badge: badgesByTableau.get(tableau.id) ?? null,
        cards: {
          region: cards.region
            ? toListedSlotCard(
                noms,
                'REGION',
                cards.region,
                cardBadges.get(cards.region.id) ?? null,
              )
            : null,
          departement: cards.departement
            ? toListedSlotCard(
                noms,
                'DEPARTEMENT',
                cards.departement,
                cardBadges.get(cards.departement.id) ?? null,
              )
            : null,
          commune: cards.commune
            ? toListedSlotCard(
                noms,
                'COMMUNE',
                cards.commune,
                cardBadges.get(cards.commune.id) ?? null,
              )
            : null,
          rue: cards.rue
            ? toListedSlotCard(noms, 'RUE', cards.rue, cardBadges.get(cards.rue.id) ?? null)
            : null,
        },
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
          if (new Set(cardIds).size !== 4) {
            throw new HttpError(
              400,
              'INVALID_CARD_SET',
              'Les quatre cartes doivent être distinctes.',
            );
          }

          const owned = await trx
            .selectFrom('user_cards')
            .select(['id', 'category', 'ref_code', 'score', 'rarity', 'locked'])
            .where('id', 'in', cardIds)
            .where('user_id', '=', user.id)
            .where('locked', '=', false)
            .forUpdate()
            .execute();

          if (owned.length !== 4) {
            throw new HttpError(
              403,
              'CARD_NOT_OWNED',
              'Vous ne possédez pas toutes ces cartes ou elles sont verrouillées.',
            );
          }

          const byId = new Map(owned.map((row) => [row.id, row]));
          const cards: SelectedCards = {
            region: byId.get(body.regionCardId) ?? null,
            departement: byId.get(body.departementCardId) ?? null,
            commune: byId.get(body.communeCardId) ?? null,
            rue: byId.get(body.rueCardId) ?? null,
          };

          assertSlotsMatch(cards);

          const geography = await resolveGeography(trx, cards);
          const scores = {
            region: cards.region?.score ?? 0,
            departement: cards.departement?.score ?? 0,
            commune: cards.commune?.score ?? 0,
            rue: cards.rue?.score ?? 0,
          };
          const evaluation = evaluateTableau(scores, geography);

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

          const secretKeys = tableauSecrets({
            rarities: owned.map((row) => row.rarity),
            multiplier: evaluation.alignment.multiplier,
          });
          const unlocked = await unlockSecrets(trx, user.id, secretKeys);

          return {
            id: inserted.id,
            name: inserted.name,
            createdAt: inserted.created_at.toISOString(),
            cards: {
              region: toSlotCard(noms, 'REGION', cards.region as CardRow),
              departement: toSlotCard(noms, 'DEPARTEMENT', cards.departement as CardRow),
              commune: toSlotCard(noms, 'COMMUNE', cards.commune as CardRow),
              rue: toSlotCard(noms, 'RUE', cards.rue as CardRow),
            },
            alignment: evaluation.alignment,
            total: evaluation.total,
            eligibility,
            unlocked,
          };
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
          const existing = await trx
            .selectFrom('tableaux')
            .select([
              'id',
              'name',
              'region_card_id',
              'departement_card_id',
              'commune_card_id',
              'rue_card_id',
            ])
            .where('id', '=', params.id)
            .where('user_id', '=', user.id)
            .forUpdate()
            .executeTakeFirst();

          if (!existing) {
            throw new HttpError(404, 'TABLEAU_NOT_FOUND', 'Tableau introuvable.');
          }

          if (
            body.name === undefined &&
            body.regionCardId === undefined &&
            body.departementCardId === undefined &&
            body.communeCardId === undefined &&
            body.rueCardId === undefined
          ) {
            throw new HttpError(400, 'INVALID_CARD_SET', 'Aucune modification fournie.');
          }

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
            throw new HttpError(
              400,
              'INVALID_CARD_SET',
              'Les quatre cartes doivent être fournies.',
            );
          }

          const cardIds = [regionCardId, departementCardId, communeCardId, rueCardId];
          if (new Set(cardIds).size !== 4) {
            throw new HttpError(
              400,
              'INVALID_CARD_SET',
              'Les quatre cartes doivent être distinctes.',
            );
          }

          const owned = await trx
            .selectFrom('user_cards')
            .select(['id', 'category', 'ref_code', 'score', 'rarity', 'locked'])
            .where('id', 'in', cardIds)
            .where('user_id', '=', user.id)
            .where('locked', '=', false)
            .forUpdate()
            .execute();

          if (owned.length !== 4) {
            throw new HttpError(
              403,
              'CARD_NOT_OWNED',
              'Vous ne possédez pas toutes ces cartes ou elles sont verrouillées.',
            );
          }

          const byId = new Map(owned.map((row) => [row.id, row]));
          const cards: SelectedCards = {
            region: byId.get(regionCardId) ?? null,
            departement: byId.get(departementCardId) ?? null,
            commune: byId.get(communeCardId) ?? null,
            rue: byId.get(rueCardId) ?? null,
          };

          assertSlotsMatch(cards);

          const geography = await resolveGeography(trx, cards);
          const scores = {
            region: cards.region?.score ?? 0,
            departement: cards.departement?.score ?? 0,
            commune: cards.commune?.score ?? 0,
            rue: cards.rue?.score ?? 0,
          };
          const evaluation = evaluateTableau(scores, geography);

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
            cards: {
              region: toSlotCard(noms, 'REGION', cards.region as CardRow),
              departement: toSlotCard(noms, 'DEPARTEMENT', cards.departement as CardRow),
              commune: toSlotCard(noms, 'COMMUNE', cards.commune as CardRow),
              rue: toSlotCard(noms, 'RUE', cards.rue as CardRow),
            },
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
