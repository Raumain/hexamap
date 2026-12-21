import { describe, expect, it } from 'bun:test';
import { CIRCLES_ENABLED } from '@hexamap/shared';
import { formatReleaseDate, RELEASE_NOTES_UI } from '../../../apps/web/src/content/release-notes';
import {
  CURRENT_RELEASE_ID,
  currentRelease,
  RELEASES,
  releaseById,
} from '../../../apps/web/src/content/releases';
import {
  clearNewAccountSession,
  isNewAccountSession,
  isReleaseNoteSeen,
  isReleaseNotesBlockedPath,
  markNewAccountSession,
  markReleaseNoteSeen,
  NEW_ACCOUNT_SESSION_KEY,
  RELEASE_NOTES_SEEN_PREFIX,
  type ReleaseNotesStorage,
  releaseNotesSeenKey,
  resetReleaseNoteSeenForTests,
  shouldShowReleaseNotes,
} from '../../../apps/web/src/lib/release-notes';

function memoryStorage(): ReleaseNotesStorage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    key: (index: number) => Array.from(data.keys())[index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
}

const BASE_INPUT = {
  releaseId: CURRENT_RELEASE_ID,
  seen: false,
  authenticated: true,
  isNewAccount: false,
  welcomePending: false,
  now: new Date('2026-12-21T12:00:00Z'),
};

describe('notes de version — contenu', () => {
  it('publie une entrée datée et bornée à quatre points au plus', () => {
    const release = currentRelease();
    expect(release.id).toBe('2026-12-21-p0');
    expect(release.id).toBe(CURRENT_RELEASE_ID);
    expect(release.date).toBe('2026-12-21');
    expect(release.items.length).toBe(4);
    expect(release.items.every((item) => item.title.length > 0 && item.body.length > 0)).toBe(true);
    expect(new Set(release.items.map((item) => item.title)).size).toBe(release.items.length);
    if (!CIRCLES_ENABLED) {
      expect(JSON.stringify(release)).not.toContain('Cercles');
    }
    expect(release.cta?.href).toBe('/atlas');
    expect(RELEASES[0]?.id).toBe(CURRENT_RELEASE_ID);
    expect(RELEASES.some((entry) => entry.id === CURRENT_RELEASE_ID)).toBe(true);
    const previous = releaseById('2026-12-15-p1');
    expect(previous?.title).toBe('Le cabinet s’agrandit et se raconte');
    expect(previous?.items.some((item) => item.title === 'Enchères et fonte des doublons')).toBe(
      true,
    );
    expect(releaseById('2026-12-15-p0')?.title).toBe('Le cabinet récompense vos gestes');
    expect(releaseById('inconnue')).toBeUndefined();
  });

  it('formate une date française longue sans décalage de fuseau', () => {
    expect(formatReleaseDate('2026-12-15')).toBe('15 décembre 2026');
    expect(formatReleaseDate('date-invalide')).toBe('date-invalide');
  });

  it('expose tous les libellés fixes de l’interface', () => {
    expect(RELEASE_NOTES_UI.close.length).toBeGreaterThan(0);
    expect(RELEASE_NOTES_UI.account.title).toBe('Nouveautés');
    expect(RELEASE_NOTES_UI.account.open.length).toBeGreaterThan(0);
    expect(RELEASE_NOTES_UI.account.previousTitle.length).toBeGreaterThan(0);
  });
});

describe('notes de version — visibilité', () => {
  it('refuse un visiteur anonyme', () => {
    expect(shouldShowReleaseNotes({ ...BASE_INPUT, authenticated: false })).toBe(false);
  });

  it('affiche la note à un compte existant authentifié qui ne l’a pas vue', () => {
    expect(shouldShowReleaseNotes(BASE_INPUT)).toBe(true);
  });

  it('refuse un compte neuf', () => {
    expect(shouldShowReleaseNotes({ ...BASE_INPUT, isNewAccount: true })).toBe(false);
  });

  it('refuse tant que le carnet de bienvenue est en attente', () => {
    expect(shouldShowReleaseNotes({ ...BASE_INPUT, welcomePending: true })).toBe(false);
  });

  it('refuse une note déjà vue', () => {
    expect(shouldShowReleaseNotes({ ...BASE_INPUT, seen: true })).toBe(false);
  });

  it('refuse un identifiant de release vide ou une date invalide', () => {
    expect(shouldShowReleaseNotes({ ...BASE_INPUT, releaseId: '  ' })).toBe(false);
    expect(shouldShowReleaseNotes({ ...BASE_INPUT, now: new Date('invalide') })).toBe(false);
  });

  it('bloque les routes de grattage mais pas les salles autorisées', () => {
    expect(isReleaseNotesBlockedPath('/tickets/abc')).toBe(true);
    expect(isReleaseNotesBlockedPath('/tickets/abc/extra')).toBe(true);
    expect(isReleaseNotesBlockedPath('/tickets')).toBe(true);
    expect(isReleaseNotesBlockedPath('/tickets/')).toBe(true);
    expect(isReleaseNotesBlockedPath('/compte')).toBe(false);
    expect(isReleaseNotesBlockedPath('/releve')).toBe(false);
    expect(isReleaseNotesBlockedPath('/')).toBe(false);
  });
});

describe('notes de version — mémorisation par version', () => {
  it('marque une version sans marquer les autres', () => {
    const storage = memoryStorage();
    expect(releaseNotesSeenKey('2026-12-15-p0')).toBe('hexamap.release-notes-seen:2026-12-15-p0');
    expect(releaseNotesSeenKey('2026-12-15-p0')).toBe(`${RELEASE_NOTES_SEEN_PREFIX}2026-12-15-p0`);
    expect(isReleaseNoteSeen('2026-12-15-p0', storage)).toBe(false);

    markReleaseNoteSeen('2026-12-15-p0', storage);
    expect(isReleaseNoteSeen('2026-12-15-p0', storage)).toBe(true);
    expect(isReleaseNoteSeen('2026-11-01-precedente', storage)).toBe(false);

    // Une nouvelle release porte une clé différente : elle est donc non vue.
    const nextReleaseId = '2027-01-01-p1';
    expect(
      shouldShowReleaseNotes({
        ...BASE_INPUT,
        releaseId: nextReleaseId,
        seen: isReleaseNoteSeen(nextReleaseId, storage),
      }),
    ).toBe(true);
  });

  it('réinitialise une version ciblée ou toutes les versions', () => {
    const storage = memoryStorage();
    markReleaseNoteSeen('2026-12-15-p0', storage);
    markReleaseNoteSeen('2026-11-01-precedente', storage);

    resetReleaseNoteSeenForTests('2026-12-15-p0', storage);
    expect(isReleaseNoteSeen('2026-12-15-p0', storage)).toBe(false);
    expect(isReleaseNoteSeen('2026-11-01-precedente', storage)).toBe(true);

    resetReleaseNoteSeenForTests(undefined, storage);
    expect(isReleaseNoteSeen('2026-11-01-precedente', storage)).toBe(false);
  });

  it('isole le marqueur de compte neuf dans le stockage de session', () => {
    const storage = memoryStorage();
    expect(isNewAccountSession(storage)).toBe(false);
    markNewAccountSession(storage);
    expect(storage.getItem(NEW_ACCOUNT_SESSION_KEY)).toBe('1');
    expect(isNewAccountSession(storage)).toBe(true);

    clearNewAccountSession(storage);
    expect(storage.getItem(NEW_ACCOUNT_SESSION_KEY)).toBeNull();
    expect(isNewAccountSession(storage)).toBe(false);

    // Le marqueur est stocké en session : aucune clé locale ne le contient.
    const local = memoryStorage();
    clearNewAccountSession(local);
    expect(isNewAccountSession(local)).toBe(false);
  });
});
