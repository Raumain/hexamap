import {
  type PackKey,
  type PaymentEvent,
  type PurchaseCompletedEvent,
  type PurchaseRefundedEvent,
  packByKey,
} from '@hexamap/shared';
import { sql } from 'kysely';
import { db } from '../db';
import { readShopConfig } from './config';

export interface ShopErrorBody {
  code: string;
  message: string;
}

export interface ShopOrderView {
  id: string;
  status: 'PENDING' | 'CREDITED';
  ecus: number | null;
}

/**
 * Écus à reprendre pour un remboursement Stripe.
 *
 * `amountRefundedCents` est le cumul rémunéré par Stripe, jamais le delta du
 * dernier événement : deux remboursements partiels successifs doivent produire
 * la même cible que le remboursement total qui les suit.
 */
export function refundEcus(input: {
  originalEcus: number;
  alreadyRefunded: number;
  amountRefundedCents: number;
  originalAmountCents: number;
}): number {
  const { originalEcus, alreadyRefunded, originalAmountCents } = input;
  if (originalAmountCents <= 0 || originalEcus <= 0) return 0;

  // Stripe peut annoncer un cumul supérieur au montant initial (partiel puis total).
  const refundedCents = Math.min(input.amountRefundedCents, originalAmountCents);
  if (refundedCents <= 0) return 0;

  const target = Math.floor((originalEcus * refundedCents) / originalAmountCents);
  return Math.max(0, Math.min(target - alreadyRefunded, originalEcus - alreadyRefunded));
}

/** Un achat qui ferait dépasser le plafond quotidien est refusé avant Stripe. */
export function dailyCapReached(input: {
  purchasedToday: number;
  packEcus: number;
  cap: number;
}): boolean {
  if (input.packEcus <= 0) return false;
  return input.purchasedToday + input.packEcus > input.cap;
}

/**
 * Crédite l'achat d'un pack, une seule fois par session.
 * L'index partiel `currency_ledger_purchase_uniq` porte l'idempotence : un rejeu
 * n'insère aucune ligne et n'incrémente donc pas le solde.
 */
async function creditPurchase(event: PurchaseCompletedEvent): Promise<void> {
  // Seul un paiement encaissé crédite. `checkout.session.completed` peut arriver
  // avec `payment_status: 'unpaid'` sur un moyen de paiement différé : la
  // session est terminée, l'argent n'est pas là. La garde vaut pour tout
  // prestataire, donc elle vit ici et non dans l'adaptateur Stripe.
  if (event.paymentStatus !== 'paid') {
    console.warn(
      `[shop] session non payée ignorée : ${event.sessionId} (statut ${event.paymentStatus ?? 'inconnu'})`,
    );
    return;
  }

  await db.transaction().execute(async (trx) => {
    const user = await trx
      .selectFrom('user')
      .select(['id'])
      .where('id', '=', event.userId)
      .forUpdate()
      .executeTakeFirst();

    if (!user) {
      console.warn(`[shop] utilisateur inconnu pour la session ${event.sessionId}`);
      return;
    }

    const pack = packByKey(event.packKey);
    if (!pack) return;

    const inserted = await trx
      .insertInto('currency_ledger')
      .values({
        user_id: user.id,
        delta: pack.ecus,
        reason: `PURCHASE:${event.sessionId}`,
      })
      .onConflict((oc) => oc.doNothing())
      .returning('id')
      .executeTakeFirst();

    if (!inserted) return;

    await trx
      .updateTable('user')
      .set({ currency: sql<number>`coalesce(currency, 0) + ${pack.ecus}` })
      .where('id', '=', user.id)
      .execute();
  });
}

/**
 * Écrit la contrepartie négative d'un remboursement Stripe.
 *
 * Le propriétaire vient de la ligne `PURCHASE:<session>` du grand-livre, jamais
 * d'un identifiant fourni par le prestataire : c'est la seule source qui prouve
 * que l'achat a réellement été crédité. Le rejeu est absorbé par
 * `alreadyRefunded` (somme des lignes `PURCHASE_REFUND:<session>` déjà écrites),
 * puisque l'index partiel ne couvre pas ce motif.
 */
async function refundPurchase(event: PurchaseRefundedEvent): Promise<void> {
  await db.transaction().execute(async (trx) => {
    const purchase = await trx
      .selectFrom('currency_ledger')
      .select(['user_id', 'delta'])
      .where('reason', '=', `PURCHASE:${event.sessionId}`)
      .executeTakeFirst();

    if (!purchase) {
      console.warn(`[shop] remboursement d’une session inconnue: ${event.sessionId}`);
      return;
    }

    const user = await trx
      .selectFrom('user')
      .select(['id', 'currency'])
      .where('id', '=', purchase.user_id)
      .forUpdate()
      .executeTakeFirst();

    if (!user) {
      console.warn(`[shop] utilisateur inconnu pour la session ${event.sessionId}`);
      return;
    }

    const refunded = await trx
      .selectFrom('currency_ledger')
      .select(sql<string>`coalesce(sum(delta), 0)::text`.as('total'))
      .where('user_id', '=', user.id)
      .where('reason', '=', `PURCHASE_REFUND:${event.sessionId}`)
      .executeTakeFirst();

    const alreadyRefunded = -Number(refunded?.total ?? '0');

    const toReverse = refundEcus({
      originalEcus: purchase.delta,
      alreadyRefunded,
      amountRefundedCents: event.amountRefundedCents,
      originalAmountCents: event.originalAmountCents,
    });

    if (toReverse === 0) return;

    await trx
      .insertInto('currency_ledger')
      .values({
        user_id: user.id,
        delta: -toReverse,
        reason: `PURCHASE_REFUND:${event.sessionId}`,
      })
      .execute();

    const balance = user.currency ?? 0;
    let currency = balance - toReverse;
    if (currency < 0) {
      console.warn(
        `[shop] SHOP_REFUND_NEGATIVE — solde insuffisant pour ${event.sessionId} : solde ${balance}, remboursement ${toReverse}`,
      );
      currency = 0;
    }

    await trx.updateTable('user').set({ currency }).where('id', '=', user.id).execute();
  });
}

/** Applique un événement de paiement vérifié (achat crédité ou remboursement). */
export async function applyPaymentEvent(event: PaymentEvent): Promise<void> {
  if (event.kind === 'PURCHASE_COMPLETED') {
    await creditPurchase(event);
    return;
  }
  await refundPurchase(event);
}

/**
 * Refuse un pack qui ferait dépasser le plafond quotidien d'écus. Rend `null`
 * quand l'achat passe : la garde se joue avant l'aller-retour Stripe.
 */
async function enforceDailyPurchaseCap(
  userId: string,
  packEcus: number,
): Promise<ShopErrorBody | null> {
  const purchased = await db
    .selectFrom('currency_ledger')
    .select(sql<string>`coalesce(sum(delta), 0)::text`.as('total'))
    .where('user_id', '=', userId)
    .where('reason', 'like', 'PURCHASE:%')
    .where(
      sql<boolean>`created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'`,
    )
    .executeTakeFirst();

  const { dailyPurchaseCap } = await readShopConfig(db);

  if (
    dailyCapReached({
      purchasedToday: Number(purchased?.total ?? '0'),
      packEcus,
      cap: dailyPurchaseCap,
    })
  ) {
    return {
      code: 'SHOP_DAILY_CAP_REACHED',
      message: 'Plafond quotidien d’écus atteint : réessayez demain.',
    };
  }

  return null;
}

/** Refus opposé au pack demandé, ou `null` quand la commande peut partir. */
export async function dailyCapRefusal(
  userId: string,
  packKey: PackKey,
): Promise<ShopErrorBody | null> {
  const pack = packByKey(packKey);
  if (!pack) return null;
  return enforceDailyPurchaseCap(userId, pack.ecus);
}

/** Commande Stripe d'un joueur : `null` quand elle appartient à un autre joueur. */
export async function getShopOrderForUser(
  userId: string,
  orderId: string,
): Promise<ShopOrderView | null> {
  const row = await db
    .selectFrom('currency_ledger')
    .select(['user_id', 'delta'])
    .where('reason', '=', `PURCHASE:${orderId}`)
    .executeTakeFirst();

  if (row && row.user_id !== userId) return null;

  if (!row) {
    return { id: orderId, status: 'PENDING', ecus: null };
  }

  return { id: orderId, status: 'CREDITED', ecus: row.delta };
}
