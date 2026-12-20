const numberFormatter = new Intl.NumberFormat('fr-FR');

export const GEO = {
  eyebrow: 'LE RÉFÉRENTIEL DU CABINET',
  regionsTitle: 'Les régions de France',
  regionsSubtitle: 'Chaque région, ses départements, ses communes et leur rareté.',
  regionEyebrow: 'RÉGION',
  departementEyebrow: 'DÉPARTEMENT',
  communeEyebrow: 'COMMUNE',
  departmentsTitle: 'Les départements',
  topTitle: 'Les communes les plus cotées',
  communeFactsTitle: 'La commune',
  communeTerritoryTitle: 'Le territoire',
  communeNeighboursTitle: 'Communes voisines',
  rarityTitle: 'Répartition des raretés',
  statsTitle: 'La découverte en chiffres',
  neighboursTitle: 'Départements voisins',
  backToRegions: 'Toutes les régions',
  backToRegion: 'Revenir à la région',
  backToDepartement: 'Revenir au département',
  viewOnMap: 'Voir sur la carte',
  loading: 'Chargement du référentiel…',
  retry: 'Réessayer',
  notFoundTitle: 'Cette page n’existe pas dans le référentiel.',
  notFoundDescription:
    'Seules les régions, les départements et les villes légendaires et mythiques ont une page.',
  communeNotFoundTitle: 'Cette commune n’a pas de fiche publique.',
  communeNotFoundDescription:
    'Seules les villes légendaires et mythiques du référentiel ont une fiche.',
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
