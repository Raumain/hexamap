import { describe, expect, it } from 'bun:test';
import {
  hapticFeedbackMode,
  hasVibrationApi,
  incrementCellResetSignal,
  rearmerLaCase,
  SCRATCH_DISSOLVE_MS,
  scratchKeyAction,
} from '../../../apps/web/src/lib/scratch-cell-state';

function fakeSurface() {
  let reflows = 0;
  const style = { transition: '', opacity: '' };
  return {
    style,
    get offsetWidth() {
      reflows += 1;
      return 0;
    },
    reflows: () => reflows,
  };
}

describe('B12 — réarmement de la case après échec de grattage', () => {
  it('incrémente un signal de reset isolé par case, sans muter la table précédente', () => {
    const initial = {};
    const afterFirst = incrementCellResetSignal(initial, 3);
    const afterSecond = incrementCellResetSignal(afterFirst, 3);
    const otherCell = incrementCellResetSignal(afterSecond, 7);

    expect(initial).toEqual({});
    expect(afterFirst).toEqual({ 3: 1 });
    expect(afterSecond).toEqual({ 3: 2 });
    expect(otherCell).toEqual({ 3: 2, 7: 1 });
  });

  it('traite Entrée et Espace comme le pointeur : réarmer puis révéler', () => {
    for (const key of ['Enter', ' ']) {
      expect(scratchKeyAction(key, { disabled: false, repeat: false, fired: false })).toBe(
        'reveal',
      );
      expect(scratchKeyAction(key, { disabled: false, repeat: false, fired: true })).toBe(
        'reset-and-reveal',
      );
    }
    expect(scratchKeyAction('a', { disabled: false, repeat: false, fired: false })).toBe('none');
    expect(scratchKeyAction('Enter', { disabled: true, repeat: false, fired: false })).toBe('none');
    expect(scratchKeyAction('Enter', { disabled: false, repeat: true, fired: true })).toBe('none');
  });

  it('restaure les styles sans animation quand le mouvement est réduit', () => {
    const canvas = fakeSurface();
    const debris = fakeSurface();
    canvas.style.transition = 'opacity 220ms ease-out';
    canvas.style.opacity = '0';
    debris.style.transition = 'opacity 220ms ease-out';
    debris.style.opacity = '0';

    rearmerLaCase(canvas, debris, { animate: true, reducedMotion: true });

    expect(canvas.style).toEqual({ transition: '', opacity: '' });
    expect(debris.style).toEqual({ transition: '', opacity: '' });
    expect(canvas.reflows()).toBe(0);
  });

  it('rejoue un fondu court et lisible quand le mouvement est autorisé', () => {
    const canvas = fakeSurface();
    const debris = fakeSurface();
    canvas.style.transition = 'opacity 220ms ease-out';
    canvas.style.opacity = '0';
    debris.style.transition = 'opacity 220ms ease-out';
    debris.style.opacity = '0';

    rearmerLaCase(canvas, debris, { animate: true, reducedMotion: false });

    expect(canvas.reflows()).toBe(1);
    expect(canvas.style.transition).toBe(`opacity ${SCRATCH_DISSOLVE_MS}ms ease-out`);
    expect(canvas.style.opacity).toBe('1');
    expect(debris.style.transition).toBe(`opacity ${SCRATCH_DISSOLVE_MS}ms ease-out`);
    expect(debris.style.opacity).toBe('1');
  });

  it('réarme instantanément quand aucune animation n’est demandée', () => {
    const canvas = fakeSurface();
    canvas.style.transition = 'opacity 220ms ease-out';
    canvas.style.opacity = '0';

    rearmerLaCase(canvas, null, { animate: false, reducedMotion: false });

    expect(canvas.style).toEqual({ transition: '', opacity: '' });
    expect(canvas.reflows()).toBe(0);
  });
});

describe('C24 — repli visuel du retour haptique', () => {
  it('vibre quand l’API existe et que le mouvement est autorisé', () => {
    expect(hapticFeedbackMode({ hasVibration: true, reducedMotion: false })).toBe('vibrate');
  });

  it('ne produit aucun retour sous mouvement réduit, avec ou sans vibration', () => {
    expect(hapticFeedbackMode({ hasVibration: true, reducedMotion: true })).toBe('none');
    expect(hapticFeedbackMode({ hasVibration: false, reducedMotion: true })).toBe('none');
  });

  it('bascule sur le repli visuel sans vibration et sans mouvement réduit', () => {
    expect(hapticFeedbackMode({ hasVibration: false, reducedMotion: false })).toBe('visual');
  });

  it('détecte la présence de navigator.vibrate', () => {
    expect(hasVibrationApi({ vibrate: () => 0 })).toBe(true);
    expect(hasVibrationApi({})).toBe(false);
    expect(hasVibrationApi({ vibrate: 42 })).toBe(false);
    expect(hasVibrationApi(undefined)).toBe(false);
  });
});
