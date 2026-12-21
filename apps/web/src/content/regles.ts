import {
  CRAFT_BONUS_RATIO,
  CRAFT_THRESHOLD,
  MELT_DAILY_CAP_DEFAULT,
  MELT_SIZE,
} from '@hexamap/shared';

/**
 * Le guide public « Comment jouer ». Chaque affirmation décrit une mécanique
 * réellement implémentée ; le corps prérendu de `packages/shared/src/seo-body.ts`
 * reprend exactement ces textes, et la spec de parité le vérifie.
 */
export const REGLES = {
  eyebrow: 'Le guide',
  title: 'Les règles du jeu',
  subtitle:
    'Le ticket, la Pépite, les tableaux, L’Atelier et la collection : l’essentiel d’Hexamap, étape par étape.',
  sections: [
    {
      id: 'ticket',
      title: 'Le ticket à gratter',
      paragraphs: [
        'Chaque ticket, le Relevé Topographique, est une grille de 16 cases (4 × 4). Il s’ouvre avec quatre coups de grattoir et une case standard déjà révélée gratuitement ; avec les deux grattages bonus de la Station-service et la case voisine du Belvédère, jusqu’à huit cases sur seize peuvent être ouvertes par ticket. Le premier ticket de la découverte sans compte garantit une carte de chaque catégorie, sans case pré-révélée. Les cases non ouvertes sont abandonnées à la fin du ticket.',
        'Sous la grille : une Pépite Rare ou mieux, deux Lieux jumelés, trois Panneaux et dix cartes communes ou rues (Peu commune au mieux).',
      ],
      items: [
        'Station-service : rend deux coups de grattoir.',
        'Belvédère : révèle gratuitement une case voisine.',
        'Rénovation : élève d’un palier la prochaine carte révélée, quelle que soit sa catégorie, jusqu’à Mythique au plus ; une Commune ou une Rue gagne le différentiel du barème d’édition.',
      ],
    },
    {
      id: 'pepite',
      title: 'La Pépite et la distance de pas',
      paragraphs: [
        'Chaque case révélée annonce la distance de pas qui la sépare de la Pépite : |L1 - L2| + |C1 - C2|, soit la différence de lignes plus la différence de colonnes sur la grille 4 × 4.',
        'La distance tombe à zéro sur la case de la Pépite. Le serveur ne transmet jamais sa position ni le contenu des cases non révélées tant que le ticket est en cours.',
      ],
    },
    {
      id: 'charges',
      title: 'Le carnet de charges',
      paragraphs: [
        'Un ticket coûte une charge. Le carnet démarre avec six charges et plafonne à six ; une charge revient toutes les vingt minutes, puis la régénération s’arrête au plafond.',
        'Les charges bonus — Palmarès, parrainage, cadeau d’accueil et série de jours — s’ajoutent hors plafond, ne se régénèrent pas et se consomment avant les charges normales.',
      ],
    },
    {
      id: 'tableau',
      title: 'Les tableaux et l’alignement',
      paragraphs: [
        'Un tableau, ou une Planche, expose quatre emplacements : une Région, un Département, une Commune et une Rue. Chaque carte n’occupe que l’emplacement de sa catégorie, et une même carte peut servir dans autant de tableaux que vous le souhaitez, sans limite de tableaux ni de soumissions.',
        'Le serveur vérifie trois liens géographiques : la région contient le département, le département contient la commune, la rue existe réellement dans la commune.',
        'Chaque lien valide élève le multiplicateur : 0 lien ×1,0 ; 1 lien ×1,5 ; 2 liens ×2,5 ; 3 liens ×5,0. Le score du tableau, somme des quatre cartes multipliée, est figé à chaque écriture.',
      ],
    },
    {
      id: 'atelier',
      title: 'L’Atelier : la fusion des copies',
      paragraphs: [
        `${CRAFT_THRESHOLD} exemplaires identiques — même catégorie, même lieu, même rareté — sont consommés exactement pour produire une carte du palier supérieur. On ne fusionne que jusqu’à Légendaire : Légendaire et Mythique ne se fusionnent pas, et Mythique n’est jamais produit.`,
        `La fusion est gratuite, instantanée et déterministe. La carte produite vaut le score d’édition de son palier augmenté de ${Math.round(CRAFT_BONUS_RATIO * 100)} % de la moyenne des ${CRAFT_THRESHOLD} scores consommés.`,
        'Seules les copies en vente ou engagées dans un troc sont écartées. Une copie posée dans un tableau est consommée et élevée : la carte produite reprend sa place et le score du tableau est réécrit, une semaine déjà close étant réglée au préalable.',
        'Un refus de fusion indique toujours son motif chiffré : nombre d’exemplaires libres manquants, copies retenues en vente ou en troc, palier au plafond ou monument non fusionnable.',
        `La fonte des doublons est distincte de la fusion : ${MELT_SIZE} exemplaires libres d’une même rareté — au-delà du premier exemplaire de chaque carte — sont détruits pour une charge bonus, dans la limite de ${MELT_DAILY_CAP_DEFAULT} fontes par jour. Ne sont pas utilisées pour la fonte : les cartes verrouillées, posées dans un tableau, en vente, en troc ou aux enchères, ainsi que les monuments.`,
      ],
    },
    {
      id: 'collection',
      title: 'La collection et la rareté',
      paragraphs: [
        'Quatre catégories de cartes se collectionnent : Région, Département, Commune et Rue. Les six paliers de rareté, de Commune à Mythique, ne s’appliquent pas tous à chaque case : chaque type de case renormalise les poids sur son propre sous-ensemble — une Pépite parmi Rare ou mieux, un Lieu jumelé parmi Peu commune ou Rare, une carte commune ou rue parmi Commune ou Peu commune.',
        'La rareté d’une commune est lue dans sa population municipale INSEE ; son score suit la formule 100 × log₁₀(max(P, 10))². La rareté d’une rue est inversée : elle dépend du nombre de communes qui portent ce nom, et son score suit 3 000 ÷ (1 + log₁₀(max(N, 1))).',
        'Une région et un département n’ont pas de rareté propre : la carte reçoit le score d’édition du palier tiré, et un département y ajoute un bonus de population, round(20 × log₁₀(max(P, 10))). La rareté plafonne à Mythique ; le score, lui, n’a pas de plafond.',
      ],
    },
    {
      id: 'decouverte',
      title: 'La découverte sans compte',
      paragraphs: [
        'Un visiteur peut essayer Hexamap sans s’inscrire : il dispose de deux tickets d’essai, sans consommer de charge. Le premier garantit une carte de chaque catégorie, sans case pré-révélée.',
        'Chaque carte grattée est conservée : créez un compte ou connectez-vous pour la retrouver dans votre cabinet.',
      ],
    },
  ],
  footer: {
    navLabel: 'Liens du cabinet',
    discovery: 'Découvrir Hexamap',
    discoveryWithoutAccount: 'Découverte sans compte',
    rarete: 'Le barème des raretés',
    register: 'Créer un compte',
  },
} as const;
