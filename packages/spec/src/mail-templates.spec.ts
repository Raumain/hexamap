import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import {
  drainCapturedMail,
  sendPasswordResetMail,
  sendVerificationMail,
} from '@hexamap/api/lib/mailer';

interface ResendAttachment {
  filename: string;
  content: string;
  content_type: string;
  content_id: string;
}

interface ResendPayload {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: ResendAttachment[];
}

const RESET_SUBJECT = 'Réinitialisez votre mot de passe';
const VERIFICATION_SUBJECT = 'Vérifiez votre adresse électronique';
const RESET_URL =
  'http://localhost:3000/api/auth/reset-password/jeton-de-spec?callbackURL=http%3A%2F%2Flocalhost%3A5174%2Freinitialisation&origine=mail';
const VERIFICATION_URL =
  'http://localhost:3000/api/auth/verify-email?token=jeton-de-spec&callbackURL=http%3A%2F%2Flocalhost%3A5174%2Fcompte';

const originalEnv = {
  MAIL_OUTBOX_DIR: process.env.MAIL_OUTBOX_DIR,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  MAIL_FROM: process.env.MAIL_FROM,
};

function clearMailTransport(): void {
  delete process.env.MAIL_OUTBOX_DIR;
  delete process.env.RESEND_API_KEY;
  delete process.env.MAIL_FROM;
}

function restoreEnv(): void {
  for (const key of ['MAIL_OUTBOX_DIR', 'RESEND_API_KEY', 'MAIL_FROM'] as const) {
    const value = originalEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

/** Envoie un courriel via un Resend factice et rend la charge utile capturée. */
async function captureResend(
  send: () => Promise<void>,
): Promise<{ payload: ResendPayload; captureCount: number }> {
  clearMailTransport();
  process.env.RESEND_API_KEY = 're_spec_cle_gabarit';
  process.env.MAIL_FROM = 'Hexamap <no-reply@hexamap.test>';

  const originalFetch = globalThis.fetch;
  const payloads: ResendPayload[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url !== 'https://api.resend.com/emails') {
      throw new Error(`fetch inattendu pendant la spec : ${url}`);
    }
    const rawBody = typeof init?.body === 'string' ? init.body : '';
    payloads.push(JSON.parse(rawBody) as ResendPayload);
    return new Response(JSON.stringify({ id: 'courriel-gabarit-spec' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    await send();
  } finally {
    globalThis.fetch = originalFetch;
    clearMailTransport();
    restoreEnv();
  }

  const payload = payloads[0];
  if (payload === undefined) throw new Error('Aucun appel Resend capturé.');
  return { payload, captureCount: payloads.length };
}

function expectCommonLayout(payload: ResendPayload, url: string): void {
  const { html, text } = payload;
  expect(text).toContain(url);
  expect(text).toContain('1 heure');
  expect(text).toContain('HEXAMAP · LE CABINET DE CARTOGRAPHIE');

  expect(html.startsWith('<!doctype html>')).toBe(true);
  expect(html).toContain('<html lang="fr">');
  expect(html).toContain('name="color-scheme" content="light only"');
  expect(html).toContain('max-width:640px');
  expect(html).toContain('/fonts/Fraunces-latin.woff2');
  expect(html).toContain('/fonts/InstrumentSans-latin.woff2');
  expect(html).toContain('role="presentation"');
  expect(html).toContain('#070c0a');
  expect(html).toContain('#0c1210');
  expect(html).toContain('#efe7d7');
  expect(html).toContain('#c6a15b');
  expect(html).toContain('#6e5120');
  expect(html).toContain('#e3d7bd');
  expect(html).toContain('#8e3b2e');
  expect(html).toContain('cid:hexamap-seal');
  expect(html).toContain('SALLE XI · LE SEUIL');
  expect(html).toContain('CABINET DE CARTOGRAPHIE');
  expect(html).toContain('Ce lien expire dans 1 heure.');
  expect(html).toContain('Courriel automatique — merci de ne pas y répondre.');
  expect(html).toContain('Collectionnez les régions, départements, communes et rues de France.');
  expect(html).toContain(`href="${url.replaceAll('&', '&amp;')}"`);
  expect(html).toContain(url.replaceAll('&', '&amp;'));
}

function expectSealAttachment(payload: ResendPayload): void {
  expect(payload.attachments).toHaveLength(1);
  const attachment = payload.attachments?.[0];
  expect(attachment).toBeDefined();
  if (attachment === undefined) return;
  expect(attachment.filename).toBe('hexamap-seal.png');
  expect(attachment.content_id).toBe('hexamap-seal');
  expect(attachment.content_type).toBe('image/png');
  expect(attachment.content.startsWith('data:image/png')).toBe(false);
  const bytes = Buffer.from(attachment.content, 'base64');
  expect(Array.from(bytes.subarray(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
}

beforeEach(() => {
  drainCapturedMail();
});

afterEach(() => {
  restoreEnv();
  clearMailTransport();
  drainCapturedMail();
});

describe('Gabarits de courriel — direction artistique Hexamap', () => {
  it('réinitialisation : sujet inchangé, vélin et laiton, CTA, échappement et sceau inline', async () => {
    const { payload, captureCount } = await captureResend(() =>
      sendPasswordResetMail({ to: 'marin@hexamap.test', url: RESET_URL }),
    );
    expect(captureCount).toBe(1);
    expect(payload.subject).toBe(RESET_SUBJECT);
    expect(payload.to).toBe('marin@hexamap.test');
    expect(payload.text).toContain('callbackURL=');

    expectCommonLayout(payload, RESET_URL);
    expect(payload.html).toContain('Réinitialisez votre mot de passe');
    expect(payload.html).toContain('Réinitialiser mon mot de passe');
    expect(payload.html).toContain('Votre mot de passe actuel reste inchangé');
    // Le paramètre `&origine=mail` est échappé dans le HTML.
    expect(payload.html).toContain('&amp;origine=mail');
    expectSealAttachment(payload);
    expect(drainCapturedMail()).toHaveLength(1);
  });

  it('vérification : sujet inchangé, CTA propre et sceau inline', async () => {
    const { payload } = await captureResend(() =>
      sendVerificationMail({ to: 'marin@hexamap.test', url: VERIFICATION_URL }),
    );
    expect(payload.subject).toBe(VERIFICATION_SUBJECT);
    expectCommonLayout(payload, VERIFICATION_URL);
    expect(payload.html).toContain('Vérifiez votre adresse électronique');
    expect(payload.html).toContain('Vérifier mon adresse');
    expect(payload.html).toContain('votre adresse restera inchangée');
    expectSealAttachment(payload);
  });

  it('échappe une URL contenant guillemets et balise script', async () => {
    const hostile = 'http://localhost:3000/api/auth/reset-password/x?q="><script>alert(1)</script>';
    const { payload } = await captureResend(() =>
      sendPasswordResetMail({ to: 'marin@hexamap.test', url: hostile }),
    );
    expect(payload.html).not.toContain('<script>');
    expect(payload.html).not.toContain('"><script');
    expect(payload.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(payload.html).toContain('&quot;');
    expect(payload.html).not.toContain(`href="${hostile}`);
  });

  it('les deux gabarits restent distincts (titre, CTA, pré-en-tête)', async () => {
    const reset = await captureResend(() =>
      sendPasswordResetMail({ to: 'marin@hexamap.test', url: RESET_URL }),
    );
    const verification = await captureResend(() =>
      sendVerificationMail({ to: 'marin@hexamap.test', url: VERIFICATION_URL }),
    );
    expect(reset.payload.html).not.toBe(verification.payload.html);
    expect(reset.payload.html).not.toContain('Vérifier mon adresse');
    expect(verification.payload.html).not.toContain('Réinitialiser mon mot de passe');

    const preheaderOf = (html: string): string =>
      html.match(/<div style="display:none[^>]*>([^&]+)/)?.[1] ?? '';
    expect(preheaderOf(reset.payload.html)).not.toBe('');
    expect(preheaderOf(reset.payload.html)).not.toBe(preheaderOf(verification.payload.html));
  });
});
