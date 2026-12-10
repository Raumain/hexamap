import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type {
  CheckoutInput,
  CheckoutSession,
  PackKey,
  PaymentEvent,
  PaymentProvider,
} from '@hexamap/shared';
import { packByKey, ShopDisabledError, WebhookSignatureError } from '@hexamap/shared';

const FAKE_WEBHOOK_SECRET = 'whsec_spec_boutique';

/** Session de paiement ouverte par le faux prestataire. */
interface FakeCheckoutSession {
  userId: string;
  packKey: PackKey;
}

/** Charge utile d'un faux webhook, telle que les specs la fabriquent. */
interface FakeWebhookPayload {
  type?: string;
  sessionId?: string;
  amountTotal?: number;
  amountCents?: number;
  amountRefundedCents?: number;
  originalAmountCents?: number;
  paymentIntentId?: string;
  currency?: string;
  paymentStatus?: string;
}

function parseWebhookPayload(rawBody: string): FakeWebhookPayload {
  return JSON.parse(rawBody) as FakeWebhookPayload;
}

/** Session connue pour ce `sessionId`, sans jamais interroger la map avec `undefined`. */
function sessionOf(
  sessions: ReadonlyMap<string, FakeCheckoutSession>,
  sessionId: string | undefined,
): FakeCheckoutSession | undefined {
  return sessionId === undefined ? undefined : sessions.get(sessionId);
}

/**
 * Événement de remboursement ; `null` quand la charge utile n'en décrit pas un.
 * Le montant d'origine se replie sur le prix catalogue du pack quand la session
 * est connue, sur zéro sinon — comportement historique du faux prestataire.
 */
function refundEvent(
  payload: FakeWebhookPayload,
  session: FakeCheckoutSession | undefined,
): PaymentEvent | null {
  if (payload.type !== 'charge.refunded' || !payload.sessionId) return null;

  const amountRefundedCents = payload.amountRefundedCents ?? 0;
  const originalAmountCents =
    payload.originalAmountCents ?? (session ? (packByKey(session.packKey)?.priceCents ?? 0) : 0);

  return {
    kind: 'PURCHASE_REFUNDED',
    sessionId: payload.sessionId,
    paymentIntentId: payload.paymentIntentId ?? `pi_test_${payload.sessionId}`,
    packKey: session?.packKey ?? null,
    amountCents: payload.amountCents ?? amountRefundedCents,
    amountRefundedCents,
    originalAmountCents,
    currency: payload.currency ?? null,
  };
}

/** Événement d'achat abouti ; `null` hors `checkout.session.completed` ou session inconnue. */
function completedEvent(
  payload: FakeWebhookPayload,
  session: FakeCheckoutSession | undefined,
): PaymentEvent | null {
  if (payload.type !== 'checkout.session.completed' || !payload.sessionId) return null;
  if (session === undefined) return null;

  return {
    kind: 'PURCHASE_COMPLETED',
    sessionId: payload.sessionId,
    userId: session.userId,
    packKey: session.packKey,
    amountTotal: payload.amountTotal ?? null,
    currency: payload.currency ?? null,
    // Une charge utile sans statut simule le cas nominal des anciens cas :
    // Stripe renseigne toujours `payment_status`, la valeur par défaut n'existe
    // que pour le faux prestataire.
    paymentStatus: payload.paymentStatus ?? 'paid',
  };
}

export class FakePaymentProvider implements PaymentProvider {
  readonly sessions = new Map<string, FakeCheckoutSession>();
  enabled: boolean;
  /**
   * Panne simulée du prestataire, levée par `createCheckoutSession`. Elle prend
   * la forme d'une erreur Stripe (`code`, `type`) pour que la route la traduise
   * comme une vraie.
   */
  checkoutFailure: Error | null = null;

  constructor(options: { enabled?: boolean } = {}) {
    this.enabled = options.enabled ?? true;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  async createCheckoutSession(input: CheckoutInput): Promise<CheckoutSession> {
    if (!this.enabled) throw new ShopDisabledError();
    if (this.checkoutFailure) throw this.checkoutFailure;
    const id = `cs_test_${randomUUID()}`;
    this.sessions.set(id, { userId: input.userId, packKey: input.packKey });
    return { id, url: `https://checkout.stripe.test/${id}` };
  }

  /** Signature HMAC-SHA256 du corps brut, en hexadécimal. */
  sign(rawBody: string): string {
    return createHmac('sha256', FAKE_WEBHOOK_SECRET).update(rawBody).digest('hex');
  }

  /**
   * Vérifie la signature attendue : une signature absente ou divergente lève
   * `WebhookSignatureError` avant toute lecture de la charge utile.
   */
  private assertSignature(rawBody: string, signature: string | null): void {
    if (!signature) throw new WebhookSignatureError('Signature absente.');
    const given = Buffer.from(signature, 'utf8');
    const wanted = Buffer.from(this.sign(rawBody), 'utf8');
    if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
      throw new WebhookSignatureError();
    }
  }

  async verifyWebhook(rawBody: string, signature: string | null): Promise<PaymentEvent | null> {
    if (!this.enabled) throw new ShopDisabledError();
    this.assertSignature(rawBody, signature);

    const payload = parseWebhookPayload(rawBody);
    const session = sessionOf(this.sessions, payload.sessionId);

    return refundEvent(payload, session) ?? completedEvent(payload, session);
  }
}
