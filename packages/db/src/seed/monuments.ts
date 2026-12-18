export interface MonumentSeedEntry {
  code: string;
  nom: string;
  code_departement: string;
  code_region: string;
  description: string;
  edition: string | null;
  image_url: string | null;
  image_credit: string | null;
  available_from: Date | null;
  available_to: Date | null;
}

/**
 * Semis des 24 monuments du Patrimoine (`.docs/02-database.md` §4.27).
 *
 * Les codes département et région sont les codes INSEE officiels : les 18
 * régions (métropole et cinq DROM) sont representées exactement une fois ou
 * plus. Les monuments sont une collection pure : ni rareté, ni score.
 *
 * **Arbitrage des éditions 2026.** Le tableau du plan ne marquait que trois
 * monuments « Édition 2026 » alors que le critère d'acceptation en exige
 * quatre. `basilique-fourviere` est donc la quatrième édition 2026, avec la même
 * fenêtre que les trois autres (`2026-01-01T00:00:00Z` → `2027-01-01T00:00:00Z`).
 *
 * Aucun visuel externe : `image_url` et `image_credit` restent `null` tant
 * qu'un visuel local libre n'est pas ajouté.
 */

const EDITION_2026 = {
  edition: 'Édition 2026',
  available_from: new Date('2026-01-01T00:00:00Z'),
  available_to: new Date('2027-01-01T00:00:00Z'),
} as const;

const PERMANENT = {
  edition: null,
  available_from: null,
  available_to: null,
} as const;

function monument(
  code: string,
  nom: string,
  codeDepartement: string,
  codeRegion: string,
  description: string,
  availability: typeof PERMANENT | typeof EDITION_2026 = PERMANENT,
): MonumentSeedEntry {
  return {
    code,
    nom,
    code_departement: codeDepartement,
    code_region: codeRegion,
    description,
    image_url: null,
    image_credit: null,
    ...availability,
  };
}

export const MONUMENTS_SEED: readonly MonumentSeedEntry[] = [
  monument(
    'tour-eiffel',
    'Tour Eiffel',
    '75',
    '11',
    "Tour de fer de 330 m édifiée par Gustave Eiffel pour l'Exposition universelle de 1889.",
    EDITION_2026,
  ),
  monument(
    'basilique-fourviere',
    'Basilique Notre-Dame de Fourvière',
    '69',
    '84',
    'Basilique de style romano-byzantin dominant Lyon depuis la colline de Fourvière.',
    EDITION_2026,
  ),
  monument(
    'citadelle-besancon',
    'Citadelle de Besançon',
    '25',
    '27',
    "Ouvrage militaire de Vauban inscrit à l'UNESCO sur un éperon rocheux du Doubs.",
  ),
  monument(
    'remparts-saint-malo',
    'Remparts de Saint-Malo',
    '35',
    '53',
    'Enceinte de granite de 1,8 km ceinturant la cité corsaire intra-muros.',
  ),
  monument(
    'alignements-carnac',
    'Alignements de Carnac',
    '56',
    '53',
    'Ensembles de menhirs néolithiques sur plus de 4 km, parmi les plus grands au monde.',
  ),
  monument(
    'chateau-chambord',
    'Château de Chambord',
    '41',
    '24',
    'Domaine royal de la Renaissance à escalier à double révolution et parc clos de 5 400 ha.',
  ),
  monument(
    'cathedrale-chartres',
    'Cathédrale de Chartres',
    '28',
    '24',
    'Cathédrale gothique classée au patrimoine mondial, célèbre pour ses vitraux et son labyrinthe.',
  ),
  monument(
    'citadelle-calvi',
    'Citadelle de Calvi',
    '2B',
    '94',
    'Citadelle génoise perchée au-dessus de la cité corse, dominant la baie de Calvi.',
  ),
  monument(
    'cathedrale-strasbourg',
    'Cathédrale de Strasbourg',
    '67',
    '44',
    'Cathédrale gothique à façade asymétrique et flèche de 142 m, longtemps plus haute du monde.',
  ),
  monument(
    'place-stanislas',
    'Place Stanislas',
    '54',
    '44',
    "Ensemble classé à l'UNESCO au cœur de Nancy, avec ses grilles dorées et ses pavillons.",
  ),
  monument(
    'cathedrale-amiens',
    "Cathédrale d'Amiens",
    '80',
    '32',
    'Plus vaste cathédrale gothique de France par sa surface intérieure.',
  ),
  monument(
    'mont-saint-michel',
    'Mont-Saint-Michel',
    '50',
    '28',
    'Abbaye bénédictine et village fortifié sur un îlot rocheux de la Baie.',
    EDITION_2026,
  ),
  monument(
    'abbaye-aux-hommes',
    'Abbaye aux Hommes',
    '14',
    '28',
    "Ancienne abbaye bénédictine fondée par Guillaume le Conquérant, aujourd'hui hôtel de ville de Caen.",
  ),
  monument(
    'dune-du-pilat',
    'Dune du Pilat',
    '33',
    '75',
    "Plus haute dune de sable d'Europe, environ 103 m, en bordure du bassin d'Arcachon.",
  ),
  monument(
    'phare-cordouan',
    'Phare de Cordouan',
    '33',
    '75',
    'Plus ancien phare de France encore en activité, dit « Versailles de la mer ».',
  ),
  monument(
    'pont-du-gard',
    'Pont du Gard',
    '30',
    '76',
    "Aqueduc romain à trois rangs d'arches sur le Gardon, inscrit à l'UNESCO.",
    EDITION_2026,
  ),
  monument(
    'cite-carcassonne',
    'Cité médiévale de Carcassonne',
    '11',
    '76',
    'Cité fortifiée à double enceinte et 52 tours, restaurée par Viollet-le-Duc.',
  ),
  monument(
    'chateau-ducs-bretagne',
    'Château des ducs de Bretagne',
    '44',
    '52',
    'Forteresse médiévale et palais des ducs de Bretagne au cœur de Nantes.',
  ),
  monument(
    'palais-des-papes',
    'Palais des Papes',
    '84',
    '93',
    'Forteresse gothique et résidence pontificale du XIVe siècle au bord du Rhône.',
  ),
  monument(
    'fort-delgres',
    'Fort Delgrès',
    '971',
    '01',
    'Fort militaire surplombant la ville de Basse-Terre, lié à la mémoire de Louis Delgrès.',
  ),
  monument(
    'fort-saint-louis',
    'Fort Saint-Louis',
    '972',
    '02',
    'Fort militaire construit par les Français au XVIIe siècle, dominant la rade de Fort-de-France.',
  ),
  monument(
    'iles-du-salut',
    'Îles du Salut',
    '973',
    '03',
    "Groupe de trois îles rocheuses au large de Kourou, marqué par l'histoire du bagne.",
  ),
  monument(
    'piton-fournaise',
    'Piton de la Fournaise',
    '974',
    '04',
    "Volcan bouclier actif de l'île de La Réunion, culminant à plus de 2 600 m.",
  ),
  monument(
    'ilot-mbouzi',
    'Îlot Mbouzi',
    '976',
    '06',
    'Îlot protégé de la réserve naturelle nationale de Mayotte, riche en biodiversité marine et terrestre.',
  ),
];
