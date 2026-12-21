import type { Rarity } from './rarity';

/**
 * Mise en scène de la révélation d'une case (DESIGN_SYSTEM.md §10).
 *
 * Règles pures, partagées entre le web et les specs : durée d'entrée par
 * rareté, classe CSS correspondante, clé de préférence sonore et décision de
 * jouer ou non le retour sonore.
 */

/** Clé unifiée de la préférence « Retours sonores » (grattoir et révélations). */
export const SOUND_PREFERENCE_KEY = 'hexamap.sound';

/** Ancienne clé du son du grattoir, conservée pour la migration transparente. */
export const LEGACY_SCRATCH_SOUND_KEY = 'hexamap.scratch.sound';

/** Ancienne clé du retour sonore des révélations, conservée pour la migration. */
export const REVEAL_SOUND_STORAGE_KEY = 'hexamap.reveal-sound';

/** Ne reconnaît que les deux chaînes écrites par le stockage local. */
export function parseStoredBoolean(value: string | null | undefined): boolean | null {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
}

/** Valeurs brutes lues pour la clé unifiée et les deux anciennes clés. */
export interface SoundPreferenceValues {
  unified: string | null;
  scratch: string | null;
  reveal: string | null;
}

/**
 * Résout la préférence sonore unifiée à partir du stockage : la clé unifiée
 * prime toujours ; sinon un `true` ancien est conservé et les anciennes clés
 * sont migrées vers la clé unifiée. Un `false` par défaut n'écrase jamais un
 * opt-in explicite.
 */
export function resolveSoundPreference(values: SoundPreferenceValues): {
  enabled: boolean;
  migrate: boolean;
} {
  const unified = parseStoredBoolean(values.unified);
  if (unified !== null) return { enabled: unified, migrate: false };
  if (values.scratch === null && values.reveal === null) {
    return { enabled: false, migrate: false };
  }
  const scratch = parseStoredBoolean(values.scratch);
  const reveal = parseStoredBoolean(values.reveal);
  return { enabled: scratch === true || reveal === true, migrate: true };
}

/** Classe commune à toute entrée de case révélée. */
export const REVEAL_ANIMATION_BASE_CLASS = 'reveal-plate';

/** Durée de l'entrée, en millisecondes, du plus discret au plus précieux. */
export const REVEAL_DURATION_MS: Record<Rarity, number> = {
  COMMUNE: 220,
  INHABITUELLE: 260,
  RARE: 300,
  EPIQUE: 340,
  LEGENDAIRE: 420,
  MYTHIQUE: 520,
};

/** Classe d'animation par rareté : la base porte la keyframe, le suffixe le rythme. */
export const REVEAL_ANIMATION_CLASS: Record<Rarity, string> = {
  COMMUNE: 'reveal-plate reveal-plate-commune',
  INHABITUELLE: 'reveal-plate reveal-plate-inhabituelle',
  RARE: 'reveal-plate reveal-plate-rare',
  EPIQUE: 'reveal-plate reveal-plate-epique',
  LEGENDAIRE: 'reveal-plate reveal-plate-legendaire',
  MYTHIQUE: 'reveal-plate reveal-plate-mythique',
};

/**
 * Le son n'est joué que si la préférence est explicitement active et que le
 * mouvement n'est pas réduit. Par défaut, la préférence est fausse : silence.
 */
export function shouldPlayRevealSound(preference: boolean, reducedMotion: boolean): boolean {
  return preference === true && reducedMotion !== true;
}

/**
 * Classe d'animation de la planche révélée. Vide sous mouvement réduit : aucun
 * mouvement n'est demandé au navigateur, l'état final reste lisible.
 */
export function revealAnimationClass(
  rarity: Rarity | null | undefined,
  reducedMotion: boolean,
): string {
  if (reducedMotion) return '';
  if (!rarity) return REVEAL_ANIMATION_BASE_CLASS;
  return REVEAL_ANIMATION_CLASS[rarity] ?? REVEAL_ANIMATION_BASE_CLASS;
}

export interface RevealAudioTone {
  frequency: number;
  durationMs: number;
  gain: number;
}

/**
 * Ton court de révélation, synthétisé : la hauteur, la durée et le gain
 * montent avec la rareté. Aucun fichier audio, aucun appel réseau.
 */
export const REVEAL_AUDIO_TONE: Record<Rarity, RevealAudioTone> = {
  COMMUNE: { frequency: 440, durationMs: 140, gain: 0.03 },
  INHABITUELLE: { frequency: 494, durationMs: 160, gain: 0.035 },
  RARE: { frequency: 587, durationMs: 180, gain: 0.04 },
  EPIQUE: { frequency: 659, durationMs: 200, gain: 0.045 },
  LEGENDAIRE: { frequency: 784, durationMs: 240, gain: 0.05 },
  MYTHIQUE: { frequency: 988, durationMs: 300, gain: 0.06 },
};

export function revealAudioTone(rarity: Rarity): RevealAudioTone {
  return REVEAL_AUDIO_TONE[rarity] ?? REVEAL_AUDIO_TONE.COMMUNE;
}
