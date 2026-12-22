import { t } from 'elysia';

/**
 * Contrats TypeBox partagés entre plusieurs routes. Module neutre : il
 * n'importe aucune route, ce qui évite les dépendances route → route.
 */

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

export const badgeSchema = t.Object(
  {
    key: t.Union([t.Literal('OR'), t.Literal('ARGENT'), t.Literal('BRONZE')]),
    periodKind: t.Union([t.Literal('WEEK'), t.Literal('DAY'), t.Literal('THEME')]),
    periodLabel: t.String(),
    label: t.String(),
  },
  { additionalProperties: false },
);

/** Un secret acquis, tel qu'il sort sur le réseau ; partagé avec les tableaux. */
export const unlockedSecretSchema = t.Object(
  {
    key: t.String(),
    label: t.String(),
    description: t.String(),
    payout: t.Number(),
    title: t.Optional(t.String()),
  },
  { additionalProperties: false },
);

const kindSchema = t.Union([
  t.Literal('CARD'),
  t.Literal('TREASURE'),
  t.Literal('TWIN'),
  t.Literal('STATION'),
  t.Literal('BELVEDERE'),
  t.Literal('RENOVATION'),
]);

const maskedCardSchema = t.Object(
  {
    category: categorySchema,
    refCode: t.String(),
    rarity: raritySchema,
    score: t.Integer(),
    nom: t.String(),
    blasonUrl: t.Union([t.String(), t.Null()]),
    blasonCredit: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

export const maskedCellSchema = t.Object(
  {
    index: t.Integer(),
    revealed: t.Boolean(),
    distance: t.Union([t.Integer(), t.Null()]),
    kind: t.Union([kindSchema, t.Null()]),
    nom: t.Union([t.String(), t.Null()]),
    card: t.Union([maskedCardSchema, t.Null()]),
  },
  { additionalProperties: false },
);

export const maskedTicketSchema = t.Object(
  {
    id: t.String(),
    status: t.Union([t.Literal('ACTIVE'), t.Literal('EXHAUSTED'), t.Literal('EXPIRED')]),
    scrapesRemaining: t.Integer(),
    renovationPending: t.Boolean(),
    createdAt: t.String(),
    expiresAt: t.Union([t.String(), t.Null()]),
    cells: t.Array(maskedCellSchema),
    treasureFound: t.Boolean(),
    treasureIndex: t.Union([t.Integer(), t.Null()]),
  },
  { additionalProperties: false },
);

export const palmaresCardSchema = t.Object(
  {
    // `null` pour une carte fusionnée : le web n'a alors aucun lien à construire.
    cardId: t.Union([t.String(), t.Null()]),
    category: categorySchema,
    refCode: t.String(),
    nom: t.String(),
    rarity: raritySchema,
    score: t.Integer(),
    blasonUrl: t.Union([t.String(), t.Null()]),
    blasonCredit: t.Union([t.String(), t.Null()]),
    badge: t.Union([badgeSchema, t.Null()]),
  },
  { additionalProperties: false },
);

export const playerSchema = t.Object(
  {
    id: t.String(),
    pseudo: t.String(),
    profilePublic: t.Boolean(),
    // Le titre est déjà résolu en libellé par le service : jamais une clé.
    title: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);
