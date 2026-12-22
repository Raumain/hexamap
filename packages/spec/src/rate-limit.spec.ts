import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '@hexamap/api/app';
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

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(app: ReturnType<typeof createApp>, tag: string): Promise<string> {
  const email = `rl-${tag}-${crypto.randomUUID()}@hexamap.test`;
  const response = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo: `rl-${crypto.randomUUID().slice(0, 8)}`,
      }),
    }),
  );
  expect(response.status).toBeGreaterThanOrEqual(200);
  expect(response.status).toBeLessThan(300);
  const cookie = extractSessionCookie(response);
  expect(cookie.length).toBeGreaterThan(0);
  return cookie;
}

function expectRateLimited(response: Response): void {
  expect(response.status).toBe(429);
  expect(response.headers.get('ratelimit-limit')).toBeTruthy();
  expect(response.headers.get('ratelimit-remaining')).toBe('0');
  expect(Number(response.headers.get('ratelimit-reset'))).toBeGreaterThan(0);
  expect(Number(response.headers.get('retry-after'))).toBeGreaterThan(0);
}

async function withServer<T>(
  app: ReturnType<typeof createApp>,
  run: (url: string) => Promise<T>,
): Promise<T> {
  const listening = app.listen(0);
  try {
    const port = listening.server?.port;
    if (port === undefined) throw new Error('Port du serveur de test introuvable');
    return await run(`http://127.0.0.1:${port}`);
  } finally {
    await listening.stop();
  }
}

describe('B22 — rate limiting sur /api/v1', () => {
  it('bloque une route géo publique au-delà du quota (429, en-têtes, JSON, CORS)', async () => {
    const app = createApp({ serveWeb: false, rateLimit: { budgets: { publicRead: 2 } } });
    const headers = { origin };
    const url = `${baseUrl}/api/v1/geo/regions`;

    const first = await app.handle(new Request(url, { headers }));
    expect(first.status).toBe(200);
    expect(first.headers.get('ratelimit-limit')).toBe('2');
    expect(first.headers.get('ratelimit-remaining')).toBe('1');

    const second = await app.handle(new Request(url, { headers }));
    expect(second.status).toBe(200);
    expect(second.headers.get('ratelimit-remaining')).toBe('0');

    const third = await app.handle(new Request(url, { headers }));
    expectRateLimited(third);
    expect(third.headers.get('access-control-allow-origin')).toBe(origin);
    expect(third.headers.get('x-robots-tag')).toBe('noindex');
    expect(third.headers.get('content-type')).toContain('application/json');
    const body = (await third.json()) as { code: string; message: string };
    expect(body.code).toBe('RATE_LIMITED');
    expect(body.message.length).toBeGreaterThan(0);
  });

  it('bloque une route authentifiée coûteuse (/cards?limit=1000) au-delà du quota', async () => {
    const app = createApp({ serveWeb: false, rateLimit: { budgets: { authRead: 2 } } });
    const cookie = await signUp(app, 'cards');
    const headers = { cookie, origin };
    const url = `${baseUrl}/api/v1/cards?limit=1000`;

    const first = await app.handle(new Request(url, { headers }));
    expect(first.status).toBe(200);
    expect(first.headers.get('ratelimit-limit')).toBe('2');

    const second = await app.handle(new Request(url, { headers }));
    expect(second.status).toBe(200);

    const third = await app.handle(new Request(url, { headers }));
    expectRateLimited(third);
    const body = (await third.json()) as { code: string };
    expect(body.code).toBe('RATE_LIMITED');
  });

  it('compte les budgets authentifiés par session : deux sessions ne se bloquent pas', async () => {
    const app = createApp({ serveWeb: false, rateLimit: { budgets: { authRead: 2 } } });
    const firstCookie = await signUp(app, 'session-a');
    const secondCookie = await signUp(app, 'session-b');
    const url = `${baseUrl}/api/v1/cards?limit=1`;

    for (const cookie of [firstCookie, secondCookie]) {
      for (let index = 0; index < 2; index += 1) {
        const response = await app.handle(new Request(url, { headers: { cookie, origin } }));
        expect(response.status).toBe(200);
      }
    }
  });

  it('compte les requêtes non authentifiées sur une route protégée', async () => {
    const app = createApp({ serveWeb: false, rateLimit: { budgets: { authRead: 1 } } });
    const url = `${baseUrl}/api/v1/cards?limit=1`;
    const first = await app.handle(new Request(url, { headers: { origin } }));
    expect(first.status).toBe(401);
    const second = await app.handle(new Request(url, { headers: { origin } }));
    expectRateLimited(second);
  });

  it('laisse /api/auth/get-session hors du limiteur applicatif', async () => {
    const app = createApp({
      serveWeb: false,
      rateLimit: { budgets: { publicRead: 1, authRead: 1, authWrite: 1 } },
    });
    for (let index = 0; index < 4; index += 1) {
      const response = await app.handle(
        new Request(`${baseUrl}/api/auth/get-session`, { headers: { origin } }),
      );
      expect(response.status).toBe(200);
    }
  });

  it('sépare les budgets lecture et écriture authentifiées', async () => {
    const app = createApp({
      serveWeb: false,
      rateLimit: { budgets: { authRead: 3, authWrite: 2 } },
    });
    const cookie = await signUp(app, 'write');
    const headers = { cookie, origin, 'content-type': 'application/json' };
    const writeUrl = `${baseUrl}/api/v1/guest/claim`;

    for (let index = 0; index < 2; index += 1) {
      const response = await app.handle(new Request(writeUrl, { method: 'POST', headers }));
      expect(response.status).toBe(404);
    }
    const blockedWrite = await app.handle(new Request(writeUrl, { method: 'POST', headers }));
    expectRateLimited(blockedWrite);

    const readUrl = `${baseUrl}/api/v1/cards?limit=1`;
    for (let index = 0; index < 3; index += 1) {
      const response = await app.handle(new Request(readUrl, { headers }));
      expect(response.status).toBe(200);
    }
    const blockedRead = await app.handle(new Request(readUrl, { headers }));
    expectRateLimited(blockedRead);
  });

  it('ne bloque ni les blasons, ni la santé, ni les préflights OPTIONS', async () => {
    const blasonsDir = mkdtempSync(join(tmpdir(), 'hexamap-rate-limit-'));
    try {
      writeFileSync(
        join(blasonsDir, 'test.svg'),
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>',
      );
      const app = createApp({
        serveWeb: false,
        blasonsDir,
        rateLimit: { budgets: { publicRead: 1, authWrite: 1 } },
      });
      const geoUrl = `${baseUrl}/api/v1/geo/regions`;
      expect((await app.handle(new Request(geoUrl))).status).toBe(200);
      expectRateLimited(await app.handle(new Request(geoUrl)));

      for (let index = 0; index < 3; index += 1) {
        const blason = await app.handle(new Request(`${baseUrl}/blasons/test.svg`));
        expect(blason.status).toBe(200);
      }
      const health = await app.handle(new Request(`${baseUrl}/api/v1/health`));
      expect(health.status).toBe(200);
      for (let index = 0; index < 3; index += 1) {
        const webhook = await app.handle(
          new Request(`${baseUrl}/api/v1/shop/webhook`, {
            method: 'POST',
            headers: { 'content-type': 'text/plain' },
            body: '{}',
          }),
        );
        expect(webhook.status).not.toBe(429);
      }
      const preflight = await app.handle(
        new Request(geoUrl, {
          method: 'OPTIONS',
          headers: { origin, 'access-control-request-method': 'GET' },
        }),
      );
      expect(preflight.status).toBe(204);
    } finally {
      rmSync(blasonsDir, { recursive: true, force: true });
    }
  });

  it('ignore un X-Forwarded-For forgé quand aucun proxy de confiance n’est configuré', async () => {
    const app = createApp({ serveWeb: false, rateLimit: { budgets: { publicRead: 2 } } });
    await withServer(app, async (url) => {
      const target = `${url}/api/v1/geo/regions`;
      for (const forged of ['203.0.113.1', '203.0.113.2']) {
        const response = await fetch(target, { headers: { 'x-forwarded-for': forged } });
        expect(response.status).toBe(200);
      }
      const blocked = await fetch(target, { headers: { 'x-forwarded-for': '203.0.113.3' } });
      expectRateLimited(blocked);
    });
  });

  it('lit X-Forwarded-For depuis un proxy de confiance (CIDR) et retient le saut réel', async () => {
    const app = createApp({
      serveWeb: false,
      rateLimit: { budgets: { publicRead: 2 }, trustedProxies: '127.0.0.0/8' },
    });
    await withServer(app, async (url) => {
      const target = `${url}/api/v1/geo/regions`;
      const clientA = '203.0.113.10';
      for (let index = 0; index < 2; index += 1) {
        const response = await fetch(target, { headers: { 'x-forwarded-for': clientA } });
        expect(response.status).toBe(200);
      }
      const blocked = await fetch(target, { headers: { 'x-forwarded-for': clientA } });
      expectRateLimited(blocked);

      const clientB = await fetch(target, { headers: { 'x-forwarded-for': '203.0.113.20' } });
      expect(clientB.status).toBe(200);

      const chained = await fetch(target, {
        headers: { 'x-forwarded-for': '198.51.100.99, 203.0.113.30' },
      });
      expect(chained.status).toBe(200);
    });
  });
});
