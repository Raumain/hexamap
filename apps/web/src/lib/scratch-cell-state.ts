export const SCRATCH_DISSOLVE_MS = 220;

export type CellResetSignals = Readonly<Record<number, number>>;

/** Un compteur par case : chaque échec de grattage redemande un réarmement. */
export function incrementCellResetSignal(
  signals: CellResetSignals,
  cellIndex: number,
): CellResetSignals {
  return {
    ...signals,
    [cellIndex]: (signals[cellIndex] ?? 0) + 1,
  };
}

export interface ScratchSurfaceTarget {
  style: {
    transition: string;
    opacity: string;
  };
  readonly offsetWidth: number;
}

export interface RearmSurfaceOptions {
  animate: boolean;
  reducedMotion: boolean;
}

/**
 * Réaffiche la surface d'une case réarmée. Sans animation ou sous mouvement
 * réduit, les styles sont simplement remis à zéro : aucun fondu n'est imposé.
 */
export function rearmerLaCase(
  canvas: ScratchSurfaceTarget,
  debrisCanvas: ScratchSurfaceTarget | null,
  options: RearmSurfaceOptions,
): void {
  canvas.style.transition = '';
  canvas.style.opacity = '';
  if (debrisCanvas) {
    debrisCanvas.style.transition = '';
    debrisCanvas.style.opacity = '';
  }
  if (!options.animate || options.reducedMotion) return;
  canvas.style.transition = 'none';
  canvas.style.opacity = '0';
  if (debrisCanvas) {
    debrisCanvas.style.transition = 'none';
    debrisCanvas.style.opacity = '0';
  }
  // Force un premier rendu à opacité nulle avant de relancer le fondu.
  void canvas.offsetWidth;
  const transition = `opacity ${SCRATCH_DISSOLVE_MS}ms ease-out`;
  canvas.style.transition = transition;
  canvas.style.opacity = '1';
  if (debrisCanvas) {
    debrisCanvas.style.transition = transition;
    debrisCanvas.style.opacity = '1';
  }
}

/** Mode de retour haptique d'une case : vibration, repli visuel ou silence. */
export type HapticFeedbackMode = 'vibrate' | 'visual' | 'none';

/**
 * Choisit le retour au premier trait : sous mouvement réduit, on ne produit
 * rien ; sinon la vibration prime quand l'API existe, et le repli visuel
 * s'affiche à défaut.
 */
export function hapticFeedbackMode(options: {
  hasVibration: boolean;
  reducedMotion: boolean;
}): HapticFeedbackMode {
  if (options.reducedMotion) return 'none';
  if (options.hasVibration) return 'vibrate';
  return 'visual';
}

/** Détecte `navigator.vibrate` sans supposer que la propriété existe. */
export function hasVibrationApi(
  nav: { vibrate?: unknown } | undefined = typeof navigator === 'undefined' ? undefined : navigator,
): boolean {
  return typeof nav?.vibrate === 'function';
}

export type ScratchKeyAction = 'none' | 'reveal' | 'reset-and-reveal';

/** Entrée et Espace suivent le pointeur : réarmer si besoin, puis révéler. */
export function scratchKeyAction(
  key: string,
  state: { disabled: boolean; repeat: boolean; fired: boolean },
): ScratchKeyAction {
  if (state.disabled || state.repeat) return 'none';
  if (key !== 'Enter' && key !== ' ') return 'none';
  return state.fired ? 'reset-and-reveal' : 'reveal';
}
