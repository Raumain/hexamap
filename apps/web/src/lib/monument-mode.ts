import { useCallback, useSyncExternalStore } from 'react';

/**
 * Préférence locale d'affichage d'un monument du Patrimoine : nuit (défaut) ou
 * jour (débloqué par la possession du monument).
 *
 * C'est une préférence cosmétique, jamais de l'état serveur : elle vit dans
 * `localStorage` sous la clé `hexamap.monument-mode`, sous la forme d'un objet
 * JSON `{ [code]: 'day' }`. Un code absent vaut « nuit ». La lecture et
 * l'écriture sont défensives : un stockage refusé ou un JSON corrompu rend la
 * valeur par défaut sans faire échouer l'écran.
 */
export type MonumentMode = 'night' | 'day';

const MONUMENT_MODE_STORAGE_KEY = 'hexamap.monument-mode';
const MONUMENT_MODE_CHANGE_EVENT = 'hexamap:monument-mode';
/** Durée de la transition CSS (420 ms) plus une marge de sécurité. */
const MONUMENT_SWITCHING_MS = 480;
let monumentSwitchingTimer: number | null = null;

/**
 * Marque la bascule jour/nuit sur `<html>` pendant ~480 ms : la feuille de
 * style y suspend le mélange plein écran du grain. Une bascule qui enchaîne
 * annule le minuteur précédent pour ne pas lever le marqueur trop tôt.
 */
function markMonumentSwitching(): void {
  const root = document.documentElement;
  root.dataset.monumentSwitching = 'true';
  if (monumentSwitchingTimer !== null) window.clearTimeout(monumentSwitchingTimer);
  monumentSwitchingTimer = window.setTimeout(() => {
    delete root.dataset.monumentSwitching;
    monumentSwitchingTimer = null;
  }, MONUMENT_SWITCHING_MS);
}

type ModeMap = Record<string, 'day'>;

function parseModeMap(raw: string | null): ModeMap {
  const map = Object.create(null) as ModeMap;
  if (!raw) return map;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return map;
    for (const [code, value] of Object.entries(parsed)) {
      if (code.length > 0 && value === 'day') map[code] = 'day';
    }
    return map;
  } catch {
    return map;
  }
}

function readModeMap(): ModeMap {
  if (typeof window === 'undefined') return Object.create(null) as ModeMap;
  try {
    return parseModeMap(window.localStorage.getItem(MONUMENT_MODE_STORAGE_KEY));
  } catch {
    return Object.create(null) as ModeMap;
  }
}

function readMonumentMode(code: string | null | undefined): MonumentMode {
  if (!code) return 'night';
  return readModeMap()[code] === 'day' ? 'day' : 'night';
}

function writeMonumentMode(code: string, mode: MonumentMode): void {
  if (typeof window === 'undefined') return;
  const map = readModeMap();
  if (mode === 'day') map[code] = 'day';
  else delete map[code];
  try {
    window.localStorage.setItem(MONUMENT_MODE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Stockage indisponible : la préférence ne survit pas à la visite.
  }
  window.dispatchEvent(new Event(MONUMENT_MODE_CHANGE_EVENT));
  markMonumentSwitching();
}

function subscribeMonumentMode(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === MONUMENT_MODE_STORAGE_KEY) onStoreChange();
  };
  window.addEventListener(MONUMENT_MODE_CHANGE_EVENT, onStoreChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(MONUMENT_MODE_CHANGE_EVENT, onStoreChange);
    window.removeEventListener('storage', onStorage);
  };
}

function serverSnapshot(): MonumentMode {
  return 'night';
}

/**
 * Mode courant d'un monument, synchronisé entre toutes les instances (grille,
 * dialogue, fiche, collection) via `useSyncExternalStore`. Un monument non
 * débloqué reste toujours en nuit et toute écriture est ignorée.
 */
export function useMonumentMode(
  code: string | null | undefined,
  unlocked: boolean,
): { mode: MonumentMode; setMode: (mode: MonumentMode) => void } {
  const getSnapshot = useCallback(
    (): MonumentMode => (unlocked && code ? readMonumentMode(code) : 'night'),
    [code, unlocked],
  );
  const mode = useSyncExternalStore(subscribeMonumentMode, getSnapshot, serverSnapshot);
  const setMode = useCallback(
    (next: MonumentMode) => {
      if (!unlocked || !code) return;
      if (readMonumentMode(code) === next) return;
      writeMonumentMode(code, next);
    },
    [code, unlocked],
  );
  return { mode, setMode };
}
