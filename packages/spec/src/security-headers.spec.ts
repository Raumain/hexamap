import { describe, expect, it } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '@hexamap/api/app';

// Le jeu de fixtures `web-dist` reproduit une sortie Vite minimale : racine,
// assets, manifeste et service worker sont servis sans construire le front.
const fixtureDir = fileURLToPath(new URL('../fixtures/web-dist', import.meta.url));
const fixtureApp = createApp({ webDistDir: fixtureDir, serveWeb: true });
const STATS_ORIGIN = 'https://stats.hexamap.fr';
const EXPECTED_HSTS = 'max-age=31536000; includeSubDomains';

const request = (path: string, init?: RequestInit) =>
  fixtureApp.handle(new Request(`http://localhost${path}`, init));

function sha256Base64(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('base64');
}

function parseCsp(header: string): Map<string, string[]> {
  const directives = new Map<string, string[]>();
  for (const part of header.split(';')) {
    const trimmed = part.trim();
    if (trimmed.length === 0) continue;
    const [name, ...sources] = trimmed.split(/\s+/);
    if (name !== undefined) directives.set(name.toLowerCase(), sources);
  }
  return directives;
}

function cspSources(response: Response, directive: string): string[] {
  const header = response.headers.get('content-security-policy');
  expect(header, 'La réponse doit porter une Content-Security-Policy').toBeTruthy();
  return parseCsp(header ?? '').get(directive) ?? [];
}

function extractJsonLd(html: string): string[] {
  const blocks: string[] = [];
  const pattern = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(pattern)) {
    const block = match[1];
    if (block !== undefined) blocks.push(block);
  }
  return blocks;
}

function hashesOf(blocks: readonly string[]): string[] {
  return blocks.map((block) => `'sha256-${sha256Base64(block)}'`);
}

function expectCoreSecurityHeaders(response: Response): void {
  expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  expect(response.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
  expect(response.headers.get('x-frame-options')).toBe('DENY');

  const header = response.headers.get('content-security-policy');
  expect(header, 'La réponse doit porter une Content-Security-Policy').toBeTruthy();
  const directives = parseCsp(header ?? '');

  expect(directives.get('default-src')).toEqual(["'self'"]);
  expect(directives.get('base-uri')).toEqual(["'self'"]);
  expect(directives.get('object-src')).toEqual(["'none'"]);
  expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
  expect(directives.get('form-action')).toEqual(["'self'"]);
  expect(directives.get('font-src')).toEqual(["'self'"]);
  expect(directives.get('manifest-src')).toEqual(["'self'"]);
  expect(directives.get('worker-src')).toEqual(["'self'"]);

  const style = directives.get('style-src') ?? [];
  expect(style).toContain("'self'");
  expect(style).toContain("'unsafe-inline'");
  expect(style).not.toContain("'unsafe-eval'");

  const img = directives.get('img-src') ?? [];
  expect(img).toContain("'self'");
  expect(img).toContain('data:');
  expect(img).toContain('blob:');

  const script = directives.get('script-src') ?? [];
  expect(script).toContain("'self'");
  expect(script).toContain(STATS_ORIGIN);
  expect(script).not.toContain("'unsafe-inline'");
  expect(script).not.toContain("'unsafe-eval'");

  const connect = directives.get('connect-src') ?? [];
  expect(connect).toContain("'self'");
  expect(connect).toContain(STATS_ORIGIN);
}

function expectNoHsts(response: Response): void {
  expect(response.headers.get('strict-transport-security')).toBeNull();
}

function expectHsts(response: Response): void {
  expect(response.headers.get('strict-transport-security')).toBe(EXPECTED_HSTS);
}

function externalSourcesOf(header: string): string[] {
  const external = new Set<string>();
  for (const sources of parseCsp(header).values()) {
    for (const source of sources) {
      const isKeywordOrHash = source.startsWith("'");
      const isInlineScheme = source === 'data:' || source === 'blob:';
      if (!isKeywordOrHash && !isInlineScheme) external.add(source);
    }
  }
  return [...external];
}

describe('B23 — en-têtes de sécurité HTTP', () => {
  it('sert les pages HTML publiques avec une CSP hashes JSON-LD cohérents', async () => {
    const paths = ['/', '/decouverte', '/regions'];

    for (const path of paths) {
      const response = await request(path);
      const body = await response.text();

      expect(response.status, `${path} doit répondre 200`).toBe(200);
      expect(response.headers.get('content-type') ?? '', `${path} doit être du HTML`).toStartWith(
        'text/html',
      );
      expectCoreSecurityHeaders(response);
      expectNoHsts(response);

      const jsonLd = extractJsonLd(body);
      expect(jsonLd.length, `${path} doit servir au moins un JSON-LD`).toBeGreaterThan(0);

      const script = cspSources(response, 'script-src');
      for (const hash of hashesOf(jsonLd)) {
        expect(script, `${path} : hash JSON-LD absent de script-src`).toContain(hash);
      }
    }
  });

  it('remplace le JSON-LD statique d’index.html par le graphe unique injecté', async () => {
    const tmpDir = mkdtempSync(join(tmpdir(), 'hexamap-security-index-'));
    try {
      const staticJsonLd =
        '{"@context":"https://schema.org","@type":"Organization","name":"Fixture"}';
      const html = `<!doctype html><html lang="fr"><head><title>Fixture</title><script type="application/ld+json">${staticJsonLd}</script></head><body><div id="root"></div></body></html>`;
      writeFileSync(join(tmpDir, 'index.html'), html);

      const app = createApp({ webDistDir: tmpDir, serveWeb: true });
      const response = await app.handle(new Request('http://localhost/'));
      const body = await response.text();

      expect(response.status).toBe(200);
      expectCoreSecurityHeaders(response);

      const jsonLd = extractJsonLd(body);
      expect(jsonLd.length, 'Un seul graphe JSON-LD doit être servi').toBe(1);
      expect(body, 'Le JSON-LD statique ne doit plus être présent').not.toContain(staticJsonLd);
      expect(jsonLd).not.toContain(staticJsonLd);
      expect(jsonLd[0]).toContain('"@type":"Organization"');
      expect(jsonLd[0]).toContain('"@type":"WebSite"');

      const script = cspSources(response, 'script-src');
      for (const hash of hashesOf(jsonLd)) {
        expect(script, 'Chaque JSON-LD servi doit être haché dans script-src').toContain(hash);
      }
      expect(script, 'Le hash du JSON-LD statique ne doit plus être servi').not.toContain(
        `'sha256-${sha256Base64(staticJsonLd)}'`,
      );
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('pose les en-têtes sur les assets, le manifeste et le service worker', async () => {
    const asset = await request('/assets/app-fixture.js');
    expect(asset.status).toBe(200);
    expectCoreSecurityHeaders(asset);

    const etag = asset.headers.get('etag');
    expect(etag).toBeTruthy();
    const notModified = await request('/assets/app-fixture.js', {
      headers: { 'if-none-match': etag ?? '' },
    });
    expect(notModified.status).toBe(304);
    expectCoreSecurityHeaders(notModified);

    const manifest = await request('/manifest.webmanifest');
    expect(manifest.status).toBe(200);
    expectCoreSecurityHeaders(manifest);

    const serviceWorker = await request('/sw.js');
    expect(serviceWorker.status).toBe(200);
    expectCoreSecurityHeaders(serviceWorker);

    const compressed = await request('/assets/big-fixture.js', {
      headers: { 'accept-encoding': 'gzip' },
    });
    expect(compressed.status).toBe(200);
    expect(compressed.headers.get('content-encoding')).toBe('gzip');
    expectCoreSecurityHeaders(compressed);
  });

  it('pose les en-têtes sur les blasons : flux, 304, compressé et 404', async () => {
    const blasonsDir = mkdtempSync(join(tmpdir(), 'hexamap-security-blasons-'));
    try {
      writeFileSync(
        join(blasonsDir, 'petit.svg'),
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>',
      );
      // Dépasse COMPRESSION_MIN_BYTES (1024) pour emprunter la branche compressée.
      const grosSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1">${'<path d="M0 0h1v1H0z"/>'.repeat(120)}</svg>`;
      writeFileSync(join(blasonsDir, 'gros.svg'), grosSvg);

      const app = createApp({ serveWeb: false, blasonsDir });
      const get = (path: string, headers?: HeadersInit) =>
        app.handle(new Request(`http://localhost${path}`, { headers }));

      const plain = await get('/blasons/petit.svg');
      expect(plain.status).toBe(200);
      expect(plain.headers.get('content-type')).toBe('image/svg+xml');
      expectCoreSecurityHeaders(plain);

      const etag = plain.headers.get('etag');
      expect(etag).toBeTruthy();
      const notModified = await get('/blasons/petit.svg', { 'if-none-match': etag ?? '' });
      expect(notModified.status).toBe(304);
      expectCoreSecurityHeaders(notModified);

      const compressed = await get('/blasons/gros.svg', { 'accept-encoding': 'gzip' });
      expect(compressed.status).toBe(200);
      expect(compressed.headers.get('content-encoding')).toBe('gzip');
      expectCoreSecurityHeaders(compressed);

      const missing = await get('/blasons/inconnu.svg');
      expect(missing.status).toBe(404);
      expectCoreSecurityHeaders(missing);
    } finally {
      rmSync(blasonsDir, { recursive: true, force: true });
    }
  });

  it('pose les en-têtes sur l’API JSON, les 404 web, robots.txt et Better Auth', async () => {
    const health = await request('/api/v1/health');
    expect(health.status).toBe(200);
    expectCoreSecurityHeaders(health);

    const apiMissing = await request('/api/v1/inexistant');
    expect(apiMissing.status).toBe(404);
    expectCoreSecurityHeaders(apiMissing);

    const assetMissing = await request('/assets/nope.js');
    expect(assetMissing.status).toBe(404);
    expectCoreSecurityHeaders(assetMissing);

    const robots = await request('/robots.txt');
    expectCoreSecurityHeaders(robots);

    const session = await request('/api/auth/get-session');
    expect(session.status).toBe(200);
    expect(session.headers.get('x-robots-tag')).toBe('noindex');
    expectCoreSecurityHeaders(session);
  });

  it('masque /api/docs en production tout en le gardant en dev/test', async () => {
    const productionApp = createApp({ production: true, serveWeb: false });
    for (const path of ['/api/docs', '/api/docs/json']) {
      const response = await productionApp.handle(new Request(`http://localhost${path}`));
      const text = await response.text();

      expect(response.status, `${path} doit être masqué en production`).toBe(404);
      expect(response.headers.get('content-type') ?? '').toContain('application/json');
      expect(response.headers.get('x-robots-tag')).toBe('noindex');
      expectCoreSecurityHeaders(response);
      expect(text.toLowerCase()).not.toContain('<html');
      expect((JSON.parse(text) as { code?: string }).code).toBe('ROUTE_NOT_FOUND');
    }

    const devApp = createApp({ serveWeb: false });
    const docs = await devApp.handle(new Request('http://localhost/api/docs'));
    const docsHtml = await docs.text();
    expect(docs.status).toBe(200);
    expect(docs.headers.get('content-type') ?? '').not.toContain('application/json');
    expect(docsHtml.length).toBeGreaterThan(0);
    expectCoreSecurityHeaders(docs);

    const docsJson = await devApp.handle(new Request('http://localhost/api/docs/json'));
    expect(docsJson.status).toBe(200);
    expect(docsJson.headers.get('content-type') ?? '').toContain('json');
    expectCoreSecurityHeaders(docsJson);
  });

  it('n’émet HSTS qu’en HTTPS ou en production, et n’autorise aucune origine externe hors stats', async () => {
    const devApp = createApp({ serveWeb: false });
    const health = await devApp.handle(new Request('http://localhost/api/v1/health'));
    expectNoHsts(health);

    const forwardedHttps = await devApp.handle(
      new Request('http://localhost/api/v1/health', {
        headers: { 'x-forwarded-proto': 'https' },
      }),
    );
    expectHsts(forwardedHttps);

    const directHttps = await devApp.handle(new Request('https://localhost/api/v1/health'));
    expectHsts(directHttps);

    const productionApp = createApp({ production: true, serveWeb: false });
    const prodHealth = await productionApp.handle(new Request('http://localhost/api/v1/health'));
    expectHsts(prodHealth);

    const page = await request('/');
    const csp = page.headers.get('content-security-policy');
    expect(csp).toBeTruthy();
    expect(externalSourcesOf(csp ?? '')).toEqual([STATS_ORIGIN]);
  });
});
