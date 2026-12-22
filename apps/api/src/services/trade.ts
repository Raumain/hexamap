import type { CardCategory, Database, Rarity, TradeStatus } from '@hexamap/db';
import { assertTradeStatus, isOpenTrade, tradeExpiresAt } from '@hexamap/shared';
import type { Transaction } from 'kysely';
import { db } from '../db';
import { requireRarity, requireScore } from '../lib/card-fields';
import { HttpError } from '../lib/http-error';
import { invalidatePlayerSeoCache } from '../lib/seo-body-loader';
import {
  type CardAssets,
  cardNomKey,
  type Executor,
  resolveCardAssets,
  resolveCardNoms,
} from './draw';
import { pairCondition } from './friends';
import { emitNotification, emitNotifications, type NotificationInput } from './notifications';
import { recordCardRarityQuest } from './quests';
import { evaluateCadastre, secretTitle } from './secrets';
import { detachCardsFromTableaux, loadUsedInTableaux } from './tableau-score';

/** Carte telle qu'une offre la rend : assez pour dessiner une planche, rien de plus. */
export interface TradeCardView {
  id: string;
  category: CardCategory;
  refCode: string;
  nom: string;
  blasonUrl: string | null;
  blasonCredit: string | null;
  rarity: Rarity;
  score: number;
  usedInTableaux: boolean;
}

/** Une offre complète : les deux camps, les deux cartes, les deux horodatages. */
export interface TradeOfferView {
  id: string;
  status: TradeStatus;
  createdAt: string;
  respondedAt: string | null;
  expiresAt: string;
  proposer: { id: string; pseudo: string | null; title: string | null };
  receiver: { id: string; pseudo: string | null; title: string | null };
  offeredCard: TradeCardView;
  requestedCard: TradeCardView;
}

interface TradeRow {
  id: string;
  status: string;
  createdAt: Date;
  respondedAt: Date | null;
  expiresAt: Date;
  proposerId: string;
  proposerPseudo: string | null;
  proposerTitle: string | null;
  receiverId: string;
  receiverPseudo: string | null;
  receiverTitle: string | null;
  offeredId: string;
  offeredCategory: CardCategory;
  offeredRefCode: string;
  offeredRarity: Rarity | null;
  offeredScore: number | null;
  requestedId: string;
  requestedCategory: CardCategory;
  requestedRefCode: string;
  requestedRarity: Rarity | null;
  requestedScore: number | null;
}

const OFFER_SELECT = [
  't.id as id',
  't.status as status',
  't.created_at as createdAt',
  't.responded_at as respondedAt',
  't.expires_at as expiresAt',
  't.proposer_id as proposerId',
  'proposer.pseudo as proposerPseudo',
  'proposer_profile.title as proposerTitle',
  't.receiver_id as receiverId',
  'receiver.pseudo as receiverPseudo',
  'receiver_profile.title as receiverTitle',
  'offered.id as offeredId',
  'offered.category as offeredCategory',
  'offered.ref_code as offeredRefCode',
  'offered.rarity as offeredRarity',
  'offered.score as offeredScore',
  'requested.id as requestedId',
  'requested.category as requestedCategory',
  'requested.ref_code as requestedRefCode',
  'requested.rarity as requestedRarity',
  'requested.score as requestedScore',
] as const;

function offersBase(exec: Executor) {
  return exec
    .selectFrom('trade_offers as t')
    .innerJoin('user as proposer', 'proposer.id', 't.proposer_id')
    .leftJoin('user_profiles as proposer_profile', 'proposer_profile.user_id', 'proposer.id')
    .innerJoin('user as receiver', 'receiver.id', 't.receiver_id')
    .leftJoin('user_profiles as receiver_profile', 'receiver_profile.user_id', 'receiver.id')
    .innerJoin('user_cards as offered', 'offered.id', 't.offered_card_id')
    .innerJoin('user_cards as requested', 'requested.id', 't.requested_card_id');
}

function toCard(
  id: string,
  category: CardCategory,
  refCode: string,
  rarity: Rarity,
  score: number,
  usedInTableaux: boolean,
  noms: Map<string, string>,
  assets: Map<string, CardAssets>,
): TradeCardView {
  const key = cardNomKey(category, refCode);
  const asset = assets.get(key);
  return {
    id,
    category,
    refCode,
    nom: noms.get(key) ?? '',
    blasonUrl: asset?.blasonUrl ?? null,
    blasonCredit: asset?.blasonCredit ?? null,
    rarity,
    score,
    usedInTableaux,
  };
}

async function toOffers(exec: Executor, rows: TradeRow[]): Promise<TradeOfferView[]> {
  if (rows.length === 0) return [];

  const entries = rows.flatMap((row) => [
    { category: row.offeredCategory, ref_code: row.offeredRefCode },
    { category: row.requestedCategory, ref_code: row.requestedRefCode },
  ]);
  const [noms, assets, usedInTableaux] = await Promise.all([
    resolveCardNoms(exec, entries),
    resolveCardAssets(exec, entries),
    loadUsedInTableaux(
      exec,
      rows.flatMap((row) => [row.offeredId, row.requestedId]),
    ),
  ]);

  return rows.map((row) => {
    assertTradeStatus(row.status);
    return {
      id: row.id,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      respondedAt: row.respondedAt?.toISOString() ?? null,
      expiresAt: row.expiresAt.toISOString(),
      proposer: {
        id: row.proposerId,
        pseudo: row.proposerPseudo,
        title: secretTitle(row.proposerTitle ?? null),
      },
      receiver: {
        id: row.receiverId,
        pseudo: row.receiverPseudo,
        title: secretTitle(row.receiverTitle ?? null),
      },
      offeredCard: toCard(
        row.offeredId,
        row.offeredCategory,
        row.offeredRefCode,
        requireRarity(row.offeredRarity),
        requireScore(row.offeredScore),
        usedInTableaux.has(row.offeredId),
        noms,
        assets,
      ),
      requestedCard: toCard(
        row.requestedId,
        row.requestedCategory,
        row.requestedRefCode,
        requireRarity(row.requestedRarity),
        requireScore(row.requestedScore),
        usedInTableaux.has(row.requestedId),
        noms,
        assets,
      ),
    };
  });
}

export type TradeBox = 'received' | 'sent';

/** Offres d'une boîte, ouvertes d'abord, puis les plus récentes. */
export async function loadOffers(
  exec: Executor,
  userId: string,
  box: TradeBox,
  limit = 50,
): Promise<TradeOfferView[]> {
  const column = box === 'received' ? 't.receiver_id' : 't.proposer_id';
  const rows = await offersBase(exec)
    .select([...OFFER_SELECT])
    .where(column, '=', userId)
    .orderBy('t.created_at', 'desc')
    .limit(limit)
    .execute();
  return toOffers(exec, rows);
}

export async function loadOffer(exec: Executor, offerId: string): Promise<TradeOfferView | null> {
  const row = await offersBase(exec)
    .select([...OFFER_SELECT])
    .where('t.id', '=', offerId)
    .executeTakeFirst();
  if (!row) return null;
  const [offer] = await toOffers(exec, [row]);
  return offer ?? null;
}

/** Forme d'une carte d'ami : la même planche qu'une carte engagée dans une offre. */
export type FriendTradeCard = TradeCardView;

/**
 * Plafond de sécurité propre à la collection exposée d'un ami dans le troc,
 * indépendant de celui de `GET /cards` (1 000). La route rend toujours le
 * **vrai** total de cartes libres, donc l'interface peut dire honnêtement
 * qu'elle n'affiche que les 5 000 premières.
 */
export const FRIEND_TRADE_CARD_CAP = 5000;

export interface FriendTradeCardsPage {
  cards: FriendTradeCard[];
  total: number;
}

/**
 * La collection **troquable** d'un ami : déverrouillée, et libre de toute offre
 * `PENDING`, dans les deux sens. Seule une amitié `ACCEPTED` l'ouvre — c'est la
 * surface de découverte du troc, la vitrine publique ne la rend jamais.
 *
 * Les monuments sont exclus : ils ne sont pas échangeables et leurs colonnes
 * `rarity`/`score` sont nulles, comme le filtre client `tradeableCards` de la
 * proposition de troc. Le total les exclut donc aussi.
 *
 * **Aucun plafond de cinquante cartes.** La sélection propose toute la
 * collection libre, et l'exclusion `PENDING` est un anti-join SQL : elle
 * s'applique à l'ensemble des candidates, jamais à une page déjà tronquée. Le
 * seul plafond de cette route reste `FRIEND_TRADE_CARD_CAP` (5 000, propre au
 * troc), appliqué après le filtre, et `total` porte le compte vrai d'avant ce
 * plafond.
 *
 * L'expiration paresseuse n'est pas rejouée ici : la liste lit `PENDING` comme
 * les index partiels qui portent l'exclusivité, et le balayage appartient aux
 * surfaces de troc des deux joueurs (aucun ordonnanceur n'existe).
 */
export async function loadFriendTradeCards(
  exec: Executor,
  viewerId: string,
  friendId: string,
): Promise<FriendTradeCardsPage> {
  if (viewerId === friendId) {
    throw new HttpError(400, 'FRIEND_SELF', 'Votre propre collection se lit au Cadastre, pas ici.');
  }

  const friend = await exec
    .selectFrom('user')
    .select('id')
    .where('id', '=', friendId)
    .executeTakeFirst();
  if (!friend) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Ce joueur est introuvable.');
  }

  const relation = await exec
    .selectFrom('friendships')
    .select('status')
    .where((eb) => pairCondition(eb, viewerId, friendId))
    .executeTakeFirst();
  if (relation?.status !== 'ACCEPTED') {
    throw new HttpError(
      403,
      'FRIEND_REQUIRED',
      "Seule une amitié acceptée ouvre la collection d'un joueur.",
    );
  }

  // L'anti-join exclut les cartes engagées dans une offre `PENDING`, dans les
  // deux sens, **avant** toute troncature : une carte au score bas reste donc
  // cachée même si elle sort du premier page. C'est la régression du LIMIT de
  // cinquante que la phase corrige.
  const freeCandidates = exec
    .selectFrom('user_cards')
    .where('user_cards.user_id', '=', friendId)
    .where('user_cards.category', '<>', 'MONUMENT')
    .where('user_cards.locked', '=', false)
    .where((eb) =>
      eb.not(
        eb.exists(
          eb
            .selectFrom('trade_offers')
            .select('trade_offers.id')
            .where('trade_offers.status', '=', 'PENDING')
            .where((inner) =>
              inner.or([
                inner('trade_offers.offered_card_id', '=', eb.ref('user_cards.id')),
                inner('trade_offers.requested_card_id', '=', eb.ref('user_cards.id')),
              ]),
            ),
        ),
      ),
    );

  const countRow = await freeCandidates
    .select((eb) => eb.fn.countAll<string>().as('count'))
    .executeTakeFirst();
  const total = Number(countRow?.count ?? 0);

  const rows = await freeCandidates
    .select(['id', 'category', 'ref_code', 'rarity', 'score'])
    .orderBy('score', 'desc')
    .orderBy('acquired_at', 'desc')
    .orderBy('id', 'asc')
    .limit(FRIEND_TRADE_CARD_CAP)
    .execute();

  if (rows.length === 0) return { cards: [], total };

  const entries = rows.map((row) => ({ category: row.category, ref_code: row.ref_code }));
  const [noms, assets, usedInTableaux] = await Promise.all([
    resolveCardNoms(exec, entries),
    resolveCardAssets(exec, entries),
    loadUsedInTableaux(
      exec,
      rows.map((row) => row.id),
    ),
  ]);

  const cards = rows.map((row) =>
    toCard(
      row.id,
      row.category,
      row.ref_code,
      requireRarity(row.rarity),
      requireScore(row.score),
      usedInTableaux.has(row.id),
      noms,
      assets,
    ),
  );
  return { cards, total };
}

/**
 * Une offre dont l'une des cartes est engagée, dans n'importe quel sens.
 * Sert à la proposition (refus) et à la garde du marché.
 */
export async function findOpenOfferForCard(
  exec: Executor,
  cardId: string,
): Promise<{ id: string } | null> {
  const row = await exec
    .selectFrom('trade_offers')
    .select('id')
    .where('status', '=', 'PENDING')
    .where((eb) =>
      eb.or([eb('offered_card_id', '=', cardId), eb('requested_card_id', '=', cardId)]),
    )
    .executeTakeFirst();
  return row ?? null;
}

/**
 * Expiration paresseuse, bornée à l'utilisateur. Aucun ordonnanceur n'existe :
 * la lecture des offres, la proposition, l'acceptation et la mise en vente d'une
 * carte la font tourner. `responded_at` date le constat, comme il date un refus.
 */
export async function expireOffersForUser(
  exec: Executor,
  userId: string,
  now: Date = new Date(),
): Promise<number> {
  const expired = await exec
    .updateTable('trade_offers')
    .set({ status: 'EXPIRED', responded_at: now })
    .where('status', '=', 'PENDING')
    .where('expires_at', '<=', now)
    .where((eb) => eb.or([eb('proposer_id', '=', userId), eb('receiver_id', '=', userId)]))
    .returning(['id', 'proposer_id', 'receiver_id'])
    .execute();

  const inputs: NotificationInput[] = [];
  for (const offer of expired) {
    for (const target of [offer.proposer_id, offer.receiver_id]) {
      inputs.push({
        userId: target,
        kind: 'TRADE_EXPIRED',
        ref: offer.id,
        payload: { offerId: offer.id },
      });
    }
  }
  await emitNotifications(exec, inputs);

  return expired.length;
}

/** `23505` est le code PostgreSQL d'une violation d'unicité. */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === '23505'
  );
}

async function readIdentity(
  exec: Executor,
  userId: string,
): Promise<{ pseudo: string | null; title: string | null }> {
  const row = await exec
    .selectFrom('user')
    .leftJoin('user_profiles', 'user_profiles.user_id', 'user.id')
    .select(['user.pseudo as pseudo', 'user_profiles.title as title'])
    .where('user.id', '=', userId)
    .executeTakeFirst();
  return { pseudo: row?.pseudo ?? null, title: secretTitle(row?.title ?? null) };
}

export interface ProposeTradeInput {
  offeredCardId: string;
  requestedCardId: string;
}

/** Un monument n'entre jamais dans un troc (§4.27). */
function assertTradeableNotMonument(cards: ReadonlyArray<{ category: string }>): void {
  if (cards.some((card) => card.category === 'MONUMENT')) {
    throw new HttpError(409, 'MONUMENT_NOT_TRADEABLE', 'Un monument ne peut pas être échangé.');
  }
}

/** Propose une carte contre une autre, sous verrou des deux cartes. */
export async function proposeTrade(
  userId: string,
  input: ProposeTradeInput,
): Promise<TradeOfferView> {
  if (input.offeredCardId === input.requestedCardId) {
    throw new HttpError(
      400,
      'TRADE_SELF_OFFER',
      'Une carte ne peut pas être échangée contre elle-même.',
    );
  }

  let offerId: string;
  try {
    offerId = await db.transaction().execute(async (trx) => {
      const cards = await trx
        .selectFrom('user_cards')
        .selectAll()
        .where('id', 'in', [input.offeredCardId, input.requestedCardId])
        .orderBy('id')
        .forUpdate()
        .execute();

      const offered = cards.find((card) => card.id === input.offeredCardId);
      const requested = cards.find((card) => card.id === input.requestedCardId);

      if (!offered || !requested) {
        throw new HttpError(404, 'CARD_NOT_FOUND', 'Carte introuvable.');
      }
      assertTradeableNotMonument([offered, requested]);
      if (offered.user_id !== userId) {
        throw new HttpError(403, 'CARD_NOT_OWNED', 'Cette carte ne vous appartient pas.');
      }
      if (requested.user_id === userId) {
        throw new HttpError(
          400,
          'TRADE_SELF_OFFER',
          'Vous ne pouvez pas vous échanger une carte à vous-même.',
        );
      }
      if (offered.locked || requested.locked) {
        throw new HttpError(
          409,
          'CARD_LOCKED',
          "L'une des cartes est verrouillée par une vente en cours.",
        );
      }

      const busy = await findOpenOfferForCard(trx, offered.id);
      if (busy) {
        throw new HttpError(
          409,
          'CARD_ALREADY_IN_TRADE',
          "Cette carte est déjà engagée dans une offre d'échange.",
        );
      }
      const busyRequested = await findOpenOfferForCard(trx, requested.id);
      if (busyRequested) {
        throw new HttpError(
          409,
          'CARD_ALREADY_IN_TRADE',
          'Cette carte est déjà demandée par une autre offre.',
        );
      }

      const inserted = await trx
        .insertInto('trade_offers')
        .values({
          proposer_id: userId,
          receiver_id: requested.user_id,
          offered_card_id: offered.id,
          requested_card_id: requested.id,
          expires_at: tradeExpiresAt(new Date()),
        })
        .returning('id')
        .executeTakeFirstOrThrow();

      await emitNotification(trx, {
        userId: requested.user_id,
        kind: 'TRADE_OFFER',
        ref: inserted.id,
        payload: {
          offerId: inserted.id,
          playerId: userId,
          ...(await readIdentity(trx, userId)),
        },
      });

      return inserted.id;
    });
  } catch (error) {
    // Les index partiels portent l'exclusivité ; deux propositions simultanées
    // sur la même carte sont arbitrées par la base, pas par la lecture ci-dessus.
    if (isUniqueViolation(error)) {
      throw new HttpError(
        409,
        'CARD_ALREADY_IN_TRADE',
        "Cette carte est déjà engagée dans une offre d'échange.",
      );
    }
    throw error;
  }

  const offer = await loadOffer(db, offerId);
  if (!offer) throw new HttpError(404, 'TRADE_OFFER_NOT_FOUND', "Offre d'échange introuvable.");
  return offer;
}

interface LockedOffer {
  id: string;
  proposer_id: string;
  receiver_id: string;
  offered_card_id: string;
  requested_card_id: string;
  status: TradeStatus;
  expires_at: Date;
}

async function lockPendingOffer(
  trx: Transaction<Database>,
  offerId: string,
  userId: string,
  role: 'receiver' | 'proposer',
): Promise<LockedOffer> {
  const offer = await trx
    .selectFrom('trade_offers')
    .selectAll()
    .where('id', '=', offerId)
    .forUpdate()
    .executeTakeFirst();

  if (!offer) {
    throw new HttpError(404, 'TRADE_OFFER_NOT_FOUND', "Offre d'échange introuvable.");
  }

  assertTradeStatus(offer.status);

  const expected = role === 'receiver' ? offer.receiver_id : offer.proposer_id;
  if (expected !== userId) {
    throw new HttpError(
      403,
      role === 'receiver' ? 'NOT_TRADE_RECEIVER' : 'NOT_TRADE_PROPOSER',
      role === 'receiver'
        ? "Vous n'êtes pas le destinataire de cette offre."
        : "Vous n'êtes pas l'auteur de cette offre.",
    );
  }

  if (!isOpenTrade(offer.status)) {
    throw new HttpError(409, 'TRADE_OFFER_NOT_PENDING', "Cette offre n'est plus en attente.");
  }

  return { ...offer, status: offer.status };
}

/** Verrouille les deux cartes dans l'ordre de leur identifiant, puis les relit. */
async function lockOfferCards(trx: Transaction<Database>, offer: LockedOffer) {
  const cards = await trx
    .selectFrom('user_cards')
    .selectAll()
    .where('id', 'in', [offer.offered_card_id, offer.requested_card_id])
    .orderBy('id')
    .forUpdate()
    .execute();

  const offered = cards.find((card) => card.id === offer.offered_card_id);
  const requested = cards.find((card) => card.id === offer.requested_card_id);

  if (!offered || !requested) {
    throw new HttpError(409, 'TRADE_CARD_MOVED', "L'une des cartes n'existe plus.");
  }
  return { offered, requested };
}

/**
 * Accepte une offre : transfert des deux cartes, statut, notifications, dans une
 * seule transaction. Une seconde acceptation trouve `ACCEPTED` et répond 409.
 */
export async function acceptTrade(userId: string, offerId: string): Promise<TradeOfferView> {
  await db.transaction().execute(async (trx) => {
    const offer = await lockPendingOffer(trx, offerId, userId, 'receiver');

    if (offer.expires_at.getTime() <= Date.now()) {
      throw new HttpError(409, 'TRADE_OFFER_EXPIRED', 'Cette offre a expiré.');
    }

    const { offered, requested } = await lockOfferCards(trx, offer);

    if (offered.user_id !== offer.proposer_id || requested.user_id !== offer.receiver_id) {
      throw new HttpError(
        409,
        'TRADE_CARD_MOVED',
        "L'une des cartes a changé de main depuis la proposition.",
      );
    }
    if (offered.locked || requested.locked) {
      throw new HttpError(
        409,
        'CARD_LOCKED',
        "L'une des cartes est verrouillée par une vente en cours.",
      );
    }

    await trx
      .updateTable('user_cards')
      .set({ user_id: offer.receiver_id })
      .where('id', '=', offered.id)
      .execute();

    await trx
      .updateTable('user_cards')
      .set({ user_id: offer.proposer_id })
      .where('id', '=', requested.id)
      .execute();

    // Les deux cartes cédées quittent les tableaux de leurs anciens
    // propriétaires (dans les deux sens), scores recalculés dans la transaction.
    await detachCardsFromTableaux(trx, [offered.id, requested.id]);

    await recordCardRarityQuest(trx, offer.receiver_id, requireRarity(offered.rarity));
    await recordCardRarityQuest(trx, offer.proposer_id, requireRarity(requested.rarity));

    // Chaque partie acquiert une carte : les deux Cadastres se réévaluent.
    await evaluateCadastre(trx, offer.receiver_id);
    await evaluateCadastre(trx, offer.proposer_id);

    await trx
      .updateTable('trade_offers')
      .set({ status: 'ACCEPTED', responded_at: new Date() })
      .where('id', '=', offer.id)
      .execute();

    for (const target of [offer.proposer_id, offer.receiver_id]) {
      await emitNotification(trx, {
        userId: target,
        kind: 'TRADE_ACCEPTED',
        ref: offer.id,
        payload: { offerId: offer.id },
      });
    }
  });

  // Les deux cartes viennent de changer de propriétaire : les pages partagées
  // et les visuels OG mis en cache ne doivent plus nommer les anciens joueurs.
  invalidatePlayerSeoCache();

  const offer = await loadOffer(db, offerId);
  if (!offer) throw new HttpError(404, 'TRADE_OFFER_NOT_FOUND', "Offre d'échange introuvable.");
  return offer;
}

/** Refuse une offre : le proposant l'apprend, les cartes ne bougent pas. */
export async function declineTrade(userId: string, offerId: string): Promise<TradeOfferView> {
  await db.transaction().execute(async (trx) => {
    const offer = await lockPendingOffer(trx, offerId, userId, 'receiver');

    await trx
      .updateTable('trade_offers')
      .set({ status: 'DECLINED', responded_at: new Date() })
      .where('id', '=', offer.id)
      .execute();

    await emitNotification(trx, {
      userId: offer.proposer_id,
      kind: 'TRADE_DECLINED',
      ref: offer.id,
      payload: { offerId: offer.id },
    });
  });

  const offer = await loadOffer(db, offerId);
  if (!offer) throw new HttpError(404, 'TRADE_OFFER_NOT_FOUND', "Offre d'échange introuvable.");
  return offer;
}

/**
 * Annule une offre : seul l'auteur le peut. Le destinataire est prévenu par
 * `TRADE_DECLINED` avec `withdrawn`, faute d'un cinquième `kind` au contrat.
 */
export async function cancelTrade(userId: string, offerId: string): Promise<TradeOfferView> {
  await db.transaction().execute(async (trx) => {
    const offer = await lockPendingOffer(trx, offerId, userId, 'proposer');

    await trx
      .updateTable('trade_offers')
      .set({ status: 'CANCELLED', responded_at: new Date() })
      .where('id', '=', offer.id)
      .execute();

    await emitNotification(trx, {
      userId: offer.receiver_id,
      kind: 'TRADE_DECLINED',
      ref: offer.id,
      payload: { offerId: offer.id, withdrawn: true },
    });
  });

  const offer = await loadOffer(db, offerId);
  if (!offer) throw new HttpError(404, 'TRADE_OFFER_NOT_FOUND', "Offre d'échange introuvable.");
  return offer;
}

/** Expiration paresseuse des offres d'un joueur, sur l'instance de base racine. */
export async function expireTradeOffersForUser(
  userId: string,
  now: Date = new Date(),
): Promise<number> {
  return expireOffersForUser(db, userId, now);
}

/** Boîte d'offres du joueur courant, lue sur l'instance de base racine. */
export async function loadUserTradeOffers(
  userId: string,
  box: TradeBox,
  limit = 50,
): Promise<TradeOfferView[]> {
  return loadOffers(db, userId, box, limit);
}

/** Collection troquable d'un ami, lue par le joueur courant sur la base racine. */
export async function loadFriendTradeCardsForViewer(
  viewerId: string,
  friendId: string,
): Promise<FriendTradeCardsPage> {
  return loadFriendTradeCards(db, viewerId, friendId);
}
