const numberFormatter = new Intl.NumberFormat('fr-FR');

export const GEO = {
  eyebrow: 'LE RÉFÉRENTIEL DU CABINET',
  regionsTitle: 'Les régions de France',
  regionsSubtitle:
    'Chaque région, ses départements et ses communes, avec la rareté que le barème du cabinet leur donne.',
  regionEyebrow: 'RÉGION',
  departementEyebrow: 'DÉPARTEMENT',
  departmentsTitle: 'Les départements',
  topTitle: 'Les communes les plus cotées',
  rarityTitle: 'Répartition des raretés',
  neighboursTitle: 'Départements voisins',
  backToRegions: 'Toutes les régions',
  backToRegion: 'Revenir à la région',
  viewOnMap: 'Voir sur la carte',
  loading: 'Chargement du référentiel…',
  retry: 'Réessayer',
  notFoundTitle: 'Cette page n’existe pas dans le référentiel.',
  notFoundDescription: 'Seuls les départements et les régions importés ont une page.',
  play: 'Grattez un ticket : ces lieux peuvent rejoindre votre collection.',
  populationSuffix: 'habitants',
  pointsSuffix: 'pts',
  communesSuffix: 'communes',
  departmentsSuffix: 'départements',
} as const;

export function populationLabel(population: number): string {
  return `${numberFormatter.format(population)} ${GEO.populationSuffix}`;
}

export function geoPoints(score: number): string {
  return `${numberFormatter.format(score)} ${GEO.pointsSuffix}`;
}

export function communesCount(count: number): string {
  return count === 1 ? `1 ${GEO.communesSuffix.slice(0, -1)}` : `${count} ${GEO.communesSuffix}`;
}

export function departmentsCount(count: number): string {
  return count === 1
    ? `1 ${GEO.departmentsSuffix.slice(0, -1)}`
    : `${count} ${GEO.departmentsSuffix}`;
}
