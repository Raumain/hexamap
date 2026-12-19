import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { app } from '@hexamap/api/app';
import { drainCapturedMail } from '@hexamap/api/lib/mailer';
import { createDb, runMigrations } from '@hexamap/db';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const redirectTo = 'http://localhost:5174/reinitialisation';
const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

const DEFAULT_PASSWORD = 'motdepasse-123';
const NEW_PASSWORD = 'nouveaumotdepasse-456';
const RESET_SUBJECT = 'Réinitialisez votre mot de passe';

interface SignUpResult {
  cookie: string;
  userId: string;
  email: string;
}

interface OutboxMail {
  path: string;
  to: string;
  url: string;
  subject: string;
  sentAt: string;
}

interface ResendPayload {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(): Promise<SignUpResult> {
  const email = `reset-${prefix}-${crypto.randomUUID()}@hexamap.test`;
  const pseudo = `reset-${prefix}-${crypto.randomUUID().slice(0, 6)}`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ email, password: DEFAULT_PASSWORD, name: 'Spec', pseudo }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  createdUserIds.push(body.user.id);
  return { cookie: extractSessionCookie(res), userId: body.user.id, email };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

/** Coupe les variables de transport pour prouver l'état « non configuré ». */
function clearMailTransport(): void {
  delete process.env.MAIL_OUTBOX_DIR;
  delete process.env.RESEND_API_KEY;
  delete process.env.MAIL_FROM;
}

async function withMailOutbox<T>(run: (dir: string) => Promise<T>): Promise<T> {
  const dir = join(tmpdir(), `hexamap-mail-${crypto.randomUUID()}`);
  process.env.MAIL_OUTBOX_DIR = dir;
  try {
    return await run(dir);
  } finally {
    delete process.env.MAIL_OUTBOX_DIR;
    await rm(dir, { recursive: true, force: true });
  }
}

async function readOutbox(dir: string): Promise<OutboxMail[]> {
  const files = (await readdir(dir)).filter((name) => name.endsWith('.json'));
  const mails: OutboxMail[] = [];
  for (const name of files) {
    const path = join(dir, name);
    const parsed = JSON.parse(await readFile(path, 'utf8')) as Omit<OutboxMail, 'path'>;
    mails.push({ path, ...parsed });
  }
  return mails;
}

beforeAll(async () => {
  await runMigrations(db);
});

afterAll(async () => {
  await db.deleteFrom('currency_ledger').where('user_id', 'in', createdUserIds).execute();
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('Mot de passe oublié — le parcours complet', () => {
  it('envoie un lien, réinitialise le mot de passe et consomme le jeton une seule fois', async () => {
    await withMailOutbox(async (dir) => {
      delete process.env.RESEND_API_KEY;
      delete process.env.MAIL_FROM;
      const account = await signUp();
      drainCapturedMail();

      const request = await authFetch(
        '/api/auth/request-password-reset',
        jsonInit('POST', { email: account.email, redirectTo }),
      );
      expect(request.status).toBe(200);

      const mails = drainCapturedMail();
      expect(mails).toHaveLength(1);
      const captured = mails[0];
      expect(captured).toBeDefined();
      if (captured === undefined) return;
      expect(captured.to).toBe(account.email);

      const link = new URL(captured.url);
      expect(link.origin).toBe(baseUrl);
      expect(link.pathname.startsWith('/api/auth/reset-password/')).toBe(true);
      expect(link.searchParams.get('callbackURL')).toBe(redirectTo);
      const token = decodeURIComponent(link.pathname.split('/').pop() ?? '');
      expect(token.length).toBeGreaterThan(0);

      // L'outbox garde exactement les quatre clés attendues, avec le sujet et
      // les permissions 600.
      const outbox = await readOutbox(dir);
      expect(outbox).toHaveLength(1);
      const written = outbox[0];
      expect(written).toBeDefined();
      if (written === undefined) return;
      expect(written.subject).toBe(RESET_SUBJECT);
      expect(written.to).toBe(account.email);
      expect(written.url).toBe(captured.url);
      const raw = JSON.parse(await readFile(written.path, 'utf8')) as Record<string, unknown>;
      expect(Object.keys(raw).sort()).toEqual(['sentAt', 'subject', 'to', 'url']);
      expect((await stat(written.path)).mode & 0o777).toBe(0o600);

      const reset = await authFetch(
        '/api/auth/reset-password',
        jsonInit('POST', { newPassword: NEW_PASSWORD, token }),
      );
      expect(reset.status).toBe(200);

      const oldLogin = await authFetch(
        '/api/auth/sign-in/email',
        jsonInit('POST', { email: account.email, password: DEFAULT_PASSWORD }),
      );
      expect(oldLogin.status).toBeGreaterThanOrEqual(400);

      const newLogin = await authFetch(
        '/api/auth/sign-in/email',
        jsonInit('POST', { email: account.email, password: NEW_PASSWORD }),
      );
      expect(newLogin.status).toBe(200);

      const reuse = await authFetch(
        '/api/auth/reset-password',
        jsonInit('POST', { newPassword: 'encore-un-autre-789', token }),
      );
      expect(reuse.status).toBe(400);
    });
  });

  it('répond 200 sans courriel pour un compte inconnu', async () => {
    await withMailOutbox(async () => {
      delete process.env.RESEND_API_KEY;
      delete process.env.MAIL_FROM;
      drainCapturedMail();

      const res = await authFetch(
        '/api/auth/request-password-reset',
        jsonInit('POST', {
          email: `inconnu-${crypto.randomUUID()}@hexamap.test`,
          redirectTo,
        }),
      );
      expect(res.status).toBe(200);
      expect(drainCapturedMail()).toHaveLength(0);
    });
  });

  it('sans transport, la demande répond 503 PASSWORD_RESET_DISABLED', async () => {
    clearMailTransport();
    try {
      const account = await signUp();
      drainCapturedMail();

      const res = await authFetch(
        '/api/auth/request-password-reset',
        jsonInit('POST', { email: account.email, redirectTo }),
      );
      expect(res.status).toBe(503);
      const body = (await res.json()) as { code?: string };
      expect(body.code).toBe('PASSWORD_RESET_DISABLED');
      expect(drainCapturedMail()).toHaveLength(0);
    } finally {
      clearMailTransport();
    }
  });

  it('avec Resend configuré, le lien part vers l’API Resend sans réseau réel', async () => {
    clearMailTransport();
    const apiKey = 're_spec_cle_factice';
    const from = 'Hexamap <no-reply@hexamap.test>';
    process.env.RESEND_API_KEY = apiKey;
    process.env.MAIL_FROM = from;

    const originalFetch = globalThis.fetch;
    const calls: Array<{
      url: string;
      method: string;
      authorization: string | null;
      contentType: string | null;
      payload: ResendPayload;
    }> = [];

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const headers = new Headers(init?.headers);
      const rawBody = typeof init?.body === 'string' ? init.body : '';
      calls.push({
        url,
        method: init?.method ?? 'GET',
        authorization: headers.get('authorization'),
        contentType: headers.get('content-type'),
        payload: JSON.parse(rawBody) as ResendPayload,
      });
      if (url !== 'https://api.resend.com/emails') {
        throw new Error(`fetch inattendu pendant la spec : ${url}`);
      }
      return new Response(JSON.stringify({ id: 'courriel-spec' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      const account = await signUp();
      drainCapturedMail();

      const res = await authFetch(
        '/api/auth/request-password-reset',
        jsonInit('POST', { email: account.email, redirectTo }),
      );
      expect(res.status).toBe(200);
      expect(calls).toHaveLength(1);
      const call = calls[0];
      expect(call).toBeDefined();
      if (call === undefined) return;

      expect(call.url).toBe('https://api.resend.com/emails');
      expect(call.method).toBe('POST');
      expect(call.authorization).toBe(`Bearer ${apiKey}`);
      expect(call.contentType).toContain('application/json');
      expect(call.payload.from).toBe(from);
      expect(call.payload.to).toBe(account.email);
      expect(call.payload.subject).toBe(RESET_SUBJECT);
      expect(call.payload.text).toContain('/api/auth/reset-password/');
      expect(call.payload.text).toContain('callbackURL=');
      expect(call.payload.text).toContain('1 heure');
      expect(call.payload.html).toContain('/api/auth/reset-password/');

      const captured = drainCapturedMail();
      expect(captured).toHaveLength(1);
      expect(captured[0]?.to).toBe(account.email);
    } finally {
      globalThis.fetch = originalFetch;
      clearMailTransport();
    }
  });
});
