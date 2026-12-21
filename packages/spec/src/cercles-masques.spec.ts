import { describe, expect, it } from 'bun:test';
import path from 'node:path';
import {
  CIRCLES_ENABLED,
  isClientRoute,
  isNotificationKind,
  NOTIFICATION_FAMILIES,
  NOTIFICATION_FAMILY,
  NOTIFICATION_KINDS,
  seoPageForPath,
} from '@hexamap/shared';
import { SECONDARY_NAV } from '../../../apps/web/src/components/layout/nav-items';
import { GUICHIET } from '../../../apps/web/src/content/guichet';
import { RELEASES } from '../../../apps/web/src/content/releases';
import { RULES_HOME } from '../../../apps/web/src/content/rules';

// E43 — Les Cercles masqués par un feature flag désactivé par défaut, sans
// toucher à l'API, aux services, aux tables, aux migrations ni à l'écran.
// La réponse serveur 404/noindex de `/cercles` est couverte par `static.spec.ts` ;
// le `beforeLoad` de la route et les liens réels du Guichet sont vérifiés dans
// `cercles-masques.dom.spec.ts` et `guichet-notifications.dom.spec.ts`.

const repoRoot = path.resolve(import.meta.dir, '..', '..', '..');

function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') {
    out.push(value);
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
    return out;
  }
  if (typeof value === 'object' && value !== null) {
    for (const item of Object.values(value)) collectStrings(item, out);
  }
  return out;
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

  it('n’expose aucun avis ni famille de notifications lié aux Cercles', () => {
    const families: readonly string[] = NOTIFICATION_FAMILIES;
    expect(families).not.toContain('CIRCLE');
    for (const kind of NOTIFICATION_KINDS) {
      expect(isNotificationKind(kind)).toBe(true);
      expect(families).toContain(NOTIFICATION_FAMILY[kind]);
      expect(kind.startsWith('CIRCLE')).toBe(false);
    }
  });

  it('ne trouve aucun lien /cercles dans les copies exposées du Guichet', () => {
    const guichetStrings = collectStrings(GUICHIET);
    expect(guichetStrings.some((value) => value.includes('/cercles'))).toBe(false);
  });

  it('conserve l’API, le service, la migration et l’écran', async () => {
    const migration = await import('../../db/migrations/0039_circles');
    expect(typeof migration.up).toBe('function');
    expect(typeof migration.down).toBe('function');

    for (const relative of [
      'apps/api/src/routes/circles.ts',
      'apps/api/src/services/circles.ts',
      'packages/db/migrations/0039_circles.ts',
      'apps/web/src/routes/cercles.tsx',
      'apps/web/src/lib/cercles.ts',
      'apps/web/src/content/cercles.ts',
    ]) {
      expect(await Bun.file(path.join(repoRoot, relative)).exists(), relative).toBe(true);
    }
  });
});
