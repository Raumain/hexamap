import { isoWeekRange } from './palmares';

/** Les trois métaux d'un podium, dans l'ordre du classement. */
export const PALMARES_BADGE_KEYS = ['OR', 'ARGENT', 'BRONZE'] as const;

export type PalmaresBadgeKey = (typeof PALMARES_BADGE_KEYS)[number];

/** Unique propriétaire des libellés français du badge. */
export const PALMARES_BADGE_LABELS: Record<PalmaresBadgeKey, string> = {
  OR: 'Or',
  ARGENT: 'Argent',
  BRONZE: 'Bronze',
};

export const PALMARES_PERIOD_KINDS = ['WEEK', 'DAY', 'THEME'] as const;

export type PalmaresPeriodKind = (typeof PALMARES_PERIOD_KINDS)[number];

const WEEK_PATTERN = /^(\d{4})-W(\d{2})$/;
const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Libellé court d'une semaine ISO (`S12 2027`), ou `null` si le libellé est invalide. */
function weekPeriodLabel(label: string): string | null {
  const match = WEEK_PATTERN.exec(label);
  if (match === null) return null;
  const year = Number(match[1]);
  const week = Number(match[2]);
  if (isoWeekRange({ year, week }) === null) return null;
  return `S${match[2]} ${match[1]}`;
}

/**
 * Libellé français d'une période de badge : `S12 2027` depuis `2027-W12`,
 * `04/12/2026` depuis `2026-12-04`. Le zéro-padding est conservé.
 *
 * Une entrée invalide rend la chaîne reçue, jamais une exception : un badge ne
 * casse pas une page.
 */
export function badgePeriodLabel(kind: PalmaresPeriodKind, label: string): string {
  if (kind === 'WEEK') {
    return weekPeriodLabel(label) ?? label;
  }

  if (kind === 'DAY') {
    const match = DAY_PATTERN.exec(label);
    if (match === null) return label;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return label;
    }
    return `${match[3]}/${match[2]}/${match[1]}`;
  }

  if (kind === 'THEME') {
    const weekLabel = weekPeriodLabel(label);
    return weekLabel === null ? label : `Thème de la semaine ${weekLabel}`;
  }

  return label;
}
