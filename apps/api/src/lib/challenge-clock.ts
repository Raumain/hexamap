/**
 * Horloge injectable des Défis du Cadastre.
 *
 * Les routes appellent `challengeNow()` (ou laissent les services prendre leur
 * défaut) pour lire la journée civile Europe/Paris et l'expiration des duels.
 * Les specs API remplacent l'horloge par une date fixe avec
 * `setChallengeClock(() => new Date('2026-12-15T10:00:00Z'))`, puis la
 * restaurent avec `setChallengeClock(null)`. Aucun autre état n'est partagé.
 */

let clock: (() => Date) | null = null;

/** Date courante du service : l'horloge injectée si posée, sinon `new Date()`. */
export function challengeNow(): Date {
  return clock ? clock() : new Date();
}

/** Pose ou retire (`null`) l'horloge de test. Rend la date carrée à chaque appel. */
export function setChallengeClock(fn: (() => Date) | null): void {
  clock = fn;
}
