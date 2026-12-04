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
