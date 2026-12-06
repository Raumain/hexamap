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
  subtitle:
    'Deux classements : les meilleurs tableaux de la semaine, et la plus haute carte grattée de chaque jour.',
  loadingSession: 'Chargement de votre session…',
  loading: 'Chargement du classement…',
  retry: 'Réessayer',
  emptyTitle: 'Aucun tableau classé cette semaine.',
  emptyDescription: 'Composez une planche pour ouvrir le classement de la semaine.',
  currentWeek: 'Semaine en cours',
  pastWeek: 'Semaine close',
  pointsSuffix: 'pts',
  cardsLabel: 'Cartels du tableau',
  rankPrefix: 'Rang',
  tabsLabel: 'Échelles du classement',
  tabWeek: 'La Semaine',
  tabDay: 'Le Jour',
  podiumTitle: 'Podium de la semaine',
  weekListTitle: 'Classement de la semaine',
  dayListTitle: 'Le classement du jour',
  dayEmptyTitle: 'Aucune carte grattée aujourd’hui.',
  dayEmptyDescription: 'Grattez un ticket : la meilleure carte du jour ouvre ce classement.',
} as const;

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
  subtitle:
    'Chaque semaine close, telle qu’elle a été réglée : le podium, son score et ses quatre lieux.',
  listTitle: 'Les semaines closes',
  empty: 'Aucune semaine close pour le moment. Le premier podium ouvrira ce registre.',
  loading: 'Chargement des archives…',
  loadingArchive: 'Chargement de la semaine…',
  retry: 'Réessayer',
  back: 'Revenir au Palmarès',
  notFoundTitle: 'Cette semaine n’a pas été réglée.',
  notFoundDescription: 'Seules les semaines closes ont une archive.',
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
