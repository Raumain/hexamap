import {
  type CheckoutSession,
  type PackKey,
  type PaymentProvider,
  ShopDisabledError,
  ShopProviderError,
  WebhookSignatureError,
} from '@hexamap/shared';
import { Elysia, t } from 'elysia';
import { env } from '../env';
import { errorSchema } from '../lib/error-schema';
import { HttpError, httpErrorBody } from '../lib/http-error';
import { unauthorized } from '../lib/unauthorized';
import { authPlugin } from '../middleware/auth';
import {
  applyPaymentEvent,
  dailyCapRefusal,
  getShopOrderForUser,
  type ShopErrorBody,
} from '../services/shop';

const shopClosedMessage = 'La boutique est fermée : aucune clé de paiement configurée.';

const packKeySchema = t.Union([
  t.Literal('PACK_500'),
  t.Literal('PACK_1200'),
  t.Literal('PACK_2500'),
  t.Literal('PACK_6000'),
]);

const checkoutSchema = t.Object({ url: t.String() }, { additionalProperties: false });

const orderSchema = t.Object(
  {
    id: t.String(),
    status: t.Union([t.Literal('PENDING'), t.Literal('CREDITED')]),
    ecus: t.Union([t.Integer(), t.Null()]),
  },
  { additionalProperties: false },
);

const webhookAck = t.Object({ received: t.Boolean() }, { additionalProperties: false });

/**
 * Traduit une erreur du prestataire de paiement en `ShopProviderError`.
 * Seuls `code` et `type` sont journalisés : la clé secrète ne sort jamais d'ici,
 * et l'erreur d'origine n'est pas recopiée dans la réponse.
 */
function toProviderError(error: unknown): ShopProviderError {
  if (error instanceof ShopProviderError) return error;
  if (error && typeof error === 'object') {
    const code = 'code' in error && typeof error.code === 'string' ? error.code : null;
    const type = 'type' in error && typeof error.type === 'string' ? error.type : null;
    console.error(`[shop] erreur du prestataire — type=${type ?? '?'} code=${code ?? '?'}`);
    return new ShopProviderError(code, type);
  }
  console.error('[shop] erreur du prestataire sans détail exploitable');
  return new ShopProviderError();
}

/** Ouvre la session du prestataire ; une clé absente reste une boutique fermée. */
async function openCheckoutSession(
  provider: PaymentProvider,
  input: {
    userId: string;
    packKey: PackKey;
    successUrl: string;
    cancelUrl: string;
  },
): Promise<CheckoutSession> {
  try {
    return await provider.createCheckoutSession(input);
  } catch (error) {
    // Une clé absente reste une boutique fermée (503), pas une panne.
    if (error instanceof ShopDisabledError) throw error;
    throw toProviderError(error);
  }
}

/**
 * Traduit une erreur de la route en refus typé, ou rend `null` quand elle ne
 * relève pas du prestataire et doit remonter à Elysia comme avant.
 */
function checkoutFailure(error: unknown): { status: number; body: ShopErrorBody } | null {
  if (error instanceof HttpError) {
    return { status: error.status, body: httpErrorBody(error) };
  }
  if (error instanceof ShopDisabledError) {
    return { status: 503, body: { code: 'SHOP_DISABLED', message: error.message } };
  }
  // Panne du prestataire (prix inconnu, clé révoquée, devise refusée) :
  // ce n'est pas une erreur du serveur, donc pas un 500 générique.
  if (error instanceof ShopProviderError) {
    return { status: 502, body: { code: 'SHOP_PROVIDER_ERROR', message: error.message } };
  }
  return null;
}

export function shopCheckoutRoutes(provider: PaymentProvider) {
  return new Elysia({ name: 'routes.shop.checkout', prefix: '/shop' })
    .use(authPlugin)
    .post(
      '/checkout',
      async ({ user, body, set }) => {
        if (!user) {
          set.status = 401;
          return unauthorized;
        }

        try {
          if (!provider.isEnabled()) {
            throw new HttpError(503, 'SHOP_DISABLED', shopClosedMessage);
          }

          const origin = new URL(env.FRONTEND_URL ?? env.APP_URL).origin;
          const packKey: PackKey = body.packKey;

          // Garde d'entrée : elle précède l'aller-retour Stripe, hors transaction.
          // Un paiement déjà effectué reste crédité par le webhook.
          const refused = await dailyCapRefusal(user.id, packKey);
          if (refused) {
            set.status = 429;
            return refused;
          }

          const session = await openCheckoutSession(provider, {
            userId: user.id,
            packKey,
            successUrl: `${origin}/boutique/succes?session_id={CHECKOUT_SESSION_ID}`,
            cancelUrl: `${origin}/boutique`,
          });

          return { url: session.url };
        } catch (error) {
          const failure = checkoutFailure(error);
          if (!failure) throw error;
          set.status = failure.status;
          return failure.body;
        }
      },
      {
        body: t.Object({ packKey: packKeySchema }, { additionalProperties: false }),
        response: {
          200: checkoutSchema,
          400: errorSchema,
          401: errorSchema,
          429: errorSchema,
          502: errorSchema,
          503: errorSchema,
        },
      },
    )
    .get(
      '/orders/:id',
      async ({ user, params, set }) => {
        if (!user) {
          set.status = 401;
          return unauthorized;
        }

        const order = await getShopOrderForUser(user.id, params.id);
        if (!order) {
          set.status = 404;
          return { code: 'ORDER_NOT_FOUND', message: 'Commande introuvable.' };
        }

        return order;
      },
      {
        params: t.Object({ id: t.String() }, { additionalProperties: false }),
        response: {
          200: orderSchema,
          401: errorSchema,
          404: errorSchema,
        },
      },
    );
}

export function shopWebhookRoutes(provider: PaymentProvider) {
  return new Elysia({ name: 'routes.shop.webhook', prefix: '/shop' }).post(
    '/webhook',
    async ({ body, request, set }) => {
      try {
        if (!provider.isEnabled()) {
          set.status = 503;
          return { code: 'SHOP_DISABLED', message: shopClosedMessage };
        }

        const rawBody = typeof body === 'string' ? body : '';
        const event = await provider.verifyWebhook(
          rawBody,
          request.headers.get('stripe-signature'),
        );

        if (event) await applyPaymentEvent(event);

        return { received: true };
      } catch (error) {
        if (error instanceof WebhookSignatureError) {
          set.status = 400;
          return { code: 'INVALID_SIGNATURE', message: error.message };
        }
        if (error instanceof ShopDisabledError) {
          set.status = 503;
          return { code: 'SHOP_DISABLED', message: error.message };
        }
        throw error;
      }
    },
    {
      // `parse: 'text'` garde le corps brut : le parseur JSON par défaut
      // consommerait le flux et invaliderait la signature Stripe.
      parse: 'text',
      body: t.String(),
      response: {
        200: webhookAck,
        400: errorSchema,
        503: errorSchema,
      },
    },
  );
}
