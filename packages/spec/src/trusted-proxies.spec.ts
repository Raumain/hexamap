import { describe, expect, it } from 'bun:test';
import { parseEnv } from '@hexamap/api/env';

// Environnement de production minimal valide : chaque cas ne fait varier que
// `TRUSTED_PROXIES` (ou `NODE_ENV`). Aucune base n'est requise.
const productionEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgres://hexamap:hexamap@localhost:5432/hexamap',
  APP_URL: 'https://hexamap.test',
  BETTER_AUTH_URL: 'https://hexamap.test',
  BETTER_AUTH_SECRET: 'secret-de-spec-trusted-proxies-0123456789abcdef',
  FRONTEND_URL: 'https://hexamap.test',
  TRUSTED_PROXIES: '172.18.0.0/16',
};

interface IssueLike {
  path: PropertyKey[];
  message: string;
}

function issuesOf(input: NodeJS.ProcessEnv): IssueLike[] {
  try {
    parseEnv(input);
  } catch (error) {
    const issues = (error as { issues?: unknown }).issues;
    if (Array.isArray(issues)) return issues as IssueLike[];
    throw error;
  }
  throw new Error('le schéma aurait dû refuser cet environnement');
}

function trustedProxiesIssue(input: NodeJS.ProcessEnv): IssueLike {
  const issue = issuesOf(input).find((candidate) =>
    candidate.path.some((segment) => segment === 'TRUSTED_PROXIES'),
  );
  if (!issue) throw new Error('aucune issue sur TRUSTED_PROXIES');
  return issue;
}

describe('Schéma d’environnement — TRUSTED_PROXIES en production', () => {
  it('refuse TRUSTED_PROXIES vide en production', () => {
    const issue = trustedProxiesIssue({ ...productionEnv, TRUSTED_PROXIES: '' });
    expect(issue.message).toContain('obligatoire en production');
  });

  it('refuse TRUSTED_PROXIES composé uniquement d’espaces en production', () => {
    const issue = trustedProxiesIssue({ ...productionEnv, TRUSTED_PROXIES: '   ' });
    expect(issue.message).toContain('obligatoire en production');
  });

  it('refuse une entrée invalide en production', () => {
    const issue = trustedProxiesIssue({ ...productionEnv, TRUSTED_PROXIES: 'pas-une-ip' });
    expect(issue.message).toContain('invalide');
  });

  it('refuse une liste dont une seule entrée est invalide en production', () => {
    const issue = trustedProxiesIssue({
      ...productionEnv,
      TRUSTED_PROXIES: '172.18.0.0/16,pas-une-ip',
    });
    expect(issue.message).toContain('invalide');
  });

  it('refuse TRUSTED_PROXIES absent en production', () => {
    const { TRUSTED_PROXIES: _absent, ...withoutProxies } = productionEnv;
    const issue = trustedProxiesIssue(withoutProxies);
    expect(issue.message).toContain('obligatoire en production');
  });

  it('refuse TRUSTED_PROXIES composé uniquement de virgules en production', () => {
    for (const value of [',', ' , ', ' , , ']) {
      const issue = trustedProxiesIssue({ ...productionEnv, TRUSTED_PROXIES: value });
      expect(issue.message).toContain('obligatoire en production');
    }
  });

  it('refuse un préfixe /0 en production', () => {
    for (const value of ['0.0.0.0/0', '::/0']) {
      const issue = trustedProxiesIssue({ ...productionEnv, TRUSTED_PROXIES: value });
      expect(issue.message).toContain('/0');
    }
  });

  it('refuse une adresse entre crochets en production', () => {
    const issue = trustedProxiesIssue({ ...productionEnv, TRUSTED_PROXIES: '[::1]' });
    expect(issue.message).toContain('invalide');
  });

  it('refuse une zone IPv6 en production', () => {
    const issue = trustedProxiesIssue({ ...productionEnv, TRUSTED_PROXIES: 'fe80::1%eth0' });
    expect(issue.message).toContain('invalide');
  });

  it('refuse un mélange associant une entrée valide à un préfixe /0 en production', () => {
    const issue = trustedProxiesIssue({
      ...productionEnv,
      TRUSTED_PROXIES: '172.18.0.0/16,0.0.0.0/0',
    });
    expect(issue.message).toContain('/0');
  });

  it('accepte une entrée IPv6 valide en production', () => {
    const parsed = parseEnv({
      ...productionEnv,
      TRUSTED_PROXIES: '::1, 2001:db8::/32',
    });
    expect(parsed.TRUSTED_PROXIES).toBe('::1, 2001:db8::/32');
  });

  it('accepte une liste valide en production', () => {
    const parsed = parseEnv({
      ...productionEnv,
      TRUSTED_PROXIES: '172.18.0.0/16, 10.0.0.5',
    });
    expect(parsed.TRUSTED_PROXIES).toBe('172.18.0.0/16, 10.0.0.5');
  });

  it('accepte TRUSTED_PROXIES vide en NODE_ENV=test', () => {
    const parsed = parseEnv({
      ...productionEnv,
      NODE_ENV: 'test',
      TRUSTED_PROXIES: '',
    });
    expect(parsed.TRUSTED_PROXIES).toBe('');
  });

  it('accepte TRUSTED_PROXIES vide en NODE_ENV=development', () => {
    const parsed = parseEnv({
      ...productionEnv,
      NODE_ENV: 'development',
      TRUSTED_PROXIES: '',
    });
    expect(parsed.TRUSTED_PROXIES).toBe('');
  });
});
