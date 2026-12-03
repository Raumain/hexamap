/**
 * Le Palmarès — la semaine ISO 8601, en UTC, et rien d'autre.
 *
 * Aucune dépendance, aucun `Intl`, aucune locale : la semaine est une
 * arithmétique de jours, pas une affaire de fuseau ni de calendrier régional.
 * Lundi ouvre la semaine, dimanche la ferme, et l'année ISO est celle du jeudi
 * de la semaine — c'est ce qui fait de `2027-01-01` la semaine 53 de 2026.
 */

/** Taille d'une page du classement quand la requête ne dit rien. */
export const PALMARES_LIMIT_DEFAULT = 20;

/** Borne haute acceptée par `limit` : au-delà, la route refuse la requête. */
export const PALMARES_LIMIT_MAX = 100;

export interface IsoWeek {
  year: number;
  week: number;
}

const MS_PER_DAY = 86_400_000;
const DAYS_PER_WEEK = 7;

/** Jour calendaire UTC de `date`, ramené à son minuit. */
function utcMidnight(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/** Lundi 00:00:00.000 UTC de la semaine qui contient `time` (millisecondes UTC). */
function mondayOf(time: number): number {
  const weekday = new Date(time).getUTCDay();
  const isoWeekday = weekday === 0 ? 7 : weekday;
  return time - (isoWeekday - 1) * MS_PER_DAY;
}

/**
 * Lundi de la semaine 1 d'une année ISO. Le 4 janvier appartient toujours à la
 * semaine 1, quel que soit le jour de la semaine où tombe le 1er janvier : le
 * lundi de sa semaine est donc le premier lundi de l'année ISO.
 */
function firstMondayOf(year: number): number {
  return mondayOf(Date.UTC(year, 0, 4));
}

/** Semaine ISO 8601 du jour calendaire UTC de `date`. */
export function isoWeekOf(date: Date): IsoWeek {
  const monday = mondayOf(utcMidnight(date));
  const year = new Date(monday + 3 * MS_PER_DAY).getUTCFullYear();
  const week = Math.round((monday - firstMondayOf(year)) / (DAYS_PER_WEEK * MS_PER_DAY)) + 1;
  return { year, week };
}

/**
 * Bornes d'une semaine ISO : `start` est le lundi 00:00:00.000 UTC, `end` le
 * lundi suivant, exclu. Rend `null` quand la semaine n'existe pas — une semaine
 * hors 1..53, une valeur non entière, ou une combinaison qui ne tombe pas dans
 * l'année demandée (`{2027, 53}` : 2027 n'a que 52 semaines).
 */
export function isoWeekRange(week: IsoWeek): { start: Date; end: Date } | null {
  if (!Number.isInteger(week.year) || !Number.isInteger(week.week)) {
    return null;
  }
  if (week.week < 1 || week.week > 53) {
    return null;
  }

  const start = firstMondayOf(week.year) + (week.week - 1) * DAYS_PER_WEEK * MS_PER_DAY;
  const startDate = new Date(start);
  const resolved = isoWeekOf(startDate);
  if (resolved.year !== week.year || resolved.week !== week.week) {
    return null;
  }

  return { start: startDate, end: new Date(start + DAYS_PER_WEEK * MS_PER_DAY) };
}

/** Étiquette `IYYY-Www`, semaine sur deux chiffres : `2026-W05`, `2026-W47`. */
export function isoWeekLabel(week: IsoWeek): string {
  return `${String(week.year).padStart(4, '0')}-W${String(week.week).padStart(2, '0')}`;
}

const WEEK_LABEL_PATTERN = /^(\d{4})-W(\d{2})$/;

/**
 * Libellé d'une semaine existante. Un libellé malformé (`2026-W5`) ou une
 * semaine qui n'existe pas (`2027-W53`) est **refusé** par `RangeError` : un
 * repli silencieux déplacerait un verrou d'une semaine sans que rien ne le dise.
 */
function parseWeekLabel(label: string, role: string): IsoWeek {
  const match = WEEK_LABEL_PATTERN.exec(label);
  if (match === null) {
    throw new RangeError(`${role} : libellé de semaine invalide « ${label} »`);
  }
  const year = Number(match[1]);
  const week = Number(match[2]);
  if (isoWeekRange({ year, week }) === null) {
    throw new RangeError(`${role} : la semaine « ${label} » n’existe pas`);
  }
  return { year, week };
}

/** Libellé ISO de la semaine qui contient `date`, calculé en UTC. */
export function weekLabelAt(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    throw new RangeError('weekLabelAt : date invalide');
  }
  return isoWeekLabel(isoWeekOf(date));
}

/**
 * Ajoute (ou retranche) des semaines à un libellé ISO, à travers les années.
 * La semaine produite est **toujours existante** : l'arithmétique se fait sur le
 * lundi 00:00:00.000 UTC puis se reprojette, elle ne renumérote jamais à la main.
 */
export function addWeeks(label: string, weeks: number): string {
  if (!Number.isInteger(weeks)) {
    throw new RangeError(`addWeeks : nombre de semaines non entier (${weeks})`);
  }
  const { year, week } = parseWeekLabel(label, 'addWeeks');
  const range = isoWeekRange({ year, week });
  if (range === null) {
    throw new RangeError(`addWeeks : la semaine « ${label} » n’existe pas`);
  }
  const target = new Date(range.start.getTime() + weeks * DAYS_PER_WEEK * MS_PER_DAY);
  if (Number.isNaN(target.getTime())) {
    throw new RangeError(`addWeeks : « ${label} » + ${weeks} semaines sort du calendrier`);
  }
  return isoWeekLabel(isoWeekOf(target));
}

/** Libellé de la semaine courante, `now` par défaut. */
export function currentWeekLabel(now: Date = new Date()): string {
  return weekLabelAt(now);
}

export interface CompositionEligibility {
  eligible: boolean;
  retryFromPeriod: string | null;
}

/**
 * Une composition couronnée en `S` est inéligible en `S` et `S+1`, donc de
 * retour en `S+2` : `retryFromPeriod` vaut `lastCrownedPeriod + lockWeeks`.
 * Sans couronne, la composition est éligible et n'a pas de date de retour.
 *
 * `lockWeeks < 2` lève `RangeError` : la règle « une semaine d'écart » ne doit
 * pas pouvoir disparaître par un réglage silencieux.
 */
export function compositionEligible(
  lastCrownedPeriod: string | null,
  currentWeekLabel: string,
  lockWeeks: number,
): CompositionEligibility {
  if (!Number.isInteger(lockWeeks) || lockWeeks < 2) {
    throw new RangeError(
      `compositionEligible : le verrou vaut au moins deux semaines (reçu ${lockWeeks})`,
    );
  }
  parseWeekLabel(currentWeekLabel, 'compositionEligible');

  if (lastCrownedPeriod === null) {
    return { eligible: true, retryFromPeriod: null };
  }

  const retryFromPeriod = addWeeks(lastCrownedPeriod, lockWeeks);
  // Les libellés `YYYY-Www` ont une largeur fixe : la comparaison est chronologique.
  return { eligible: currentWeekLabel >= retryFromPeriod, retryFromPeriod };
}
