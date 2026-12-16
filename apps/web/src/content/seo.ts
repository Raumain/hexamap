/**
 * Libellés français de la page commune `/communes/:code`.
 *
 * Le titre et la description reprennent **exactement** le format servi par
 * `communePage` (`apps/api/src/services/geo-seo.ts`) : le `<head>` livré au
 * robot et celui que React réécrit une fois la donnée chargée ne doivent pas
 * diverger. Le nombre d'habitants est formaté avec le même séparateur d'espace
 * ordinaire que côté serveur.
 */

const POPULATION_FORMAT = new Intl.NumberFormat('fr-FR');

function communePopulation(population: number): string {
  return POPULATION_FORMAT.format(population).replace(/\u202f|\u00a0/g, ' ');
}

export function communePopulationLabel(population: number): string {
  if (population <= 0) return 'non renseignée';
  return `${communePopulation(population)} ${population === 1 ? 'habitant' : 'habitants'}`;
}

export function communeSeoTitle(nom: string, nomDepartement: string): string {
  return `${nom} — ${nomDepartement} — Hexamap`;
}

export function communeSeoDescription(input: {
  nom: string;
  population: number;
  nomDepartement: string;
  nomRegion: string;
}): string {
  return `La commune de ${input.nom} : ${communePopulation(input.population)} habitants, département ${input.nomDepartement}, région ${input.nomRegion}.`;
}

export const COMMUNE_PAGE = {
  eyebrow: 'COMMUNE',
  breadcrumbAriaLabel: 'Fil d’Ariane',
  backToRegions: 'Toutes les régions',
  regionCrumb: (nom: string) => `Région ${nom}`,
  loading: 'Chargement de la commune…',
  notFoundTitle: 'Cette commune n’existe pas dans le référentiel.',
  notFoundDescription:
    'Seules les 500 communes les plus peuplées ont une page publique. Retrouvez les autres lieux depuis les régions et les départements.',
  factsTitle: 'Chiffres clés',
  populationLabel: 'Population',
  rarityLabel: 'Rareté',
  inseeLabel: 'Code INSEE',
  departmentLabel: 'Département',
  regionLabel: 'Région',
  scoreLabel: 'Score de base',
  chroniqueTitle: 'Chronique du lieu',
  sourceFallback: 'Wikipédia en français',
  sourceLinkLabel: 'Lire la source de la chronique (nouvelle fenêtre)',
  sourceCredit: (source: string, licence: string) => `Source : ${source}, sous licence ${licence}.`,
  linksTitle: 'Explorer',
  linksAriaLabel: 'Liens de la commune',
  departmentLink: (nom: string) => `Le département ${nom}`,
  regionLink: (nom: string) => `La région ${nom}`,
  dictionaryLink: 'Le dictionnaire des lieux',
  atlasLink: 'L’Atlas',
  homeLink: 'Découvrir Hexamap',
} as const;
