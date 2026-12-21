import type { ComponentType } from 'react';

export type MonumentArtTone = 'night' | 'day';
export type MonumentArtSetId = 'set-1' | 'set-2' | 'set-3' | 'set-4';
export type MonumentArtRegistry = Readonly<Record<string, ComponentType>>;

/**
 * Code exact d'un monument (`monuments.code`) → lot d'illustrations qui le
 * contient. La table est volontairement statique et légère : elle permet de
 * choisir le lot à charger sans importer les SVG lui-même.
 */
export const MONUMENT_ART_SET_BY_CODE: Readonly<Record<string, MonumentArtSetId>> = {
  'tour-eiffel': 'set-1',
  'basilique-fourviere': 'set-1',
  'citadelle-besancon': 'set-1',
  'remparts-saint-malo': 'set-1',
  'alignements-carnac': 'set-1',
  'chateau-chambord': 'set-1',
  'cathedrale-chartres': 'set-2',
  'citadelle-calvi': 'set-2',
  'cathedrale-strasbourg': 'set-2',
  'place-stanislas': 'set-2',
  'cathedrale-amiens': 'set-2',
  'mont-saint-michel': 'set-2',
  'abbaye-aux-hommes': 'set-3',
  'dune-du-pilat': 'set-3',
  'phare-cordouan': 'set-3',
  'pont-du-gard': 'set-3',
  'cite-carcassonne': 'set-3',
  'chateau-ducs-bretagne': 'set-3',
  'palais-des-papes': 'set-4',
  'fort-delgres': 'set-4',
  'fort-saint-louis': 'set-4',
  'iles-du-salut': 'set-4',
  'piton-fournaise': 'set-4',
  'ilot-mbouzi': 'set-4',
};

const NIGHT_LOADERS: Record<MonumentArtSetId, () => Promise<MonumentArtRegistry>> = {
  'set-1': () =>
    import('./set-1').then((module) => ({
      'tour-eiffel': module.TourEiffelArt,
      'basilique-fourviere': module.BasiliqueFourviereArt,
      'citadelle-besancon': module.CitadelleBesanconArt,
      'remparts-saint-malo': module.RempartsSaintMaloArt,
      'alignements-carnac': module.AlignementsCarnacArt,
      'chateau-chambord': module.ChateauChambordArt,
    })),
  'set-2': () =>
    import('./set-2').then((module) => ({
      'cathedrale-chartres': module.CathedraleChartresArt,
      'citadelle-calvi': module.CitadelleCalviArt,
      'cathedrale-strasbourg': module.CathedraleStrasbourgArt,
      'place-stanislas': module.PlaceStanislasArt,
      'cathedrale-amiens': module.CathedraleAmiensArt,
      'mont-saint-michel': module.MontSaintMichelArt,
    })),
  'set-3': () =>
    import('./set-3').then((module) => ({
      'abbaye-aux-hommes': module.AbbayeAuxHommesArt,
      'dune-du-pilat': module.DuneDuPilatArt,
      'phare-cordouan': module.PhareCordouanArt,
      'pont-du-gard': module.PontDuGardArt,
      'cite-carcassonne': module.CiteCarcassonneArt,
      'chateau-ducs-bretagne': module.ChateauDucsBretagneArt,
    })),
  'set-4': () =>
    import('./set-4').then((module) => ({
      'palais-des-papes': module.PalaisDesPapesArt,
      'fort-delgres': module.FortDelgresArt,
      'fort-saint-louis': module.FortSaintLouisArt,
      'iles-du-salut': module.IlesDuSalutArt,
      'piton-fournaise': module.PitonFournaiseArt,
      'ilot-mbouzi': module.IlotMbouziArt,
    })),
};

const DAY_LOADERS: Record<MonumentArtSetId, () => Promise<MonumentArtRegistry>> = {
  'set-1': () =>
    import('./set-1-day').then((module) => ({
      'tour-eiffel': module.TourEiffelDayArt,
      'basilique-fourviere': module.BasiliqueFourviereDayArt,
      'citadelle-besancon': module.CitadelleBesanconDayArt,
      'remparts-saint-malo': module.RempartsSaintMaloDayArt,
      'alignements-carnac': module.AlignementsCarnacDayArt,
      'chateau-chambord': module.ChateauChambordDayArt,
    })),
  'set-2': () =>
    import('./set-2-day').then((module) => ({
      'cathedrale-chartres': module.CathedraleChartresDayArt,
      'citadelle-calvi': module.CitadelleCalviDayArt,
      'cathedrale-strasbourg': module.CathedraleStrasbourgDayArt,
      'place-stanislas': module.PlaceStanislasDayArt,
      'cathedrale-amiens': module.CathedraleAmiensDayArt,
      'mont-saint-michel': module.MontSaintMichelDayArt,
    })),
  'set-3': () =>
    import('./set-3-day').then((module) => ({
      'abbaye-aux-hommes': module.AbbayeAuxHommesDayArt,
      'dune-du-pilat': module.DuneDuPilatDayArt,
      'phare-cordouan': module.PhareCordouanDayArt,
      'pont-du-gard': module.PontDuGardDayArt,
      'cite-carcassonne': module.CiteCarcassonneDayArt,
      'chateau-ducs-bretagne': module.ChateauDucsBretagneDayArt,
    })),
  'set-4': () =>
    import('./set-4-day').then((module) => ({
      'palais-des-papes': module.PalaisDesPapesDayArt,
      'fort-delgres': module.FortDelgresDayArt,
      'fort-saint-louis': module.FortSaintLouisDayArt,
      'iles-du-salut': module.IlesDuSalutDayArt,
      'piton-fournaise': module.PitonFournaiseDayArt,
      'ilot-mbouzi': module.IlotMbouziDayArt,
    })),
};

const LOADERS: Record<
  MonumentArtTone,
  Record<MonumentArtSetId, () => Promise<MonumentArtRegistry>>
> = {
  night: NIGHT_LOADERS,
  day: DAY_LOADERS,
};

type MonumentArtLoaders = Record<
  MonumentArtTone,
  Record<MonumentArtSetId, () => Promise<MonumentArtRegistry>>
>;

/**
 * Fabrique un chargeur mémorisé par lot : le module dynamique et le registre
 * code → composant ne sont demandés qu'une fois pour toute la durée de la page,
 * quel que soit le nombre de cartes qui affichent un monument du même lot. Un
 * échec est retiré du cache pour qu'une tentative ultérieure puisse réessayer.
 */
export function createMonumentArtLoader(loaders: MonumentArtLoaders) {
  const cache = new Map<string, Promise<MonumentArtRegistry>>();

  return function loadMonumentArtRegistry(
    tone: MonumentArtTone,
    setId: MonumentArtSetId,
  ): Promise<MonumentArtRegistry> {
    const cacheKey = `${tone}:${setId}`;
    const cached = cache.get(cacheKey);
    if (cached) return cached;

    const promise = loaders[tone][setId]().catch((error: unknown) => {
      cache.delete(cacheKey);
      throw error;
    });
    cache.set(cacheKey, promise);
    return promise;
  };
}

export const loadMonumentArtRegistry = createMonumentArtLoader(LOADERS);
