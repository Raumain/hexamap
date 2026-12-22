import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { stripePaymentProvider } from '@hexamap/api/services/stripe-payments';
import { PACK_KEYS, packByKey, ShopDisabledError, WebhookSignatureError } from '@hexamap/shared';

const PRICE_ENV_KEYS = PACK_KEYS.flatMap((key) => {
  const pack = packByKey(key);
  return pack ? [pack.stripePriceEnv] : [];
});
const ENV_KEYS = ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', ...PRICE_ENV_KEYS];

let savedEnv: Map<string, string | undefined>;

beforeEach(() => {
  savedEnv = new Map();
  for (const key of ENV_KEYS) {
    savedEnv.set(key, process.env[key]);
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const previous = savedEnv.get(key);
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
});

function configureAll(): void {
  process.env.STRIPE_SECRET_KEY = 'sk_test_hexamap';
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_hexamap';
  for (const key of PRICE_ENV_KEYS) process.env[key] = `price_${key.toLowerCase()}`;
}

describe('stripe-payments — configuration et vérification', () => {
  it('isEnabled exige la clé secrète, le secret webhook et un prix par pack', () => {
    expect(stripePaymentProvider.isEnabled()).toBe(false);

    process.env.STRIPE_SECRET_KEY = 'sk_test_hexamap';
    expect(stripePaymentProvider.isEnabled()).toBe(false);

    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_hexamap';
    expect(stripePaymentProvider.isEnabled()).toBe(false);

    configureAll();
    expect(stripePaymentProvider.isEnabled()).toBe(true);

    const firstPriceKey = PRICE_ENV_KEYS[0];
    expect(firstPriceKey).toBeDefined();
    if (firstPriceKey) {
      delete process.env[firstPriceKey];
      expect(stripePaymentProvider.isEnabled()).toBe(false);
    }
  });

  it('refuse une session de paiement sans prix configuré', async () => {
    const packKey = PACK_KEYS[0];
    expect(packKey).toBeDefined();
    if (!packKey) return;

    await expect(
      stripePaymentProvider.createCheckoutSession({
        userId: 'user-1',
        packKey,
        successUrl: 'http://localhost:5174/boutique/succes',
        cancelUrl: 'http://localhost:5174/boutique',
      }),
    ).rejects.toBeInstanceOf(ShopDisabledError);
  });

  it('refuse un webhook sans secret ou sans signature', async () => {
    await expect(stripePaymentProvider.verifyWebhook('{}', null)).rejects.toBeInstanceOf(
      ShopDisabledError,
    );

    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_hexamap';
    await expect(stripePaymentProvider.verifyWebhook('{}', null)).rejects.toThrow(
      'Signature absente.',
    );
  });

  it('rejette une signature invalide localement sans appel réseau', async () => {
    configureAll();
    await expect(
      stripePaymentProvider.verifyWebhook('{}', 't=1,v1=deadbeef'),
    ).rejects.toBeInstanceOf(WebhookSignatureError);
  });
});
