import { hapticFeedbackMode, hasVibrationApi } from './scratch-cell-state';

/** Fenêtre minimale entre deux retours haptiques pendant un trait continu. */
export const HAPTIC_INTERVAL_MS = 120;

export function pulserLeBadgeHaptique(badge: HTMLSpanElement | null): void {
  if (!badge) return;
  try {
    badge.classList.remove('scratch-haptic-pulse');
    void badge.offsetWidth;
    badge.classList.add('scratch-haptic-pulse');
  } catch {
    // Le repli visuel ne bloque jamais le grattage.
  }
}

/** Déclenche le retour haptique ou son repli visuel ; rend le nouvel instant. */
export function declencherRetourHaptique(options: {
  now: number;
  lastHaptic: number;
  badge: HTMLSpanElement | null;
  reducedMotion: boolean;
}): number | null {
  if (options.now - options.lastHaptic < HAPTIC_INTERVAL_MS) return null;
  const mode = hapticFeedbackMode({
    hasVibration: hasVibrationApi(),
    reducedMotion: options.reducedMotion,
  });
  if (mode === 'vibrate') {
    try {
      navigator.vibrate(8);
    } catch {
      // La vibration est un ornement : elle ne bloque jamais le geste.
    }
  } else if (mode === 'visual') {
    pulserLeBadgeHaptique(options.badge);
  }
  return options.now;
}
