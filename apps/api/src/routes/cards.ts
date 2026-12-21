import { CATEGORY, RARITY } from '@hexamap/shared';
import { Elysia, t } from 'elysia';
import { db } from '../db';
import { authPlugin } from '../middleware/auth';
import { loadCardBadgeList, loadCardBadges, resolveCardDetail } from '../services/card-detail';
import { loadChronique } from '../services/chronique';
import {
  cardNomKey,
  resolveCardAssets,
  resolveCardNoms,
  resolveCardPostalCodes,
} from '../services/draw';
import { loadEngagedCardIds } from '../services/engagement';
import { secretTitle } from '../services/secrets';
import { loadUsedInTableaux } from '../services/tableaux';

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
  t.Literal('MONUMENT'),
]);

/** Origine du score, orthogonale à `source` (§4.2). `UNKNOWN` n'est écrit que par le rattrapage. */
const kindSchema = t.Union([
  t.Literal('BASE'),
  t.Literal('RENOVATED'),
  t.Literal('CRAFT'),
  t.Literal('UNKNOWN'),
]);

export const badgeSchema = t.Object(
  {
    key: t.Union([t.Literal('OR'), t.Literal('ARGENT'), t.Literal('BRONZE')]),
    periodKind: t.Union([t.Literal('WEEK'), t.Literal('DAY'), t.Literal('THEME')]),
    periodLabel: t.String(),
    label: t.String(),
  },
  { additionalProperties: false },
);

const cardSchema = t.Object(
  {
    id: t.String(),
    category: categorySchema,
    refCode: t.String(),
    nom: t.String(),
    codePostal: t.Union([t.String(), t.Null()]),
    blasonUrl: t.Union([t.String(), t.Null()]),
    blasonCredit: t.Union([t.String(), t.Null()]),
    rarity: t.Union([raritySchema, t.Null()]),
    score: t.Union([t.Integer(), t.Null()]),
    acquiredAt: t.String(),
    source: t.Union([
      t.Literal('TICKET'),
      t.Literal('MARKET'),
      t.Literal('REWARD'),
      t.Literal('CRAFT'),
      t.Literal('BASE'),
    ]),
    kind: kindSchema,
    locked: t.Boolean(),
    usedInTableaux: t.Boolean(),
    engaged: t.Boolean(),
    badge: t.Union([badgeSchema, t.Null()]),
  },
  { additionalProperties: false },
);

const rarityCountSchema = t.Object(
  { rarity: raritySchema, count: t.Integer() },
  { additionalProperties: false },
);
const categoryCountSchema = t.Object(
  { category: categorySchema, count: t.Integer() },
  { additionalProperties: false },
);

const statsSchema = t.Object(
  {
    total: t.Integer(),
    byRarity: t.Array(rarityCountSchema),
    byCategory: t.Array(categoryCountSchema),
  },
  { additionalProperties: false },
);

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const ownerSchema = t.Object(
  {
    id: t.String(),
    pseudo: t.Union([t.String(), t.Null()]),
    // Le titre est déjà résolu en libellé par le service : jamais une clé.
    title: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

const rueCommuneSchema = t.Object(
  {
    codeInsee: t.String(),
    nom: t.String(),
    codeDepartement: t.String(),
    nomDepartement: t.String(),
    codeRegion: t.String(),
    nomRegion: t.String(),
  },
  { additionalProperties: false },
);

const detailSchema = t.Object(
  {
    population: t.Union([t.Integer(), t.Null()]),
    nbCommunes: t.Union([t.Integer(), t.Null()]),
    latitude: t.Union([t.Number(), t.Null()]),
    longitude: t.Union([t.Number(), t.Null()]),
    codeDepartement: t.Union([t.String(), t.Null()]),
    nomDepartement: t.Union([t.String(), t.Null()]),
    codeRegion: t.Union([t.String(), t.Null()]),
    nomRegion: t.Union([t.String(), t.Null()]),
    communes: t.Union([t.Array(rueCommuneSchema), t.Null()]),
    description: t.Optional(t.Union([t.String(), t.Null()])),
    edition: t.Optional(t.Union([t.String(), t.Null()])),
    imageUrl: t.Optional(t.Union([t.String(), t.Null()])),
    imageCredit: t.Optional(t.Union([t.String(), t.Null()])),
  },
  { additionalProperties: false },
);

const marketStatusSchema = t.Union([t.Literal('OPEN'), t.Literal('SOLD'), t.Literal('CANCELLED')]);

const chroniqueFaitSchema = t.Object(
  { label: t.String(), valeur: t.String() },
  { additionalProperties: false },
);

/** La chronique exposée : le crédit porte sa licence, jamais `fetched_at` ni `wikidata_id`. */
const chroniqueSchema = t.Object(
  {
    resume: t.String(),
    faits: t.Array(chroniqueFaitSchema),
    sourceTitre: t.Union([t.String(), t.Null()]),
    sourceUrl: t.String(),
    licence: t.String(),
  },
  { additionalProperties: false },
);

const listingSummarySchema = t.Object(
  {
    id: t.String(),
    price: t.Integer(),
    status: marketStatusSchema,
    createdAt: t.String(),
  },
  { additionalProperties: false },
);

const cardDetailSchema = t.Object(
  {
    card: t.Object(
      {
        id: t.String(),
        category: categorySchema,
        refCode: t.String(),
        nom: t.String(),
        rarity: t.Union([raritySchema, t.Null()]),
        score: t.Union([t.Integer(), t.Null()]),
        acquiredAt: t.String(),
        source: t.Union([
          t.Literal('TICKET'),
          t.Literal('MARKET'),
          t.Literal('REWARD'),
          t.Literal('CRAFT'),
          t.Literal('BASE'),
        ]),
        kind: kindSchema,
        locked: t.Boolean(),
        usedInTableaux: t.Boolean(),
        engaged: t.Boolean(),
        blasonUrl: t.Union([t.String(), t.Null()]),
        blasonCredit: t.Union([t.String(), t.Null()]),
        owner: ownerSchema,
        detail: detailSchema,
        listing: t.Union([listingSummarySchema, t.Null()]),
        badge: t.Union([badgeSchema, t.Null()]),
        badges: t.Array(badgeSchema),
        chronique: t.Union([chroniqueSchema, t.Null()]),
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

export const cardRoutes = new Elysia({ name: 'routes.cards' })
  .use(authPlugin)
  .get(
    '/cards',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const limit = Math.max(query.limit ?? 20, 1);
      const offset = query.offset ?? 0;

      let builder = db.selectFrom('user_cards').where('user_id', '=', user.id);
      if (query.category) {
        builder = builder.where('category', '=', query.category);
      }
      if (query.rarity) {
        builder = builder.where('rarity', '=', query.rarity);
      }

      const totalRow = await builder.select(db.fn.countAll().as('total')).executeTakeFirstOrThrow();
      const total = Number(totalRow.total);

      const rows = await builder
        .select([
          'id',
          'category',
          'ref_code',
          'rarity',
          'score',
          'acquired_at',
          'source',
          'kind',
          'locked',
        ])
        .orderBy('acquired_at', 'desc')
        // Départage stable : deux cartes acquises au même instant gardent un ordre
        // déterministe d'une page à l'autre, donc `offset` ne saute ni ne duplique.
        .orderBy('id', 'desc')
        .limit(limit)
        .offset(offset)
        .execute();

      const noms = await resolveCardNoms(db, rows);
      const assets = await resolveCardAssets(db, rows);
      // Une seule requête de plus, et seulement s'il y a des communes dans la page.
      const postalCodes = await resolveCardPostalCodes(db, rows);
      // Les badges de toute la page se lisent en un appel : jamais une requête par carte.
      const badges = await loadCardBadges(
        db,
        rows.map((r) => r.id),
      );
      const cardIds = rows.map((r) => r.id);
      const [usedInTableaux, engagedInOperations] = await Promise.all([
        loadUsedInTableaux(db, cardIds),
        loadEngagedCardIds(db, user.id, cardIds),
      ]);

      const items = rows.map((r) => {
        const asset = assets.get(cardNomKey(r.category, r.ref_code));
        return {
          id: r.id,
          category: r.category,
          refCode: r.ref_code,
          nom: noms.get(cardNomKey(r.category, r.ref_code)) ?? '',
          codePostal:
            r.category === 'COMMUNE'
              ? (postalCodes.get(cardNomKey(r.category, r.ref_code)) ?? null)
              : null,
          blasonUrl: asset?.blasonUrl ?? null,
          blasonCredit: asset?.blasonCredit ?? null,
          rarity: r.rarity,
          score: r.score,
          acquiredAt: r.acquired_at.toISOString(),
          source: r.source,
          kind: r.kind,
          locked: r.locked,
          usedInTableaux: usedInTableaux.has(r.id),
          engaged: usedInTableaux.has(r.id) || engagedInOperations.has(r.id),
          badge: badges.get(r.id) ?? null,
        };
      });

      return { items, total };
    },
    {
      query: t.Object({
        category: t.Optional(categorySchema),
        rarity: t.Optional(raritySchema),
        limit: t.Optional(t.Integer({ minimum: 1 })),
        offset: t.Optional(t.Integer({ minimum: 0 })),
      }),
      response: {
        200: t.Object(
          { items: t.Array(cardSchema), total: t.Integer() },
          { additionalProperties: false },
        ),
        401: errorSchema,
      },
    },
  )
  .get(
    '/collection/stats',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const rows = await db
        .selectFrom('user_cards')
        .select(['category', 'rarity'])
        .where('user_id', '=', user.id)
        .execute();

      const total = rows.length;
      const byRarity = RARITY.map((rarity) => ({
        rarity,
        count: rows.filter((r) => r.rarity === rarity).length,
      }));
      const byCategory = CATEGORY.map((category) => ({
        category,
        count: rows.filter((r) => r.category === category).length,
      }));

      return { total, byRarity, byCategory };
    },
    {
      response: {
        200: statsSchema,
        401: errorSchema,
      },
    },
  )
  .get(
    '/cards/:id',
    async ({ user, params, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const card = await db
        .selectFrom('user_cards')
        .select([
          'id',
          'user_id',
          'category',
          'ref_code',
          'rarity',
          'score',
          'acquired_at',
          'source',
          'kind',
          'locked',
        ])
        .where('id', '=', params.id)
        .executeTakeFirst();

      if (!card) {
        set.status = 404;
        return { code: 'CARD_NOT_FOUND', message: 'Carte introuvable.' };
      }

      const listing = await db
        .selectFrom('market_listings')
        .select(['id', 'price', 'status', 'created_at'])
        .where('user_card_id', '=', card.id)
        .where('status', '=', 'OPEN')
        .executeTakeFirst();

      // Une carte n'est exposée qu'à son propriétaire, tant qu'elle est en vente,
      // ou à la partie adverse d'une offre d'échange ouverte : sans cette
      // troisième voie, le destinataire ne pourrait pas ouvrir ce qu'on lui offre.
      if (card.user_id !== user.id && !listing) {
        const engaged = await db
          .selectFrom('trade_offers')
          .select('id')
          .where('status', '=', 'PENDING')
          .where((eb) =>
            eb.and([
              eb.or([eb('offered_card_id', '=', card.id), eb('requested_card_id', '=', card.id)]),
              eb.or([eb('proposer_id', '=', user.id), eb('receiver_id', '=', user.id)]),
            ]),
          )
          .executeTakeFirst();

        if (!engaged) {
          set.status = 403;
          return { code: 'CARD_NOT_VISIBLE', message: "Cette carte n'est pas exposée." };
        }
      }

      const refs = [{ category: card.category, ref_code: card.ref_code }];
      const key = cardNomKey(card.category, card.ref_code);
      const usedInTableaux = (await loadUsedInTableaux(db, [card.id])).has(card.id);
      const engaged =
        usedInTableaux || (await loadEngagedCardIds(db, card.user_id, [card.id])).has(card.id);

      const [owner, detail, noms, assets, badges, chronique] = await Promise.all([
        db
          .selectFrom('user')
          .leftJoin('user_profiles', 'user_profiles.user_id', 'user.id')
          .select(['user.id as id', 'user.pseudo as pseudo', 'user_profiles.title as title'])
          .where('user.id', '=', card.user_id)
          .executeTakeFirst(),
        resolveCardDetail(db, card.category, card.ref_code),
        resolveCardNoms(db, refs),
        resolveCardAssets(db, refs),
        loadCardBadgeList(db, card.id),
        loadChronique(card.category, card.ref_code),
      ]);

      const asset = assets.get(key);

      return {
        card: {
          id: card.id,
          category: card.category,
          refCode: card.ref_code,
          nom: noms.get(key) ?? '',
          rarity: card.rarity,
          score: card.score,
          acquiredAt: card.acquired_at.toISOString(),
          source: card.source,
          kind: card.kind,
          locked: card.locked,
          usedInTableaux,
          engaged,
          blasonUrl: asset?.blasonUrl ?? null,
          blasonCredit: asset?.blasonCredit ?? null,
          owner: {
            id: owner?.id ?? card.user_id,
            pseudo: owner?.pseudo ?? null,
            title: secretTitle(owner?.title ?? null),
          },
          detail,
          listing: listing
            ? {
                id: listing.id,
                price: listing.price,
                status: listing.status,
                createdAt: listing.created_at.toISOString(),
              }
            : null,
          badge: badges[0] ?? null,
          badges,
          chronique,
        },
      };
    },
    {
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      response: {
        200: cardDetailSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
      },
    },
  );
