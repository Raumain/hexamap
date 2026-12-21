/**
 * Monuments du Patrimoine et éditions limitées.
 *
 * Règles pures uniquement : fenêtre de disponibilité, sources de fragments et
 * coût d'ouverture d'un carnet. Les monuments sont une collection pure : ni
 * rareté, ni score. Aucune dépendance à la base, au réseau ou à l'horloge
 * système (la date est toujours fournie).
 */

/**
 * Sources émettrices d'un fragment de patrimoine : les quêtes complètes (une
 * fois par jour) et la 1re place du Palmarès Thème (une fois par règlement).
 */
export const PATRIMOINE_FRAGMENT_SOURCES = ['QUESTS', 'THEME'] as const;

export type PatrimoineFragmentSource = (typeof PATRIMOINE_FRAGMENT_SOURCES)[number];

/** Coût par défaut d'une ouverture de carnet (clé `MONUMENTS_DRAW_FRAGMENTS`). */
export const MONUMENTS_DRAW_FRAGMENTS_DEFAULT = 5;

/** Fenêtre de disponibilité d'un monument ; `null` signifie « toujours actif ». */
export interface MonumentAvailability {
  available_from: Date | string | null;
  available_to: Date | string | null;
}

/** Ligne du référentiel `ref_monuments`, telle que lue ou semée. */
export interface MonumentRecord extends MonumentAvailability {
  code: string;
  nom: string;
  code_departement: string;
  code_region: string;
  description: string;
  edition: string | null;
  image_url: string | null;
  image_credit: string | null;
}

function toMillis(value: Date | string | null): number | null {
  if (value === null) return null;
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

/**
 * Vrai si le monument est disponible à l'instant `now`.
 *
 * Les bornes `available_from` et `available_to` sont **incluses** ; `null` des
 * deux côtés signifie « toujours actif ». Une borne illisible rend la fenêtre
 * fermée plutôt que de laisser passer un monument.
 */
export function isMonumentAvailable(
  monument: MonumentAvailability,
  now: Date = new Date(),
): boolean {
  const instant = now.getTime();
  if (Number.isNaN(instant)) return false;

  if (monument.available_from !== null) {
    const from = toMillis(monument.available_from);
    if (from === null || instant < from) return false;
  }
  if (monument.available_to !== null) {
    const to = toMillis(monument.available_to);
    if (to === null || instant > to) return false;
  }
  return true;
}

/** Fragments restants après une ouverture de carnet, jamais négatifs. */
export function fragmentsAfterDraw(fragments: number, drawCost: number): number {
  return Math.max(0, fragments - drawCost);
}
