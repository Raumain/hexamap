import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  CIRCLES_ENABLED,
  isClientRoute,
  NOTIFICATION_KINDS,
  seoPageForPath,
} from '@hexamap/shared';
import { SECONDARY_NAV } from '../../../apps/web/src/components/layout/nav-items';
import { RELEASES } from '../../../apps/web/src/content/releases';
import { RULES_HOME } from '../../../apps/web/src/content/rules';

// E43 — Les Cercles masqués par un feature flag désactivé par défaut, sans
// toucher à l'API, aux services, aux tables, aux migrations ni à l'écran.

const repoRoot = path.resolve(import.meta.dir, '..', '..', '..');
const webSrc = path.join(repoRoot, 'apps/web/src');

function readWebFile(relativePath: string): string {
  return readFileSync(path.join(webSrc, relativePath), 'utf8');
}

function readRepoFile(relativePath: string): string {
  return readFileSync(path.join(repoRoot, relativePath), 'utf8');
}

describe('E43 — Les Cercles masqués (fonctionnalité conservée)', () => {
  it('désactive le commutateur par défaut', () => {
    expect(CIRCLES_ENABLED).toBe(false);
  });

  it('retire Les Cercles de la navigation, des règles, des notes et des tables SEO/clientes', () => {
    expect(SECONDARY_NAV.some((item) => item.to === '/cercles')).toBe(CIRCLES_ENABLED);
    expect(RULES_HOME.cards.some((card) => card.key === 'cercles')).toBe(CIRCLES_ENABLED);
    expect(isClientRoute('/cercles')).toBe(CIRCLES_ENABLED);
    expect(seoPageForPath('/cercles') !== null).toBe(CIRCLES_ENABLED);

    const releaseText = JSON.stringify(RELEASES);
    if (CIRCLES_ENABLED) {
      expect(releaseText).toContain('Les Cercles');
    } else {
      expect(releaseText).not.toContain('Cercles');
    }
  });

  it('garde la route derrière le commutateur', () => {
    const route = readWebFile('routes/cercles.tsx');

    expect(route).toContain('if (!CIRCLES_ENABLED) throw notFound();');
    expect(route).toContain('component: CerclesPage');
  });

  it('ne renvoie aucun lien mort depuis le Guichet ou les notifications', () => {
    expect(readWebFile('content/guichet.ts')).not.toContain('/cercles');
    expect(readWebFile('routes/guichet.tsx')).not.toContain('/cercles');
    expect(NOTIFICATION_KINDS.filter((kind) => kind.includes('CIRCLE'))).toEqual([]);
  });

  it('conserve l’API, le service, les tables, la migration et l’écran', () => {
    expect(readRepoFile('apps/api/src/app.ts')).toContain('.use(circleRoutes)');
    for (const relative of [
      'apps/api/src/routes/circles.ts',
      'apps/api/src/services/circles.ts',
      'packages/db/migrations/0039_circles.ts',
      'apps/web/src/routes/cercles.tsx',
      'apps/web/src/lib/cercles.ts',
      'apps/web/src/content/cercles.ts',
    ]) {
      expect(readRepoFile(relative).trim().length, relative).toBeGreaterThan(0);
    }
  });
});
