import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  drainCapturedMail,
  mailTransportConfigured,
  sendPasswordResetMail,
} from '@hexamap/api/lib/mailer';

const originalEnv = {
  NODE_ENV: process.env.NODE_ENV,
  MAIL_OUTBOX_DIR: process.env.MAIL_OUTBOX_DIR,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  MAIL_FROM: process.env.MAIL_FROM,
};

function restoreEnv(): void {
  for (const key of ['NODE_ENV', 'MAIL_OUTBOX_DIR', 'RESEND_API_KEY', 'MAIL_FROM'] as const) {
    const value = originalEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

function clearMailTransport(): void {
  delete process.env.MAIL_OUTBOX_DIR;
  delete process.env.RESEND_API_KEY;
  delete process.env.MAIL_FROM;
}

/** Prépare un répertoire outbox déjà existant : toute écriture y serait visible. */
async function withEmptyOutboxDir<T>(run: (dir: string) => Promise<T>): Promise<T> {
  const dir = join(tmpdir(), `hexamap-mail-prod-${crypto.randomUUID()}`);
  await mkdir(dir, { recursive: true });
  try {
    return await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

beforeEach(() => {
  drainCapturedMail();
});

afterEach(() => {
  restoreEnv();
  drainCapturedMail();
});

describe('Transport de courriel — garde production de MAIL_OUTBOX_DIR', () => {
  it('ignore l’outbox en production : transport non configuré et aucun fichier écrit', async () => {
    await withEmptyOutboxDir(async (dir) => {
      clearMailTransport();
      process.env.NODE_ENV = 'production';
      process.env.MAIL_OUTBOX_DIR = dir;

      try {
        expect(mailTransportConfigured()).toBe(false);
        await expect(
          sendPasswordResetMail({
            to: 'marin@hexamap.test',
            url: 'http://localhost:3000/api/auth/reset-password/jeton-de-spec?callbackURL=x',
          }),
        ).rejects.toThrow('Aucun transport de courriel configuré');
        expect(await readdir(dir)).toEqual([]);
        expect(drainCapturedMail()).toHaveLength(0);
      } finally {
        clearMailTransport();
        restoreEnv();
      }
    });
  });

  it('en production avec Resend configuré, Resend prime sur l’outbox et rien n’est écrit sur disque', async () => {
    await withEmptyOutboxDir(async (dir) => {
      clearMailTransport();
      process.env.NODE_ENV = 'production';
      process.env.MAIL_OUTBOX_DIR = dir;
      process.env.RESEND_API_KEY = 're_spec_cle_production';
      process.env.MAIL_FROM = 'Hexamap <no-reply@hexamap.test>';

      const originalFetch = globalThis.fetch;
      const calls: string[] = [];
      globalThis.fetch = (async (input: string | URL | Request) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        calls.push(url);
        if (url !== 'https://api.resend.com/emails') {
          throw new Error(`fetch inattendu pendant la spec : ${url}`);
        }
        return new Response(JSON.stringify({ id: 'courriel-prod-spec' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }) as typeof fetch;

      try {
        expect(mailTransportConfigured()).toBe(true);
        await sendPasswordResetMail({
          to: 'marin@hexamap.test',
          url: 'http://localhost:3000/api/auth/reset-password/jeton-de-spec?callbackURL=x',
        });
        expect(calls).toEqual(['https://api.resend.com/emails']);
        expect(await readdir(dir)).toEqual([]);
        expect(drainCapturedMail()).toHaveLength(1);
      } finally {
        globalThis.fetch = originalFetch;
        clearMailTransport();
        restoreEnv();
      }
    });
  });

  it('hors production (test), l’outbox reste le transport prioritaire et écrit le message', async () => {
    await withEmptyOutboxDir(async (dir) => {
      clearMailTransport();
      process.env.NODE_ENV = 'test';
      process.env.MAIL_OUTBOX_DIR = dir;

      try {
        expect(mailTransportConfigured()).toBe(true);
        await sendPasswordResetMail({
          to: 'marin@hexamap.test',
          url: 'http://localhost:3000/api/auth/reset-password/jeton-de-spec?callbackURL=x',
        });
        const files = await readdir(dir);
        expect(files).toHaveLength(1);
        const written = JSON.parse(await readFile(join(dir, files[0] ?? ''), 'utf8')) as Record<
          string,
          unknown
        >;
        expect(written.to).toBe('marin@hexamap.test');
        expect(written.subject).toBe('Réinitialisez votre mot de passe');
        expect(drainCapturedMail()).toHaveLength(1);
      } finally {
        clearMailTransport();
        restoreEnv();
      }
    });
  });
});
