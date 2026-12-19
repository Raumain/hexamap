import { Elysia, t } from 'elysia';
import { db } from '../db';
import { loadSharedCard } from '../services/share-card';

const categorySchema = t.Union([
  t.Literal('REGION'),
  t.Literal('DEPARTEMENT'),
  t.Literal('COMMUNE'),
  t.Literal('RUE'),
  t.Literal('MONUMENT'),
]);

const raritySchema = t.Union([
  t.Literal('COMMUNE'),
  t.Literal('INHABITUELLE'),
  t.Literal('RARE'),
  t.Literal('EPIQUE'),
  t.Literal('LEGENDAIRE'),
  t.Literal('MYTHIQUE'),
]);

const placeSchema = t.Object(
  { code: t.String(), nom: t.String() },
  { additionalProperties: false },
);

const detailSchema = t.Object(
  {
    population: t.Union([t.Integer(), t.Null()]),
    nbCommunes: t.Union([t.Integer(), t.Null()]),
    codeDepartement: t.Union([t.String(), t.Null()]),
    nomDepartement: t.Union([t.String(), t.Null()]),
    codeRegion: t.Union([t.String(), t.Null()]),
    nomRegion: t.Union([t.String(), t.Null()]),
    description: t.Union([t.String(), t.Null()]),
    edition: t.Union([t.String(), t.Null()]),
    imageUrl: t.Union([t.String(), t.Null()]),
    imageCredit: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

const sharedCardSchema = t.Object(
  {
    id: t.String(),
    category: categorySchema,
    categoryLabel: t.String(),
    refCode: t.String(),
    nom: t.String(),
    rarity: t.Union([raritySchema, t.Null()]),
    rarityLabel: t.Union([t.String(), t.Null()]),
    score: t.Union([t.Integer(), t.Null()]),
    blasonUrl: t.Union([t.String(), t.Null()]),
    blasonCredit: t.Union([t.String(), t.Null()]),
    ownerPseudo: t.Union([t.String(), t.Null()]),
    region: t.Union([placeSchema, t.Null()]),
    departement: t.Union([placeSchema, t.Null()]),
    detail: detailSchema,
  },
  { additionalProperties: false },
);

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const notFound = {
  code: 'SHARE_CARD_NOT_FOUND',
  message: 'Cette carte partagée est introuvable.',
};

/**
 * Page publique d'une carte gagnée : route sans session, qui n'expose que la
 * carte et le pseudo du propriétaire si sa vitrine n'est pas privée.
 */
export const shareRoutes = new Elysia({ name: 'routes.share' }).get(
  '/share/cards/:cardId',
  async ({ params, set }) => {
    // Le pseudo du propriétaire dépend de `profile_public` : une réponse
    // partagée en cache HTTP pourrait le figer après passage en vitrine privée.
    set.headers['Cache-Control'] = 'private, no-cache';
    const card = await loadSharedCard(db, params.cardId);
    if (card === null) {
      set.status = 404;
      return notFound;
    }
    return { card };
  },
  {
    // Le paramètre reste une simple chaîne : un UUID invalide est un 404 de la
    // ressource, jamais une 422 de validation de route.
    params: t.Object({ cardId: t.String() }),
    response: {
      200: t.Object({ card: sharedCardSchema }, { additionalProperties: false }),
      404: errorSchema,
      500: errorSchema,
    },
  },
);
