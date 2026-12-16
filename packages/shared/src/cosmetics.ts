/**
 * Cadres de profil gagnables (`.docs/02-database.md` §4.29).
 *
 * Les trois cadres sont uniquement débloqués par le nombre de cartes distinctes
 * possédées : aucun n'est achetable, il n'existe ni prix ni boutique de cadre.
 */

export const PROFILE_FRAMES = [
  { key: 'CUIVRE', label: 'Cuivre', threshold: 100 },
  { key: 'ARGENT', label: 'Argent', threshold: 1000 },
  { key: 'OR', label: 'Or', threshold: 5000 },
] as const;

export type ProfileFrame = (typeof PROFILE_FRAMES)[number];
export type ProfileFrameKey = ProfileFrame['key'];

export function isKnownFrame(key: string): key is ProfileFrameKey {
  return PROFILE_FRAMES.some((frame) => frame.key === key);
}

/** Vrai si le cadre est connu et que le seuil de cartes distinctes est atteint. */
export function isFrameUnlocked(key: string, distinctCardCount: number): boolean {
  const frame = PROFILE_FRAMES.find((candidate) => candidate.key === key);
  if (!frame) return false;
  return distinctCardCount >= frame.threshold;
}

/** Les cadres débloqués par un nombre de cartes distinctes, dans l'ordre du catalogue. */
export function unlockedFrames(distinctCardCount: number): ProfileFrame[] {
  return PROFILE_FRAMES.filter((frame) => distinctCardCount >= frame.threshold);
}
