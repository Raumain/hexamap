// Vitrine publique du cabinet. Page de présentation rendue hors coquille : elle
// porte son propre en-tête, son `<main>` et son pied. Aucune donnée serveur n'y
// est lue, seuls des exemples figés de planches.

import { FRANCE_COMMUNE_COUNT_LABEL } from '@hexamap/shared';

export const HOME_PAGE = {
  brand: 'Hexamap',
  brandTagline: 'Cabinet de cartographie',

  eyebrow: 'La vitrine du cabinet',
  title: 'La France se collectionne, case par case.',
  subtitle:
    'Un carnet de six charges, une charge rendue toutes les vingt minutes. Seize cases, une Pépite, et des milliers de lieux réels — régions, départements, communes, rues — à réunir en tableaux.',
  primaryCta: 'Ouvrir le cabinet',
  resumeCta: 'Reprendre la partie',
  guestCta: 'Continuer la découverte',
  heroCaption: 'Exemples de planches : une région, un département, une commune et une rue.',
  heroPlates: [
    {
      type: 'REGION',
      rarity: 'MYTHIQUE',
      name: 'Bretagne',
      score: 3500,
      refCode: '53',
      blasonUrl: '/blasons/regions/53.svg',
    },
    {
      type: 'DEPARTEMENT',
      rarity: 'EPIQUE',
      name: 'Finistère',
      score: 1250,
      refCode: '29',
      blasonUrl: '/blasons/departements/29.svg',
    },
    {
      type: 'COMMUNE',
      rarity: 'LEGENDAIRE',
      name: 'Quimper',
      score: 2450,
      refCode: '29232',
      blasonUrl: '/blasons/communes/29232.svg',
    },
    {
      type: 'RUE',
      rarity: 'RARE',
      name: 'Rue des Écoles',
      score: 1000,
      refCode: '—',
      blasonUrl: null,
    },
  ],

  gestureEyebrow: 'Salle I · Le Relevé',
  gestureTitle: 'Le Relevé Topographique',
  gestureSubtitle: 'Le déroulé d’un ticket, du premier coup de grattoir à la dernière case.',
  gestureSteps: [
    {
      title: 'Quatre coups de grattoir',
      body: 'La grille est un carré de 4 × 4 de seize cases. Chaque ticket s’ouvre avec quatre coups de grattoir et une case standard déjà révélée gratuitement ; avec les deux grattages bonus de la Station-service et la case voisine du Belvédère, jusqu’à huit cases sur seize peuvent être ouvertes par ticket. Le premier ticket de la découverte sans compte garantit une carte de chaque catégorie, sans case pré-révélée. Les cases non ouvertes sont abandonnées à la fin du ticket.',
    },
    {
      title: 'La Pépite et son contenu',
      body: 'Sous la grille : une Pépite Rare ou mieux, deux Lieux jumelés, trois Panneaux et dix cartes communes ou rues (Peu commune au mieux). Chaque case révélée annonce la distance de pas |L1 - L2| + |C1 - C2| qui reste jusqu’à la Pépite.',
    },
    {
      title: 'Les Panneaux',
      body: 'Station-Service rend deux coups de grattoir. Belvédère révèle gratuitement une case voisine. Rénovation élève d’un palier la prochaine carte révélée, quelle que soit sa catégorie, jusqu’à Mythique au plus ; une Commune ou une Rue gagne le différentiel du barème d’édition.',
    },
    {
      title: 'Le carnet de charges',
      body: 'Six charges en réserve au départ, et six au plafond : une charge revient toutes les vingt minutes, puis la régénération s’arrête au plafond. Les charges bonus — Palmarès, parrainage, cadeau d’accueil et série de jours — s’ajoutent hors plafond, ne se régénèrent pas et se consomment avant les charges normales.',
    },
  ],

  categoriesEyebrow: 'Le barème · Les quatre catégories',
  categoriesTitle: 'Quatre façons de tenir un territoire',
  categories: [
    {
      type: 'REGION',
      title: 'Les 18 régions',
      body: 'Chaque région tombe dans une édition de rareté, du gris au rouge.',
      detail: '200 à 3 500 points selon l’édition',
    },
    {
      type: 'DEPARTEMENT',
      title: 'Les 101 départements',
      body: 'Même échelle d’éditions, avec un bonus de population.',
      detail: '200 à 3 500 points d’édition, bonus de population en plus',
    },
    {
      type: 'COMMUNE',
      title: `Les ${FRANCE_COMMUNE_COUNT_LABEL} communes`,
      body: 'La rareté et le score suivent la population municipale de l’INSEE.',
      detail: 'Environ 100 à 3 600 points selon la population',
    },
    {
      type: 'RUE',
      title: 'Les rues de France',
      body: 'La rareté est inversée : un nom de voie unique vaut plus qu’un boulevard.',
      detail: 'Jusqu’à 3 000 points pour un odonyme unique',
    },
  ],
  categoriesNote:
    'Le panneau Rénovation élève d’un palier la prochaine carte révélée, quelle que soit sa catégorie, sans dépasser Mythique : une Commune ou une Rue gagne le différentiel du barème d’édition, une Région ou un Département prend directement l’édition supérieure.',

  atlasEyebrow: 'Salle VIII · Le Grand Levé',
  atlasTitle: 'La France se dessine depuis vos cartes',
  atlasBody:
    'L’Atlas compose la carte de France à partir des lieux que vous possédez déjà : chaque département, chaque commune rapproche la couverture du pays. La descente est guidée, de la région au département puis à la commune, et la couverture par département devient un objectif à tenir.',
  atlasCta: 'Ouvrir le cabinet',
  atlasRegionsLink: 'Explorer les régions',
  atlasLevels: [
    { label: 'Régions', value: '18' },
    { label: 'Départements', value: '101' },
    { label: 'Communes', value: FRANCE_COMMUNE_COUNT_LABEL },
  ],

  synergyEyebrow: 'Salle III · La Planche',
  synergyTitle: 'Quatre cartes, un seul territoire',
  synergyBody:
    'Un tableau expose quatre emplacements : une région, un département, une commune et une rue. Une carte n’occupe que l’emplacement de sa catégorie ; en revanche, une même carte peut servir dans autant de tableaux que vous le souhaitez, sans limite de tableaux ni de soumissions. Chaque lien géographique réel est vérifié, puis multiplie le total.',
  synergyLinks: [
    'La région contient le département',
    'Le département contient la commune',
    'La commune possède réellement cette rue',
    'Le score du tableau — la somme des quatre cartes multipliée par le multiplicateur — est figé à chaque écriture',
  ],
  synergyMultipliers: [
    { links: '0 lien', value: '×1,0' },
    { links: '1 lien', value: '×1,5' },
    { links: '2 liens', value: '×2,5' },
    { links: '3 liens', value: '×5,0' },
  ],

  palmaresEyebrow: 'Salle IX · Le Palmarès',
  palmaresTitle: 'Trois classements, trois façons d’être distingué',
  palmaresBody:
    'Le Palmarès se consulte en trois onglets : le Jour, la Semaine et le Thème. Les récompenses sont versées à la clôture de la période — le lendemain pour le jour, la semaine suivante pour les deux classements hebdomadaires — jamais pendant qu’elle court. Les podiums passés restent consultables dans les archives.',
  palmaresTabs: [
    {
      name: 'Le Jour',
      period: 'Journée',
      body: 'Chaque joueur est classé avec sa meilleure carte grattée de la journée. La journée se remet à zéro chaque nuit à minuit UTC (1 h du matin en hiver, 2 h en été, heure de Paris). Les ex æquo du sommet reçoivent 10 écus chacun et le badge OR.',
    },
    {
      name: 'La Semaine',
      period: 'Semaine, du lundi au dimanche',
      body: 'Une entrée par joueur : son meilleur tableau éligible. La semaine se remet à zéro le lundi à minuit UTC (1 h du matin en hiver, 2 h en été, heure de Paris). Le podium est récompensé à partir de trois joueurs distincts — 60, 30 et 10 écus ; 3, 1 et 0 charges bonus ; badges OR, ARGENT et BRONZE.',
    },
    {
      name: 'Le Thème',
      period: 'Semaine, nouveau thème chaque semaine',
      body: 'Deux types distincts parmi Région, Département et Commune — les rues sont exclues — avec une lettre initiale par type : par exemple « Région en P ou Q · Département en A ». Un tableau participe si, pour chaque type contraint, il contient une carte dont le nom commence par l’une des lettres, casse et accents ignorés, sans obligation que les deux lieux soient dans la même région. Quand une lettre compte trop peu de lieux, une seconde est ajoutée (« X ou Y »). Podium : 75, 45 et 25 écus ; 4, 2 et 1 charges bonus ; badges OR, ARGENT et BRONZE. Aucun rattrapage rétroactif.',
    },
  ],
  palmaresRules: [
    'Dans les deux classements hebdomadaires, une composition couronnée en S reste inéligible en S et S+1 ; elle redevient éligible la troisième semaine, en S+2.',
    'La couronne est personnelle : elle suit le joueur, pas la carte.',
    'Les podiums des semaines passées sont archivés et consultables.',
  ],

  atelierEyebrow: 'Salle X · L’Atelier',
  atelierTitle: 'La fusion des copies',
  atelierBody:
    'Trois copies identiques — même catégorie, même lieu, même rareté — peuvent être fusionnées ensemble. Les trois copies sont consommées exactement, et l’Atelier en produit une seule carte, d’un palier de rareté supérieur, sans jamais dépasser Légendaire : une Mythique ne s’obtient pas par la fusion.',
  atelierSteps: [
    'La fusion est gratuite, instantanée et déterministe : les mêmes trois copies donnent toujours la même carte, marquée du sceau de fusion.',
    'Le score de la carte produite vaut le score d’édition du palier visé, augmenté de 60 % de la moyenne des trois scores consommés.',
    'Une copie engagée dans un tableau peut être fusionnée : la carte produite reprend sa place et le score du tableau est réécrit. Une semaine déjà close est réglée avant cette réécriture.',
  ],
  atelierCta: 'Ouvrir le cabinet',

  cabinetEyebrow: 'Autour du cabinet',
  cabinetTitle: 'Médailles, parrainage et marché',
  cabinetBody:
    'Le cabinet se découvre aussi par ses à-côtés : des médailles pour la collection et les exploits, un parrainage entre joueurs, et un marché actif pour les exemplaires en double.',
  cabinetBlocks: [
    {
      title: 'Les médailles',
      body: '41 médailles récompensent la collection et les exploits. Leurs primes, uniques, cumulent 6 480 écus.',
    },
    {
      title: 'Le parrainage',
      body: 'Chaque joueur dispose d’un code personnel de 10 caractères. Le filleul le réclame dans les 7 jours ; le parrainage est qualifié après 6 tickets distincts grattés. Le parrain reçoit alors 50 écus et le filleul 1 charge bonus, dans la limite de 10 filleuls par mois calendaire.',
    },
    {
      title: 'Le marché',
      body: 'Le marché est actif : on peut vendre un exemplaire explicitement choisi. Dans un groupe de doublons, le représentant est l’exemplaire au meilleur score.',
    },
  ],

  metalsEyebrow: 'Le barème · Les six métaux',
  metalsTitle: 'Six métaux, six raretés',
  metalsBody:
    'Ces six poids de base sont renormalisés selon le type de case : une Pépite tire parmi Rare ou mieux, un Lieu jumelé parmi Peu commune ou Rare, une carte commune ou rue parmi Commune ou Peu commune.',
  metalsLink: 'Le barème complet des raretés',
  rulesLink: 'Les règles du jeu',

  footerTagline: 'La France en cartes',
  footerSources:
    'Sources : Etalab (Licence Ouverte 2.0), Base Adresse Nationale, INSEE, IGN, Wikimedia Commons.',
  footerLegalLabel: 'Informations légales',
  footerCta: 'Revenir à l’accueil',
} as const;
