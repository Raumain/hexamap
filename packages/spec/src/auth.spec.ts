import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { app } from '@hexamap/api/app';
import { drainCapturedMail } from '@hexamap/api/lib/mailer';
import { createDb, runMigrations } from '@hexamap/db';

const db = createDb(process.env.DATABASE_URL ?? '');

beforeAll(async () => {
  await runMigrations(db);
});

afterAll(async () => {
  await db.destroy();
});

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

type MeUser = {
  id: string;
  name: string;
  email: string;
  pseudo: string;
  currency: number;
};

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

function signUpBody(email: string, pseudo?: string): string {
  const payload: Record<string, unknown> = {
    email,
    password: 'motdepasse-123',
    name: 'Spec',
  };
  if (pseudo !== undefined) {
    payload.pseudo = pseudo;
  }
  return JSON.stringify(payload);
}

describe('Phase 4 — authentification (archi §4.4)', () => {
  it('GET /api/v1/me sans cookie renvoie 401', async () => {
    const res = await app.handle(new Request(`${baseUrl}/api/v1/me`, { headers: { origin } }));
    expect(res.status).toBe(401);
  });

  it('GET /api/v1/health sans cookie renvoie 200', async () => {
    const res = await app.handle(new Request(`${baseUrl}/api/v1/health`));
    expect(res.status).toBe(200);
  });

  it('inscription avec pseudo crée le compte avec currency = 0', async () => {
    const email = `spec-${crypto.randomUUID()}@hexamap.test`;
    const pseudo = `spec-pseudo-${crypto.randomUUID().slice(0, 6)}`;

    const res = await app.handle(
      new Request(`${baseUrl}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: signUpBody(email, pseudo),
      }),
    );
    expect(res.status).toBeGreaterThanOrEqual(200);
    expect(res.status).toBeLessThan(300);

    const body = (await res.json()) as { user: MeUser };
    expect(body.user.pseudo).toBe(pseudo);
    expect(body.user.currency).toBe(0);

    const row = await db
      .selectFrom('user')
      .selectAll()
      .where('email', '=', email)
      .executeTakeFirstOrThrow();
    expect(row.pseudo).toBe(pseudo);
    expect(row.currency).toBe(0);
  });

  it('inscription sans pseudo renvoie une erreur 4xx', async () => {
    const res = await app.handle(
      new Request(`${baseUrl}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: signUpBody(`spec-${crypto.randomUUID()}@hexamap.test`),
      }),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });

  it('currency fourni par le client reste 0 en base', async () => {
    const email = `spec-${crypto.randomUUID()}@hexamap.test`;

    const res = await app.handle(
      new Request(`${baseUrl}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: JSON.stringify({
          email,
          password: 'motdepasse-123',
          name: 'Spec',
          pseudo: `spec-pseudo-${crypto.randomUUID().slice(0, 6)}`,
          currency: 9999,
        }),
      }),
    );
    expect(res.status).toBeGreaterThanOrEqual(200);
    expect(res.status).toBeLessThan(300);

    const row = await db
      .selectFrom('user')
      .selectAll()
      .where('email', '=', email)
      .executeTakeFirstOrThrow();
    expect(row.currency).toBe(0);
  });

  it('GET /api/v1/me avec le cookie de session renvoie 200 et les infos du user', async () => {
    const email = `spec-${crypto.randomUUID()}@hexamap.test`;
    const pseudo = `spec-pseudo-${crypto.randomUUID().slice(0, 6)}`;

    const signUp = await app.handle(
      new Request(`${baseUrl}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: signUpBody(email, pseudo),
      }),
    );
    expect(signUp.status).toBeGreaterThanOrEqual(200);
    expect(signUp.status).toBeLessThan(300);

    const cookie = extractSessionCookie(signUp);
    expect(cookie.length).toBeGreaterThan(0);

    const res = await app.handle(
      new Request(`${baseUrl}/api/v1/me`, {
        headers: { cookie, origin },
      }),
    );
    expect(res.status).toBe(200);

    const body = (await res.json()) as { user: MeUser };
    expect(body.user.id).toBeTypeOf('string');
    expect(body.user.email).toBe(email);
    expect(body.user.pseudo).toBe(pseudo);
    expect(body.user.currency).toBe(0);
  });

  it('connexion par email ouvre une session utilisable', async () => {
    const email = `spec-${crypto.randomUUID()}@hexamap.test`;
    const password = 'motdepasse-123';
    const pseudo = `spec-pseudo-${crypto.randomUUID().slice(0, 6)}`;

    const signUp = await app.handle(
      new Request(`${baseUrl}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: JSON.stringify({ email, password, name: 'Spec', pseudo }),
      }),
    );
    expect(signUp.status).toBeGreaterThanOrEqual(200);
    expect(signUp.status).toBeLessThan(300);

    const signIn = await app.handle(
      new Request(`${baseUrl}/api/auth/sign-in/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: JSON.stringify({ email, password }),
      }),
    );
    expect(signIn.status).toBe(200);

    const cookie = extractSessionCookie(signIn);
    expect(cookie.length).toBeGreaterThan(0);

    const me = await app.handle(
      new Request(`${baseUrl}/api/v1/me`, { headers: { cookie, origin } }),
    );
    expect(me.status).toBe(200);

    const body = (await me.json()) as { user: MeUser };
    expect(body.user.email).toBe(email);
    expect(body.user.pseudo).toBe(pseudo);
  });

  it('sans transport, POST /api/auth/change-email répond 503 EMAIL_VERIFICATION_DISABLED', async () => {
    delete process.env.MAIL_OUTBOX_DIR;
    delete process.env.RESEND_API_KEY;
    delete process.env.MAIL_FROM;

    const email = `spec-${crypto.randomUUID()}@hexamap.test`;
    const pseudo = `spec-pseudo-${crypto.randomUUID().slice(0, 6)}`;
    const newEmail = `spec-cible-${crypto.randomUUID()}@hexamap.test`;

    const signUp = await app.handle(
      new Request(`${baseUrl}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: signUpBody(email, pseudo),
      }),
    );
    expect(signUp.status).toBeGreaterThanOrEqual(200);
    expect(signUp.status).toBeLessThan(300);
    const cookie = extractSessionCookie(signUp);
    expect(cookie.length).toBeGreaterThan(0);

    const res = await app.handle(
      new Request(`${baseUrl}/api/auth/change-email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin, cookie },
        body: JSON.stringify({ newEmail }),
      }),
    );
    expect(res.status).toBe(503);
    const body = (await res.json()) as { code?: string; message?: string };
    expect(body.code).toBe('EMAIL_VERIFICATION_DISABLED');
    expect(body.message).toContain('momentanément indisponible');

    // Rien n'a bougé en base : le changement n'a pas été appliqué.
    const row = await db
      .selectFrom('user')
      .select('email')
      .where('email', '=', email)
      .executeTakeFirstOrThrow();
    expect(row.email).toBe(email);
  });

  it('sans transport, POST /api/auth/send-verification-email répond 503 EMAIL_VERIFICATION_DISABLED', async () => {
    delete process.env.MAIL_OUTBOX_DIR;
    delete process.env.RESEND_API_KEY;
    delete process.env.MAIL_FROM;

    const email = `spec-${crypto.randomUUID()}@hexamap.test`;
    const pseudo = `spec-pseudo-${crypto.randomUUID().slice(0, 6)}`;

    const signUp = await app.handle(
      new Request(`${baseUrl}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: signUpBody(email, pseudo),
      }),
    );
    expect(signUp.status).toBeGreaterThanOrEqual(200);
    expect(signUp.status).toBeLessThan(300);
    const cookie = extractSessionCookie(signUp);
    expect(cookie.length).toBeGreaterThan(0);

    const res = await app.handle(
      new Request(`${baseUrl}/api/auth/send-verification-email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin, cookie },
        body: JSON.stringify({ email }),
      }),
    );
    expect(res.status).toBe(503);
    const body = (await res.json()) as { code?: string };
    expect(body.code).toBe('EMAIL_VERIFICATION_DISABLED');
  });

  it('sans transport, POST /api/auth/request-password-reset répond toujours 503 PASSWORD_RESET_DISABLED', async () => {
    delete process.env.MAIL_OUTBOX_DIR;
    delete process.env.RESEND_API_KEY;
    delete process.env.MAIL_FROM;

    const res = await app.handle(
      new Request(`${baseUrl}/api/auth/request-password-reset`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: JSON.stringify({ email: `spec-${crypto.randomUUID()}@hexamap.test` }),
      }),
    );
    expect(res.status).toBe(503);
    const body = (await res.json()) as { code?: string };
    expect(body.code).toBe('PASSWORD_RESET_DISABLED');
  });

  it('avec un transport configuré, POST /api/auth/change-email n’est pas bloqué', async () => {
    const dir = join(tmpdir(), `hexamap-auth-mail-${crypto.randomUUID()}`);
    process.env.MAIL_OUTBOX_DIR = dir;
    delete process.env.RESEND_API_KEY;
    delete process.env.MAIL_FROM;

    try {
      const email = `spec-${crypto.randomUUID()}@hexamap.test`;
      const pseudo = `spec-pseudo-${crypto.randomUUID().slice(0, 6)}`;
      const newEmail = `spec-cible-${crypto.randomUUID()}@hexamap.test`;

      const signUp = await app.handle(
        new Request(`${baseUrl}/api/auth/sign-up/email`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin },
          body: signUpBody(email, pseudo),
        }),
      );
      expect(signUp.status).toBeGreaterThanOrEqual(200);
      expect(signUp.status).toBeLessThan(300);
      const cookie = extractSessionCookie(signUp);
      drainCapturedMail();

      const res = await app.handle(
        new Request(`${baseUrl}/api/auth/change-email`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin, cookie },
          body: JSON.stringify({ newEmail }),
        }),
      );
      expect(res.status).toBe(200);

      const captured = drainCapturedMail();
      expect(captured).toHaveLength(1);
      expect(captured[0]?.to).toBe(newEmail);
    } finally {
      delete process.env.MAIL_OUTBOX_DIR;
      await rm(dir, { recursive: true, force: true });
    }
  });
});
