import { type Rarity, REVEAL_SOUND_STORAGE_KEY, shouldPlayRevealSound } from '@hexamap/shared';
import { useEffect, useState } from 'react';
import { isRevealSoundEnabled, revealTone, subscribeRevealSoundPreference } from './scratch-audio';

/**
 * Retour de révélation : la préférence sonore et le mouvement réduit sont lus
 * une fois, puis suivis par des écouteurs propres. Aucun son n'est joué au
 * chargement : `playRevealFeedback` n'est appelé qu'après le geste de grattage.
 */

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

type ReducedMotionListener = (reduced: boolean) => void;

let initialized = false;
let soundPreference = false;
let reducedMotion = false;
let mediaQuery: MediaQueryList | null = null;
let mediaChange: ((event: MediaQueryListEvent) => void) | null = null;
let storageChange: ((event: StorageEvent) => void) | null = null;
const reducedListeners = new Set<ReducedMotionListener>();

function notifyReducedMotion(): void {
  for (const listener of reducedListeners) {
    try {
      listener(reducedMotion);
    } catch {
      // Un abonné fautif ne bloque pas les autres.
    }
  }
}

/** Installe les écouteurs de préférence et de `matchMedia`, au plus une fois. */
function ensureRevealFeedbackListeners(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  soundPreference = isRevealSoundEnabled();
  subscribeRevealSoundPreference(() => {
    soundPreference = isRevealSoundEnabled();
  });

  if (typeof window.matchMedia === 'function') {
    mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    reducedMotion = mediaQuery.matches;
    mediaChange = (event) => {
      reducedMotion = event.matches;
      notifyReducedMotion();
    };
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', mediaChange);
    }
  }

  storageChange = (event) => {
    if (event.key !== REVEAL_SOUND_STORAGE_KEY && event.key !== null) return;
    soundPreference = isRevealSoundEnabled();
  };
  window.addEventListener('storage', storageChange);
}

function prefersReducedRevealMotion(): boolean {
  ensureRevealFeedbackListeners();
  if (mediaQuery) {
    reducedMotion = mediaQuery.matches;
  }
  return reducedMotion;
}

/**
 * Joue le ton court de la révélation si — et seulement si — la préférence est
 * active et que le mouvement n'est pas réduit. Retourne vrai si un son est parti.
 */
export function playRevealFeedback(rarity: Rarity): boolean {
  if (typeof window === 'undefined') return false;
  ensureRevealFeedbackListeners();
  const reduced = prefersReducedRevealMotion();
  soundPreference = isRevealSoundEnabled();
  if (!shouldPlayRevealSound(soundPreference, reduced)) return false;
  revealTone(rarity);
  return true;
}

export function useRevealReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => prefersReducedRevealMotion());

  useEffect(() => {
    ensureRevealFeedbackListeners();
    setReduced(prefersReducedRevealMotion());
    const listener: ReducedMotionListener = (next) => setReduced(next);
    reducedListeners.add(listener);
    return () => {
      reducedListeners.delete(listener);
    };
  }, []);

  return reduced;
}
