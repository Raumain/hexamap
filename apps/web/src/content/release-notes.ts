/**
 * Libellés fixes de l’interface des notes de version. Aucune phrase n’est
 * écrite dans les composants.
 */

const DATE_FORMATTER = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/**
 * Formate une date `AAAA-MM-JJ` en français long (« 15 décembre 2026 ») sans
 * décalage de fuseau : les morceaux sont lus puis reconstruits à midi local.
 */
export function formatReleaseDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return date;
  const year = Number.parseInt(match[1] ?? '', 10);
  const month = Number.parseInt(match[2] ?? '', 10);
  const day = Number.parseInt(match[3] ?? '', 10);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return date;
  }
  const parsed = new Date(year, month - 1, day, 12);
  if (Number.isNaN(parsed.getTime())) return date;
  return DATE_FORMATTER.format(parsed);
}

export const RELEASE_NOTES_UI = {
  eyebrow: 'Nouveautés du cabinet',
  close: 'Fermer les nouveautés',
  account: {
    title: 'Nouveautés',
    description:
      'Retrouvez ici les dernières évolutions du cabinet et relisez les notes des versions précédentes.',
    latestBadge: 'Dernière version',
    open: 'Lire les nouveautés',
    previousTitle: 'Versions précédentes',
    openPrevious: 'Relire cette version',
  },
} as const;
