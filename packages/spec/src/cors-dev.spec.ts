import { describe, expect, it } from 'bun:test';
import { createApp } from '@hexamap/api/app';
import {
  DEV_ORIGIN_PATTERNS,
  devOriginPatterns,
  isOriginAllowed,
  matchesOriginPattern,
  parseOriginPatterns,
  trustedOriginsForEnv,
} from '@hexamap/api/lib/origins';

function requestHealth(app: ReturnType<typeof createApp>, origin?: string) {
  const headers = origin === undefined ? undefined : { origin };
  return app.handle(new Request('http://localhost/api/v1/health', { headers }));
}

function preflight(app: ReturnType<typeof createApp>, origin: string) {
  return app.handle(
    new Request('http://localhost/api/v1/health', {
      method: 'OPTIONS',
      headers: {
        origin,
        'access-control-request-method': 'GET',
      },
    }),
  );
}

describe('CORS de développement — origines explicites', () => {
  it('reflète les origines locales et LAN autorisées avec credentials', async () => {
    const app = createApp({ serveWeb: false });
    for (const origin of ['http://localhost:5174', 'http://192.168.1.30:5174']) {
      const response = await requestHealth(app, origin);
      expect(response.headers.get('access-control-allow-origin')).toBe(origin);
      expect(response.headers.get('access-control-allow-credentials')).toBe('true');
    }
  });

  it('refuse une origine inconnue, un port LAN non prévu ou l’absence d’Origin', async () => {
    const app = createApp({ serveWeb: false });
    for (const origin of [
      'https://evil.example',
      'http://192.168.1.30:9999',
      'http://localhost:9999',
      'http://192.168.evil.com:5174',
    ]) {
      const response = await requestHealth(app, origin);
      expect(response.headers.get('access-control-allow-origin')).toBeNull();
    }
    const noOrigin = await requestHealth(app);
    expect(noOrigin.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('répond au preflight uniquement pour une origine autorisée', async () => {
    const app = createApp({ serveWeb: false });
    const allowed = await preflight(app, 'http://localhost:5174');
    expect(allowed.headers.get('access-control-allow-origin')).toBe('http://localhost:5174');
    expect(allowed.headers.get('access-control-allow-credentials')).toBe('true');

    const refused = await preflight(app, 'https://evil.example');
    expect(refused.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('applique les origines exactes et les motifs wildcard configurés en dev', async () => {
    const app = createApp({
      serveWeb: false,
      corsOrigins: ['https://exact.example', 'http://192.168.*.*:6000'],
    });

    const exact = await requestHealth(app, 'https://exact.example');
    expect(exact.headers.get('access-control-allow-origin')).toBe('https://exact.example');

    const wildcard = await requestHealth(app, 'http://192.168.44.7:6000');
    expect(wildcard.headers.get('access-control-allow-origin')).toBe('http://192.168.44.7:6000');

    const refused = await requestHealth(app, 'http://192.168.44.7:6001');
    expect(refused.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('CORS de production — liste blanche exacte uniquement', () => {
  it('accepte l’origine exacte et refuse wildcard, origine inconnue et motifs de dev', async () => {
    const app = createApp({
      production: true,
      serveWeb: false,
      corsOrigins: ['https://hexamap.test', 'http://192.168.*.*:5174'],
    });

    const allowed = await requestHealth(app, 'https://hexamap.test');
    expect(allowed.headers.get('access-control-allow-origin')).toBe('https://hexamap.test');
    expect(allowed.headers.get('access-control-allow-credentials')).toBe('true');

    for (const origin of [
      'http://192.168.1.30:5174',
      'https://evil.example',
      'http://localhost:5174',
    ]) {
      const refused = await requestHealth(app, origin);
      expect(refused.headers.get('access-control-allow-origin')).toBeNull();
    }
  });
});

describe('Politique d’origines partagée', () => {
  it('désactive les motifs de dev en production', () => {
    expect(devOriginPatterns('production')).toEqual([]);
    expect(devOriginPatterns('development')).toEqual([...DEV_ORIGIN_PATTERNS]);
  });

  it('conserve les wildcards sans appeler new URL et normalise les origines exactes', () => {
    expect(parseOriginPatterns(' https://Hexamap.Test/path , http://192.168.*.*:5174 ')).toEqual([
      'https://hexamap.test',
      'http://192.168.*.*:5174',
    ]);
  });

  it('normalise TRUSTED_ORIGINS et retire les wildcards en production', () => {
    const raw = ' https://Exact.Example/path , http://192.168.*.*:5174 ';
    expect(trustedOriginsForEnv(raw, 'production')).toEqual(['https://exact.example']);
    expect(trustedOriginsForEnv(raw, 'development')).toEqual([
      'https://exact.example',
      'http://192.168.*.*:5174',
    ]);
  });

  it('matche les wildcards sans traversée de point', () => {
    expect(matchesOriginPattern('http://192.168.1.30:5174', 'http://192.168.*.*:5174')).toBe(true);
    expect(matchesOriginPattern('http://192.168.1.30.40:5174', 'http://192.168.*.*:5174')).toBe(
      false,
    );
    expect(matchesOriginPattern('http://192.168.1.30:5174', 'http://192.168.*:5174')).toBe(false);
    expect(matchesOriginPattern('http://192.168.1/30:5174', 'http://192.168.*:5174')).toBe(false);
    expect(matchesOriginPattern('http://192.168.evil.com:5174', 'http://192.168.*.*:5174')).toBe(
      false,
    );
    expect(matchesOriginPattern('http://10.www.evil.com:5174', 'http://10.*.*.*:5174')).toBe(false);
    expect(matchesOriginPattern('http://172.16.attacker.co:5174', 'http://172.*.*.*:5174')).toBe(
      false,
    );
    expect(matchesOriginPattern('https://a.example.com', 'https://*.example.com')).toBe(true);
    expect(matchesOriginPattern('https://a.b.example.com', 'https://*.example.com')).toBe(false);

    expect(isOriginAllowed('https://exact.example', new Set(['https://exact.example']), [])).toBe(
      true,
    );
    expect(isOriginAllowed('http://10.0.0.2:5174', new Set(), DEV_ORIGIN_PATTERNS)).toBe(true);
    expect(isOriginAllowed('https://evil.example', new Set(), DEV_ORIGIN_PATTERNS)).toBe(false);
  });
});
