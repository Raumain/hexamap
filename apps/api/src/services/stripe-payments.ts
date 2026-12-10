import {
  type CheckoutInput,
  type CheckoutSession,
  PACK_KEYS,
  type PaymentEvent,
  type PaymentProvider,
  packByKey,
  ShopDisabledError,
  WebhookSignatureError,
} from '@hexamap/shared';
import Stripe from 'stripe';
import { env } from '../env';

export { ShopDisabledError, WebhookSignatureError };

let client: Stripe | null = null;

function stripeClient(): Stripe {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) throw new ShopDisabledError();
  client ??= new Stripe(secretKey);
  return client;
}

/** Une variable absente et une variable vide sont la même chose : la boutique est fermée. */
function configured(name: string): string | null {
  const value = process.env[name]?.trim();
  if (!value) return null;
  return value;
}

function isEnabled(): boolean {
  if (!configured('STRIPE_SECRET_KEY')) return false;
  if (!configured('STRIPE_WEBHOOK_SECRET')) return false;
  for (const key of PACK_KEYS) {
    const pack = packByKey(key);
    if (!pack || !configured(pack.stripePriceEnv)) return false;
  }
  return true;
}

async function createCheckoutSession(input: CheckoutInput): Promise<CheckoutSession> {
  const pack = packByKey(input.packKey);
  const priceId = pack ? configured(pack.stripePriceEnv) : null;
  if (!pack || !priceId) throw new ShopDisabledError();

  const stripe = stripeClient();

  // La facture est demandée sans condition : elle ne casse aucun paiement et
  // Stripe la génère à partir du prix configuré.
  const params: Stripe.Checkout.SessionCreateParams = {
    mode: 'payment',
    line_items: [{ price: priceId, quantity: 1 }],
    client_reference_id: input.userId,
    metadata: { userId: input.userId, packKey: pack.key },
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    invoice_creation: { enabled: true },
    custom_text: {
      submit: {
        message:
          'Achat de contenu numérique fourni immédiatement : vous renoncez au droit de rétractation, conformément aux CGV.',
      },
    },
  };

  // Stripe refuse `terms_of_service: 'required'` tant qu'aucune URL de CGV n'est
  // déclarée dans le Dashboard : l'interrupteur existe pour cette raison et
  // reste éteint par défaut (`.docs/05-deploiement.md` §7).
  if (env.SHOP_REQUIRE_TOS_CONSENT === true) {
    params.consent_collection = { terms_of_service: 'required' };
  }

  // Une erreur Stripe (prix inconnu, clé révoquée, devise refusée) remonte
  // telle quelle : la route la traduit en `ShopProviderError` (502).
  const session = await stripe.checkout.sessions.create(params);

  if (!session.url) throw new Error('Session de paiement sans URL.');
  return { id: session.id, url: session.url };
}

/** Vérifie la signature Stripe, en asynchrone (Bun n'a pas de crypto synchrone compatible). */
async function constructWebhookEvent(
  stripe: Stripe,
  rawBody: string,
  signature: string,
  webhookSecret: string,
): Promise<Stripe.Event> {
  try {
    // `constructEvent` lève « SubtleCryptoProvider cannot be used in a synchronous
    // context » dans Bun et transforme tout webhook en 400 ; `constructEventAsync`
    // utilise SubtleCrypto et fonctionne.
    return await stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret);
  } catch {
    throw new WebhookSignatureError();
  }
}

/** L'événement d'un achat encaissé ; `null` quand rien ne peut être crédité. */
function purchaseEventOf(session: Stripe.Checkout.Session): PaymentEvent | null {
  const packKey = PACK_KEYS.find((key) => key === session.metadata?.packKey);
  // Un pack inconnu ne peut rien créditer : l'appelant répond 200 sans écrire.
  if (!packKey) return null;
  const userId = session.metadata?.userId ?? session.client_reference_id;
  if (!userId) return null;
  return {
    kind: 'PURCHASE_COMPLETED',
    sessionId: session.id,
    userId,
    packKey,
    amountTotal: session.amount_total ?? null,
    currency: session.currency ?? null,
    paymentStatus: session.payment_status ?? null,
  };
}

/** L'événement d'un remboursement, retrouvé depuis la session de paiement d'origine. */
async function refundEventOf(stripe: Stripe, charge: Stripe.Charge): Promise<PaymentEvent | null> {
  const intent = charge.payment_intent;
  const paymentIntentId = typeof intent === 'string' ? intent : intent?.id;
  if (!paymentIntentId) return null;

  const sessions = await stripe.checkout.sessions.list({
    payment_intent: paymentIntentId,
    limit: 1,
  });
  const session = sessions.data[0];
  if (!session) return null;

  const packKey = PACK_KEYS.find((key) => key === session.metadata?.packKey) ?? null;
  const amountRefundedCents = charge.amount_refunded ?? 0;
  return {
    kind: 'PURCHASE_REFUNDED',
    sessionId: session.id,
    paymentIntentId,
    packKey,
    // Le détail des remboursements n'est pas développé dans l'événement :
    // `amount_refunded` est le cumul, jamais un appel réseau supplémentaire.
    amountCents: amountRefundedCents,
    amountRefundedCents,
    originalAmountCents:
      session.amount_total ?? (packKey ? packByKey(packKey)?.priceCents : undefined) ?? 0,
    currency: charge.currency ?? session.currency ?? null,
  };
}

async function verifyWebhook(
  rawBody: string,
  signature: string | null,
): Promise<PaymentEvent | null> {
  const webhookSecret = configured('STRIPE_WEBHOOK_SECRET');
  if (!webhookSecret) throw new ShopDisabledError();
  if (!signature) throw new WebhookSignatureError('Signature absente.');

  const stripe = stripeClient();
  const event = await constructWebhookEvent(stripe, rawBody, signature, webhookSecret);

  if (event.type === 'checkout.session.completed') {
    return purchaseEventOf(event.data.object);
  }
  if (event.type === 'charge.refunded') {
    return refundEventOf(stripe, event.data.object);
  }

  return null;
}

export const stripePaymentProvider: PaymentProvider = {
  isEnabled,
  createCheckoutSession,
  verifyWebhook,
};
