/**
 * Préférences locales du joueur, gardées dans le navigateur.
 *
 * Ce sont des préférences d'affichage, jamais de l'état serveur : rien ici ne
 * décrit ce que le serveur sait du compte, aucun appel réseau ne les transporte,
 * et le service worker n'a rien à en mettre en cache — une préférence n'est pas
 * une réponse HTTP, elle n'entre donc dans aucun de ses itinéraires.
 *
 * Le stockage est lu et écrit de façon défensive : un navigateur qui refuse
 * `localStorage` (navigation privée de Safari, quota épuisé) rend la valeur par
 * défaut au lieu de faire échouer l'écran.
 */
import {
  LEGACY_SCRATCH_SOUND_KEY,
  REVEAL_SOUND_STORAGE_KEY,
  resolveSoundPreference,
  SOUND_PREFERENCE_KEY,
} from '@hexamap/shared';

/** Surface minimale du stockage local, remplaçable dans les tests. */
export interface PreferenceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Accès défensif à `localStorage` ; `null` hors navigateur ou refusé. */
function defaultStorage(): PreferenceStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Lit la préférence « Retours sonores », migre silencieusement les deux
 * anciennes clés vers la clé unifiée, et ne touche à rien quand aucune clé
 * n'existe. Une lecture impossible rend `false` (silence par défaut).
 */
export function readSoundPreference(storage: PreferenceStorage | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    const unified = storage.getItem(SOUND_PREFERENCE_KEY);
    const scratch = storage.getItem(LEGACY_SCRATCH_SOUND_KEY);
    const reveal = storage.getItem(REVEAL_SOUND_STORAGE_KEY);
    const { enabled, migrate } = resolveSoundPreference({ unified, scratch, reveal });
    if (migrate) {
      try {
        storage.setItem(SOUND_PREFERENCE_KEY, enabled ? 'true' : 'false');
        storage.removeItem(LEGACY_SCRATCH_SOUND_KEY);
        storage.removeItem(REVEAL_SOUND_STORAGE_KEY);
      } catch {
        // Une écriture refusée n'invalide pas la lecture qui vient d'aboutir.
      }
    }
    return enabled;
  } catch {
    return false;
  }
}

/** Écrit la clé unifiée et efface les deux anciennes clés, sans jamais lever. */
export function writeSoundPreference(
  value: boolean,
  storage: PreferenceStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(SOUND_PREFERENCE_KEY, value ? 'true' : 'false');
    storage.removeItem(LEGACY_SCRATCH_SOUND_KEY);
    storage.removeItem(REVEAL_SOUND_STORAGE_KEY);
  } catch {
    // Stockage indisponible : la préférence ne survit pas à la visite.
  }
}
