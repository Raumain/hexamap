/**
 * Les archives du Palmarès — le vocabulaire des périodes réglées.
 *
 * Une archive lit le **règlement gelé** (`palmares_settlements`), jamais un
 * recalcul : la page publiée ne peut pas contredire le versement. Ce module ne
 * connaît ni la base ni le réseau ; il ne fait que nommer, valider et titrer une
 * période, pour que l'API, le web et le sitemap disent la même chose.
 */

export type PalmaresArchiveKind = 'WEEK' | 'DAY';

/** Une saison d'archives au sitemap : deux ans, au-delà le plan s'allonge sans intérêt. */
export const PALMARES_ARCHIVE_LIMIT = 104;

/** Le chemin des archives, sans barre finale : le préfixe SEO s'en sert tel quel. */
export const PALMARES_ARCHIVES_PATH = '/archives/palmares';

const WEEK_LABEL = /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/;
const DAY_LABEL = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
] as const;

/**
 * `2027-W53` a la bonne forme mais n'existe pas : la forme accepte `W53`, et
 * c'est `isoWeekRange` (`palmares.ts`) qui tranche l'existence. Une archive, elle,
 * vient toujours d'une ligne réglée : une période inexistante n'a pas de ligne.
 */
export function isPalmaresWeekLabel(value: string): boolean {
  return WEEK_LABEL.test(value);
}

export function isPalmaresDayLabel(value: string): boolean {
  return DAY_LABEL.test(value);
}

/** L'échelle d'un libellé, ou `null` s'il n'appartient à aucune des deux. */
export function palmaresArchiveKind(value: string): PalmaresArchiveKind | null {
  if (isPalmaresWeekLabel(value)) return 'WEEK';
  if (isPalmaresDayLabel(value)) return 'DAY';
  return null;
}

export function palmaresArchivePath(label: string): string {
  return `${PALMARES_ARCHIVES_PATH}/${label}`;
}

/** « Le Palmarès — semaine 49 de 2026 ». */
export function palmaresWeekTitle(label: string): string | null {
  if (!isPalmaresWeekLabel(label)) return null;
  return `Le Palmarès — semaine ${Number(label.slice(6))} de ${label.slice(0, 4)}`;
}

/** « Le Palmarès — le 4 décembre 2026 ». */
export function palmaresDayTitle(label: string): string | null {
  if (!isPalmaresDayLabel(label)) return null;
  const day = Number(label.slice(8, 10));
  const month = MONTHS[Number(label.slice(5, 7)) - 1];
  return `Le Palmarès — le ${day} ${month} ${label.slice(0, 4)}`;
}

export function palmaresArchiveTitle(label: string): string | null {
  return palmaresWeekTitle(label) ?? palmaresDayTitle(label);
}

/** La description servie à un moteur : elle dit ce que la page contient vraiment. */
export function palmaresArchiveDescription(label: string): string | null {
  const kind = palmaresArchiveKind(label);
  if (kind === 'WEEK') {
    return `Les meilleurs tableaux de la semaine ${Number(label.slice(6))} de ${label.slice(0, 4)}, leur score et leurs quatre lieux.`;
  }
  if (kind === 'DAY') {
    return `La plus haute carte grattée le ${Number(label.slice(8, 10))} ${MONTHS[Number(label.slice(5, 7)) - 1]} ${label.slice(0, 4)}.`;
  }
  return null;
}
