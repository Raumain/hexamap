import type { PalmaresThemeConstraint, PalmaresThemeSlot } from '@hexamap/shared';
import { SESSION } from './session';

const pointsFormatter = new Intl.NumberFormat('fr-FR');

const dayFormatter = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export const PALMARES = {
  eyebrow: 'LES CLASSEMENTS DU CABINET',
  title: 'Le Palmarès',
  loadingSession: SESSION.loading,
  loading: 'Chargement du classement…',
  retry: 'Réessayer',
  emptyTitle: 'Aucun tableau classé cette semaine.',
  emptyDescription: 'Composez une planche pour ouvrir le classement.',
  currentWeek: 'Semaine en cours',
  pastWeek: 'Semaine close',
  pointsSuffix: 'pts',
  cardsLabel: 'Cartels du tableau',
  rankPrefix: 'Rang',
  tabsLabel: 'Échelles du classement',
  tabWeek: 'La Semaine',
  tabTheme: 'Le Thème',
  tabDay: 'Le Jour',
  podiumTitle: 'Podium de la semaine',
  weekListTitle: 'Classement de la semaine',
  dayListTitle: 'Le classement du jour',
  dayEmptyTitle: 'Aucune carte grattée aujourd’hui.',
  dayEmptyDescription: 'Grattez un ticket : la meilleure carte ouvre ce classement.',
  themeTitle: 'Thème de la semaine',
  themeBannerLabel: 'Contraintes du thème de la semaine',
  themeUnavailableTitle: 'Aucun thème disponible cette semaine.',
  themeUnavailableDescription: 'Le tirage n’a pas composé de thème pour cette semaine.',
  themeEmptyTitle: 'Aucun tableau conforme pour l’instant.',
  themeEmptyDescription: 'Composez une planche qui respecte les deux contraintes du thème.',
} as const;

const THEME_SLOT_LABELS: Record<PalmaresThemeSlot, string> = {
  REGION: 'Région',
  DEPARTEMENT: 'Département',
  COMMUNE: 'Commune',
};

/** « Région en A ou B », « Département en P » — l’ordre vient du serveur. */
export function palmaresThemeConstraintLabel(constraint: PalmaresThemeConstraint): string {
  const slot = THEME_SLOT_LABELS[constraint.slot];
  return constraint.letters.length === 0 ? slot : `${slot} en ${constraint.letters.join(' ou ')}`;
}

/** « Semaine 2026-W47 · en cours » — la semaine vient du serveur, jamais du navigateur. */
export function palmaresWeekLabel(week: string, current: boolean): string {
  return `Semaine ${week} · ${current ? PALMARES.currentWeek : PALMARES.pastWeek}`;
}

/** « jeudi 3 décembre 2026 » — le jour vient du serveur, jamais du navigateur. */
export function palmaresDayLabel(day: string): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return day;
  return dayFormatter.format(date);
}

export function palmaresCountLabel(count: number): string {
  return count === 1 ? '1 tableau classé' : `${count} tableaux classés`;
}

export function palmaresThemeCountLabel(count: number): string {
  return count === 1 ? '1 tableau conforme' : `${count} tableaux conformes`;
}

/** Le jour classe des joueurs, pas des tableaux : tous sont rendus, sans plafond. */
export function palmaresDayCountLabel(count: number): string {
  return count === 1 ? '1 joueur en compétition' : `${count} joueurs en compétition`;
}

export function palmaresPoints(score: number): string {
  return `${pointsFormatter.format(score)} ${PALMARES.pointsSuffix}`;
}

export const PALMARES_ARCHIVES = {
  eyebrow: 'LES REGISTRES DU CABINET',
  title: 'Les archives du Palmarès',
  subtitle: 'Chaque semaine close : le podium, son score et ses quatre lieux.',
  listTitle: 'Les semaines closes',
  empty: 'Aucune semaine close. Le premier podium ouvrira ce registre.',
  loading: 'Chargement des archives…',
  loadingArchive: 'Chargement de la semaine…',
  retry: 'Réessayer',
  back: 'Revenir au Palmarès',
  notFoundTitle: 'Cette semaine n’a pas été réglée.',
  cardsLabel: 'Cartels du tableau',
  settledPrefix: 'Réglée le',
  rankPrefix: 'Rang',
} as const;

const settledFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** « Semaine 49 de 2026 » — le libellé vient du serveur, jamais du navigateur. */
export function palmaresArchiveWeekLabel(label: string): string {
  const week = Number(label.slice(6));
  return Number.isNaN(week) ? label : `Semaine ${week} de ${label.slice(0, 4)}`;
}

export function palmaresSettledLabel(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : settledFormatter.format(date);
}
