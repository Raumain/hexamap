import { describe, expect, it } from 'bun:test';
import {
  RARITY,
  REVEAL_ANIMATION_CLASS,
  REVEAL_AUDIO_TONE,
  REVEAL_DURATION_MS,
  REVEAL_SOUND_STORAGE_KEY,
  revealAnimationClass,
  revealAudioTone,
  SOUND_PREFERENCE_KEY,
  shouldPlayRevealSound,
} from '@hexamap/shared';

describe('DESIGN_SYSTEM §10 — mise en scène de la révélation', () => {
  it('la préférence sonore a une clé partagée stable', () => {
    expect(REVEAL_SOUND_STORAGE_KEY).toBe('hexamap.reveal-sound');
    expect(SOUND_PREFERENCE_KEY).toBe('hexamap.sound');
  });

  it('le retour sonore est silencieux par défaut, et sous mouvement réduit', () => {
    expect(shouldPlayRevealSound(false, false)).toBe(false);
    expect(shouldPlayRevealSound(true, false)).toBe(true);
    expect(shouldPlayRevealSound(false, true)).toBe(false);
    expect(shouldPlayRevealSound(true, true)).toBe(false);
  });

  it('la durée de révélation croît avec la rareté', () => {
    expect(REVEAL_DURATION_MS).toEqual({
      COMMUNE: 220,
      INHABITUELLE: 260,
      RARE: 300,
      EPIQUE: 340,
      LEGENDAIRE: 420,
      MYTHIQUE: 520,
    });

    for (let index = 1; index < RARITY.length; index += 1) {
      const previous = RARITY[index - 1];
      const current = RARITY[index];
      expect(previous).toBeDefined();
      expect(current).toBeDefined();
      if (!previous || !current) continue;
      expect(REVEAL_DURATION_MS[current]).toBeGreaterThan(REVEAL_DURATION_MS[previous]);
    }
  });

  it('chaque rareté porte sa classe d’animation, sans doublon', () => {
    const classes = new Set<string>();
    for (const rarity of RARITY) {
      const value = revealAnimationClass(rarity, false);
      expect(value).toBe(REVEAL_ANIMATION_CLASS[rarity]);
      expect(value).toContain('reveal-plate');
      classes.add(value);
    }
    expect(classes.size).toBe(RARITY.length);
  });

  it('le mouvement réduit retire la classe d’animation', () => {
    for (const rarity of RARITY) {
      expect(revealAnimationClass(rarity, true)).toBe('');
    }
    expect(revealAnimationClass(null, true)).toBe('');
    expect(revealAnimationClass(null, false)).toBe('reveal-plate');
  });

  it('le ton de révélation monte avec la rareté et reste synthétisé', () => {
    expect(revealAudioTone('COMMUNE')).toEqual(REVEAL_AUDIO_TONE.COMMUNE);
    expect(revealAudioTone('MYTHIQUE')).toEqual({
      frequency: 988,
      durationMs: 300,
      gain: 0.06,
    });

    for (let index = 1; index < RARITY.length; index += 1) {
      const previous = RARITY[index - 1];
      const current = RARITY[index];
      if (!previous || !current) continue;
      expect(REVEAL_AUDIO_TONE[current].frequency).toBeGreaterThan(
        REVEAL_AUDIO_TONE[previous].frequency,
      );
      expect(REVEAL_AUDIO_TONE[current].durationMs).toBeGreaterThan(
        REVEAL_AUDIO_TONE[previous].durationMs,
      );
      expect(REVEAL_AUDIO_TONE[current].gain).toBeGreaterThan(REVEAL_AUDIO_TONE[previous].gain);
    }
  });
});
