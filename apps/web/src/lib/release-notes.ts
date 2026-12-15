import { RELEASES } from '../content/releases';

/**
 * Visibilité et mémorisation des notes de version.
 *
 * La clé localStorage est versionnée par identifiant de release : une nouvelle
 * note réapparaît même si la précédente a été lue. Le marqueur de compte neuf
 * vit en sessionStorage : il disparaît avec l’onglet et n’est jamais capturé
 * par un `storageState` Playwright.
 */

export const RELEASE_NOTES_SEEN_PREFIX = 'hexamap.release-notes-seen:';
export const NEW_ACCOUNT_SESSION_KEY = 'hexamap.new-account';

/** Sous-ensemble minimal de `Storage`, injectable dans les tests. */
export interface ReleaseNotesStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  readonly length?: number;
  key?(index: number): string | null;
}

function isStorageLike(value: unknown): value is ReleaseNotesStorage {
  if (typeof value !== 'object' || value === null) return false;
  return (
    typeof Reflect.get(value, 'getItem') === 'function' &&
    typeof Reflect.get(value, 'setItem') === 'function' &&
    typeof Reflect.get(value, 'removeItem') === 'function'
  );
}

function globalStorage(kind: 'localStorage' | 'sessionStorage'): ReleaseNotesStorage | null {
  try {
    const candidate: unknown = Reflect.get(globalThis, kind);
    return isStorageLike(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

function defaultLocalStorage(): ReleaseNotesStorage | null {
  return globalStorage('localStorage');
}

function defaultSessionStorage(): ReleaseNotesStorage | null {
  return globalStorage('sessionStorage');
}

export function releaseNotesSeenKey(releaseId: string): string {
  return `${RELEASE_NOTES_SEEN_PREFIX}${releaseId}`;
}

export function isReleaseNoteSeen(releaseId: string, storage?: ReleaseNotesStorage): boolean {
  if (releaseId.trim().length === 0) return false;
  const target = storage ?? defaultLocalStorage();
  if (!target) return false;
  try {
    return target.getItem(releaseNotesSeenKey(releaseId)) === '1';
  } catch {
    return false;
  }
}

export function markReleaseNoteSeen(releaseId: string, storage?: ReleaseNotesStorage): void {
  if (releaseId.trim().length === 0) return;
  const target = storage ?? defaultLocalStorage();
  if (!target) return;
  try {
    target.setItem(releaseNotesSeenKey(releaseId), '1');
  } catch {
    // Stockage indisponible (navigation privée verrouillée) : la modale se
    // ferme quand même pour ce montage.
  }
}

function storedSeenKeys(target: ReleaseNotesStorage): string[] {
  if (typeof target.length === 'number' && typeof target.key === 'function') {
    const keys: string[] = [];
    for (let index = 0; index < target.length; index += 1) {
      const key = target.key(index);
      if (key?.startsWith(RELEASE_NOTES_SEEN_PREFIX)) keys.push(key);
    }
    return keys;
  }
  return RELEASES.map((release) => releaseNotesSeenKey(release.id));
}

export function resetReleaseNoteSeenForTests(
  releaseId?: string,
  storage?: ReleaseNotesStorage,
): void {
  const target = storage ?? defaultLocalStorage();
  if (!target) return;
  try {
    if (releaseId !== undefined) {
      if (releaseId.trim().length > 0) target.removeItem(releaseNotesSeenKey(releaseId));
      return;
    }
    for (const key of storedSeenKeys(target)) {
      target.removeItem(key);
    }
  } catch {
    // Rien à nettoyer si le stockage refuse la lecture.
  }
}

/** Marque l’onglet courant comme issu d’une inscription neuve. */
export function markNewAccountSession(storage?: ReleaseNotesStorage): void {
  const target = storage ?? defaultSessionStorage();
  if (!target) return;
  try {
    target.setItem(NEW_ACCOUNT_SESSION_KEY, '1');
  } catch {
    // Stockage de session indisponible : la modale de bienvenue reste le
    // garde-fou prioritaire.
  }
}

export function isNewAccountSession(storage?: ReleaseNotesStorage): boolean {
  const target = storage ?? defaultSessionStorage();
  if (!target) return false;
  try {
    return target.getItem(NEW_ACCOUNT_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

/** Efface le marqueur : un autre compte du même onglet n’hérite pas du statut. */
export function clearNewAccountSession(storage?: ReleaseNotesStorage): void {
  const target = storage ?? defaultSessionStorage();
  if (!target) return;
  try {
    target.removeItem(NEW_ACCOUNT_SESSION_KEY);
  } catch {
    // Stockage de session indisponible : rien à nettoyer.
  }
}

export interface ReleaseNotesVisibilityInput {
  releaseId: string;
  seen: boolean;
  authenticated: boolean;
  isNewAccount: boolean;
  welcomePending: boolean;
  now?: Date;
}

/**
 * Décide l’ouverture automatique. Fonction pure : le temps est injectable et
 * le stockage est lu par l’appelant.
 */
export function shouldShowReleaseNotes({
  releaseId,
  seen,
  authenticated,
  isNewAccount,
  welcomePending,
  now = new Date(),
}: ReleaseNotesVisibilityInput): boolean {
  if (!authenticated) return false;
  if (releaseId.trim().length === 0) return false;
  if (seen) return false;
  if (isNewAccount) return false;
  if (welcomePending) return false;
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) return false;
  return true;
}

/**
 * Le Canvas de grattage d’un ticket (et la liste des tickets) garde le devant :
 * les notes de version attendront une route autorisée.
 */
export function isReleaseNotesBlockedPath(pathname: string): boolean {
  if (pathname.length === 0) return false;
  const path = pathname.split('?')[0] ?? pathname;
  return path === '/tickets' || path.startsWith('/tickets/');
}
