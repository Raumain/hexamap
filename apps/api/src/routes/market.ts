import type { CardCategory, MarketStatus, Rarity } from '@hexamap/db';
import { Elysia, t } from 'elysia';
import { db } from '../db';
import { requireRarity, requireScore } from '../lib/card-fields';
import { HttpError } from '../lib/http-error';
import { invalidatePlayerSeoCache } from '../lib/seo-body';
import { authPlugin } from '../middleware/auth';
import { type CardBadge, loadCardBadges } from '../services/card-detail';
import {
  type CardAssets,
  cardNomKey,
  type Executor,
  resolveCardAssets,
  resolveCardNoms,
} from '../services/draw';
import { emitNotification } from '../services/notifications';
import { recordCardRarityQuest } from '../services/quests';
import { evaluateCadastre, evaluateMecene, secretTitle } from '../services/secrets';
import { detachCardsFromTableaux, loadUsedInTableaux } from '../services/tableaux';
import { expireOffersForUser, findOpenOfferForCard } from '../services/trade';
import { notifyWishlistMatchesForListing } from '../services/wishlist';
import { badgeSchema } from './cards';
import { unlockedSecretSchema } from './secrets';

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

const statusSchema = t.Union([t.Literal('OPEN'), t.Literal('SOLD'), t.Literal('CANCELLED')]);

const sellerSchema = t.Object(
  {
    id: t.String(),
    pseudo: t.Union([t.String(), t.Null()]),
    // Le titre est déjà résolu en libellé par le service : jamais une clé.
    title: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

const marketCardSchema = t.Object(
  {
    id: t.String(),
    category: categorySchema,
    refCode: t.String(),
    nom: t.String(),
    blasonUrl: t.Union([t.String(), t.Null()]),
    blasonCredit: t.Union([t.String(), t.Null()]),
    rarity: raritySchema,
    score: t.Integer(),
    usedInTableaux: t.Boolean(),
    badge: t.Union([badgeSchema, t.Null()]),
  },
  { additionalProperties: false },
);

const listingSchema = t.Object(
  {
    id: t.String(),
    price: t.Integer(),
    status: statusSchema,
    createdAt: t.String(),
    soldAt: t.Union([t.String(), t.Null()]),
    buyerId: t.Union([t.String(), t.Null()]),
    seller: sellerSchema,
    card: marketCardSchema,
  },
  { additionalProperties: false },
);

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

/** Ligne d'annonce jointe à son vendeur et à sa carte. */
interface ListingRow {
  id: string;
  price: number;
  status: MarketStatus;
  createdAt: Date;
  soldAt: Date | null;
  buyerId: string | null;
  sellerId: string;
  sellerPseudo: string | null;
  sellerTitle: string | null;
  cardId: string;
  cardCategory: CardCategory;
  cardRefCode: string;
  cardRarity: Rarity | null;
  cardScore: number | null;
}

const LISTING_SELECT = [
  'ml.id as id',
  'ml.price as price',
  'ml.status as status',
  'ml.created_at as createdAt',
  'ml.sold_at as soldAt',
  'ml.buyer_id as buyerId',
  'seller.id as sellerId',
  'seller.pseudo as sellerPseudo',
  'seller_profile.title as sellerTitle',
  'uc.id as cardId',
  'uc.category as cardCategory',
  'uc.ref_code as cardRefCode',
  'uc.rarity as cardRarity',
  'uc.score as cardScore',
] as const;

/** Projette une ligne jointe vers la forme publique `listingSchema`. */
function toListing(
  row: ListingRow,
  nom: string,
  assets: Map<string, CardAssets>,
  badge: CardBadge | null,
  usedInTableaux: boolean,
) {
  const asset = assets.get(cardNomKey(row.cardCategory, row.cardRefCode));
  return {
    id: row.id,
    price: row.price,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    soldAt: row.soldAt?.toISOString() ?? null,
    buyerId: row.buyerId,
    seller: {
      id: row.sellerId,
      pseudo: row.sellerPseudo,
      title: secretTitle(row.sellerTitle ?? null),
    },
    card: {
      id: row.cardId,
      category: row.cardCategory,
      refCode: row.cardRefCode,
      nom,
      blasonUrl: asset?.blasonUrl ?? null,
      blasonCredit: asset?.blasonCredit ?? null,
      rarity: requireRarity(row.cardRarity),
      score: requireScore(row.cardScore),
      usedInTableaux,
      badge,
    },
  };
}

/** Relit une annonce jointe (vendeur + carte) et résout son nom d'affichage. */
async function fetchListing(exec: Executor, listingId: string) {
  const row = await exec
    .selectFrom('market_listings as ml')
    .innerJoin('user as seller', 'seller.id', 'ml.seller_id')
    .leftJoin('user_profiles as seller_profile', 'seller_profile.user_id', 'seller.id')
    .innerJoin('user_cards as uc', 'uc.id', 'ml.user_card_id')
    .select([...LISTING_SELECT])
    .where('ml.id', '=', listingId)
    .executeTakeFirst();

  if (!row) return null;

  const entries = [{ category: row.cardCategory, ref_code: row.cardRefCode }];
  const noms = await resolveCardNoms(exec, entries);
  const assets = await resolveCardAssets(exec, entries);
  const badges = await loadCardBadges(exec, [row.cardId]);
  const usedInTableaux = await loadUsedInTableaux(exec, [row.cardId]);

  return toListing(
    row,
    noms.get(cardNomKey(row.cardCategory, row.cardRefCode)) ?? '',
    assets,
    badges.get(row.cardId) ?? null,
    usedInTableaux.has(row.cardId),
  );
}

interface ListFilters {
  onlyOpen: boolean;
  sellerId?: string;
  category?: CardCategory;
  rarity?: Rarity;
  limit: number;
  offset: number;
}

/** Page d'annonces jointe (vendeur + carte) avec total sur les mêmes filtres. */
async function queryListings(exec: Executor, filters: ListFilters) {
  let page = exec
    .selectFrom('market_listings as ml')
    .innerJoin('user as seller', 'seller.id', 'ml.seller_id')
    .leftJoin('user_profiles as seller_profile', 'seller_profile.user_id', 'seller.id')
    .innerJoin('user_cards as uc', 'uc.id', 'ml.user_card_id');

  let count = exec
    .selectFrom('market_listings as ml')
    .innerJoin('user_cards as uc', 'uc.id', 'ml.user_card_id');

  if (filters.onlyOpen) {
    page = page.where('ml.status', '=', 'OPEN');
    count = count.where('ml.status', '=', 'OPEN');
  }
  if (filters.sellerId !== undefined) {
    page = page.where('ml.seller_id', '=', filters.sellerId);
    count = count.where('ml.seller_id', '=', filters.sellerId);
  }
  if (filters.category !== undefined) {
    page = page.where('uc.category', '=', filters.category);
    count = count.where('uc.category', '=', filters.category);
  }
  if (filters.rarity !== undefined) {
    page = page.where('uc.rarity', '=', filters.rarity);
    count = count.where('uc.rarity', '=', filters.rarity);
  }

  const rows = await page
    .select([...LISTING_SELECT])
    .orderBy('ml.created_at', 'desc')
    .limit(filters.limit)
    .offset(filters.offset)
    .execute();

  const countRow = await count.select(exec.fn.countAll().as('total')).executeTakeFirstOrThrow();

  const entries = rows.map((r) => ({ category: r.cardCategory, ref_code: r.cardRefCode }));
  const noms = await resolveCardNoms(exec, entries);
  const assets = await resolveCardAssets(exec, entries);
  // Un seul appel pour les badges de toute la page : jamais une requête par annonce.
  const badges = await loadCardBadges(
    exec,
    rows.map((r) => r.cardId),
  );
  const usedInTableaux = await loadUsedInTableaux(
    exec,
    rows.map((r) => r.cardId),
  );

  return {
    items: rows.map((r) =>
      toListing(
        r,
        noms.get(cardNomKey(r.cardCategory, r.cardRefCode)) ?? '',
        assets,
        badges.get(r.cardId) ?? null,
        usedInTableaux.has(r.cardId),
      ),
    ),
    total: Number(countRow.total),
  };
}

/** L'annonce achetée, verrouillée : absente, fermée ou la sienne sont refusées. */
async function lockPurchasableListing(trx: Executor, listingId: string, buyerId: string) {
  const listing = await trx
    .selectFrom('market_listings')
    .selectAll()
    .where('id', '=', listingId)
    .forUpdate()
    .executeTakeFirst();

  if (!listing) {
    throw new HttpError(404, 'LISTING_NOT_FOUND', 'Annonce introuvable.');
  }
  if (listing.status !== 'OPEN') {
    throw new HttpError(409, 'LISTING_NOT_OPEN', "Cette annonce n'est plus disponible.");
  }
  if (listing.seller_id === buyerId) {
    throw new HttpError(
      403,
      'CANNOT_BUY_OWN_CARD',
      'Vous ne pouvez pas acheter votre propre carte.',
    );
  }

  return listing;
}

/**
 * Verrou déterministe des deux portefeuilles (ordre par id) pour éviter tout
 * interblocage entre deux achats croisés.
 */
async function lockSaleWallets(trx: Executor, listing: { seller_id: string }, buyerId: string) {
  const lockedUsers = await trx
    .selectFrom('user')
    .select(['id', 'currency', 'pseudo'])
    .where('id', 'in', [buyerId, listing.seller_id])
    .orderBy('id')
    .forUpdate()
    .execute();

  const buyer = lockedUsers.find((u) => u.id === buyerId);
  const seller = lockedUsers.find((u) => u.id === listing.seller_id);
  if (!buyer || !seller) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Utilisateur introuvable.');
  }

  return { buyer, seller };
}

/** Vérifie le solde de l'acheteur avant toute écriture et rend ce solde. */
function requireAffordableBalance(buyer: { currency: number | null }, price: number): number {
  const balance = buyer.currency ?? 0;
  if (balance < price) {
    throw new HttpError(409, 'INSUFFICIENT_FUNDS', 'Solde insuffisant pour cet achat.');
  }
  return balance;
}

/** La carte vendue, verrouillée, doit toujours appartenir au vendeur. */
async function lockSoldCard(trx: Executor, listing: { user_card_id: string; seller_id: string }) {
  const card = await trx
    .selectFrom('user_cards')
    .selectAll()
    .where('id', '=', listing.user_card_id)
    .forUpdate()
    .executeTakeFirst();

  if (!card) {
    throw new HttpError(404, 'CARD_NOT_FOUND', 'Carte introuvable.');
  }
  if (card.user_id !== listing.seller_id) {
    throw new HttpError(409, 'CARD_OWNERSHIP_MISMATCH', "La carte n'appartient plus au vendeur.");
  }

  return { ...card, rarity: requireRarity(card.rarity), score: requireScore(card.score) };
}

export const marketRoutes = new Elysia({ name: 'routes.market', prefix: '/market' })
  .use(authPlugin)
  .get(
    '/listings',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const { items, total } = await queryListings(db, {
        onlyOpen: true,
        category: query.category,
        rarity: query.rarity,
        limit: query.limit ?? 20,
        offset: query.offset ?? 0,
      });

      return { items, total };
    },
    {
      query: t.Object({
        category: t.Optional(categorySchema),
        rarity: t.Optional(raritySchema),
        limit: t.Optional(t.Integer({ minimum: 1, maximum: 100 })),
        offset: t.Optional(t.Integer({ minimum: 0 })),
      }),
      response: {
        200: t.Object(
          { items: t.Array(listingSchema), total: t.Integer() },
          { additionalProperties: false },
        ),
        401: errorSchema,
      },
    },
  )
  .get(
    '/listings/mine',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const { items, total } = await queryListings(db, {
        onlyOpen: false,
        sellerId: user.id,
        limit: query.limit ?? 20,
        offset: query.offset ?? 0,
      });

      return { items, total };
    },
    {
      query: t.Object({
        limit: t.Optional(t.Integer({ minimum: 1, maximum: 100 })),
        offset: t.Optional(t.Integer({ minimum: 0 })),
      }),
      response: {
        200: t.Object(
          { items: t.Array(listingSchema), total: t.Integer() },
          { additionalProperties: false },
        ),
        401: errorSchema,
      },
    },
  )
  .post(
    '/listings',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        // Aucun ordonnanceur n'existe : une offre expirée doit être constatée
        // avant la garde, sinon elle empêcherait son auteur de vendre sa carte.
        await expireOffersForUser(db, user.id);

        const listingId = await db.transaction().execute(async (trx) => {
          const card = await trx
            .selectFrom('user_cards')
            .selectAll()
            .where('id', '=', body.userCardId)
            .where('user_id', '=', user.id)
            .forUpdate()
            .executeTakeFirst();

          if (!card) {
            throw new HttpError(404, 'CARD_NOT_FOUND', 'Carte introuvable.');
          }

          if (card.category === 'MONUMENT') {
            throw new HttpError(
              409,
              'MONUMENT_NOT_TRADEABLE',
              'Un monument ne peut pas être mis en vente.',
            );
          }

          if (card.locked) {
            throw new HttpError(
              409,
              'CARD_LOCKED',
              'Cette carte est déjà verrouillée (vente en cours ou tableau).',
            );
          }

          const alreadyListed = await trx
            .selectFrom('market_listings')
            .select('id')
            .where('user_card_id', '=', body.userCardId)
            .where('status', '=', 'OPEN')
            .executeTakeFirst();

          if (alreadyListed) {
            throw new HttpError(409, 'CARD_ALREADY_LISTED', 'Cette carte est déjà en vente.');
          }

          // Une carte engagée dans un troc n'entre pas en vente : Le Troc et Le
          // Comptoir s'excluent, et cette garde est le pendant de `CARD_LOCKED`.
          const engaged = await findOpenOfferForCard(trx, body.userCardId);

          if (engaged) {
            throw new HttpError(
              409,
              'CARD_IN_TRADE',
              "Cette carte est engagée dans une offre d'échange. Annulez-la d'abord.",
            );
          }

          const inserted = await trx
            .insertInto('market_listings')
            .values({ seller_id: user.id, user_card_id: body.userCardId, price: body.price })
            .returning('id')
            .executeTakeFirstOrThrow();

          await trx
            .updateTable('user_cards')
            .set({ locked: true })
            .where('id', '=', card.id)
            .execute();

          const noms = await resolveCardNoms(trx, [card]);
          await notifyWishlistMatchesForListing(trx, {
            id: inserted.id,
            sellerId: user.id,
            category: card.category,
            refCode: card.ref_code,
            price: body.price,
            cardName: noms.get(cardNomKey(card.category, card.ref_code)) ?? undefined,
            rarity: requireRarity(card.rarity),
          });

          return inserted.id;
        });

        const listing = await fetchListing(db, listingId);
        if (!listing) {
          throw new HttpError(404, 'LISTING_NOT_FOUND', 'Annonce introuvable.');
        }

        set.status = 201;
        return { listing };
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
        userCardId: t.String({ format: 'uuid' }),
        price: t.Integer({ minimum: 1, maximum: 1_000_000 }),
      }),
      response: {
        201: t.Object({ listing: listingSchema }, { additionalProperties: false }),
        400: errorSchema,
        401: errorSchema,
        404: errorSchema,
        409: errorSchema,
      },
    },
  )
  .post(
    '/listings/:id/buy',
    async ({ user, params, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        const result = await db.transaction().execute(async (trx) => {
          const listing = await lockPurchasableListing(trx, params.id, user.id);
          const { buyer, seller } = await lockSaleWallets(trx, listing, user.id);
          const balance = requireAffordableBalance(buyer, listing.price);
          const card = await lockSoldCard(trx, listing);

          await trx
            .updateTable('user')
            .set({ currency: balance - listing.price })
            .where('id', '=', buyer.id)
            .execute();

          await trx
            .updateTable('user')
            .set({ currency: (seller.currency ?? 0) + listing.price })
            .where('id', '=', seller.id)
            .execute();

          // Toute mutation de `currency` est doublée d'une ligne de grand-livre,
          // dans la même transaction.
          await trx
            .insertInto('currency_ledger')
            .values([
              { user_id: buyer.id, delta: -listing.price, reason: 'MARKET_BUY' },
              { user_id: seller.id, delta: listing.price, reason: 'MARKET_SELL' },
            ])
            .execute();

          // Le nom d'affichage de la carte vendue, résolu par le même helper que
          // la projection des annonces : la salle n'a jamais à refaire la requête.
          const cardNoms = await resolveCardNoms(trx, [
            { category: card.category, ref_code: card.ref_code },
          ]);
          const cardName = cardNoms.get(cardNomKey(card.category, card.ref_code));

          // Le vendeur apprend la vente, l'acheteur son achat, dans la même
          // transaction : aucune notification ne survit à un achat annulé.
          await emitNotification(trx, {
            userId: seller.id,
            kind: 'MARKET_SOLD',
            ref: listing.id,
            payload: {
              listingId: listing.id,
              price: listing.price,
              buyerPseudo: buyer.pseudo,
              // `cardName` reste absent plutôt que `null` quand le référentiel
              // ne résout pas le nom : la salle teste sa présence, pas sa nullité.
              ...(cardName ? { cardName } : {}),
              rarity: card.rarity,
            },
          });
          await emitNotification(trx, {
            userId: buyer.id,
            kind: 'MARKET_BOUGHT',
            ref: listing.id,
            payload: {
              listingId: listing.id,
              price: listing.price,
              sellerPseudo: seller.pseudo,
              ...(cardName ? { cardName } : {}),
              rarity: card.rarity,
            },
          });

          await trx
            .updateTable('user_cards')
            .set({ user_id: buyer.id, locked: false, source: 'MARKET' })
            .where('id', '=', card.id)
            .execute();
          // La carte cédée quitte les tableaux de l'ancien propriétaire, dont le
          // score figé est recalculé dans la même transaction.
          await detachCardsFromTableaux(trx, [card.id]);
          await recordCardRarityQuest(trx, buyer.id, card.rarity);

          // L'acheteur acquiert une carte : le Cadastre se réévalue dans la
          // même transaction. Le vendeur, lui, n'acquiert rien — mais il peut
          // avoir cédé une légendaire pour un écu, ce qui fait de lui un Mécène.
          // Les secrets débloqués remontent à la réponse : l'achat au Comptoir
          // doit révéler ce qu'il vient d'ouvrir, comme la planche.
          const unlocked = await evaluateCadastre(trx, buyer.id);
          await evaluateMecene(trx, seller.id, {
            rarity: card.rarity,
            price: listing.price,
          });

          await trx
            .updateTable('market_listings')
            .set({ status: 'SOLD', buyer_id: buyer.id, sold_at: new Date() })
            .where('id', '=', listing.id)
            .execute();

          return {
            price: listing.price,
            balanceAfter: balance - listing.price,
            unlocked,
          };
        });

        // La carte vendue appartient désormais à l'acheteur : la page partagée
        // et son image OG en cache ne doivent plus nommer le vendeur.
        invalidatePlayerSeoCache();

        const listing = await fetchListing(db, params.id);
        if (!listing) {
          throw new HttpError(404, 'LISTING_NOT_FOUND', 'Annonce introuvable.');
        }

        return { listing, balance: result.balanceAfter, unlocked: result.unlocked };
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
      response: {
        200: t.Object(
          {
            listing: listingSchema,
            balance: t.Integer(),
            // Un achat peut débloquer un easter egg (le Cadastre) : le tableau
            // est vide quand rien n'a été acquis.
            unlocked: t.Array(unlockedSecretSchema),
          },
          { additionalProperties: false },
        ),
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        409: errorSchema,
      },
    },
  )
  .delete(
    '/listings/:id',
    async ({ user, params, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        await db.transaction().execute(async (trx) => {
          const listing = await trx
            .selectFrom('market_listings')
            .selectAll()
            .where('id', '=', params.id)
            .forUpdate()
            .executeTakeFirst();

          if (!listing) {
            throw new HttpError(404, 'LISTING_NOT_FOUND', 'Annonce introuvable.');
          }

          if (listing.status !== 'OPEN') {
            throw new HttpError(409, 'LISTING_NOT_OPEN', "Cette annonce n'est plus disponible.");
          }

          if (listing.seller_id !== user.id) {
            throw new HttpError(
              403,
              'NOT_LISTING_OWNER',
              "Vous n'êtes pas le vendeur de cette annonce.",
            );
          }

          await trx
            .updateTable('market_listings')
            .set({ status: 'CANCELLED' })
            .where('id', '=', listing.id)
            .execute();

          // Déverrouille la carte seulement si elle appartient toujours au vendeur.
          await trx
            .updateTable('user_cards')
            .set({ locked: false })
            .where('id', '=', listing.user_card_id)
            .where('user_id', '=', user.id)
            .execute();
        });

        const listing = await fetchListing(db, params.id);
        if (!listing) {
          throw new HttpError(404, 'LISTING_NOT_FOUND', 'Annonce introuvable.');
        }

        return { listing };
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
      response: {
        200: t.Object({ listing: listingSchema }, { additionalProperties: false }),
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        409: errorSchema,
      },
    },
  );
