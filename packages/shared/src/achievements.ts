export const ACHIEVEMENT_FAMILIES = [
  'SCRATCH',
  'COLLECTION',
  'TABLEAU',
  'MARKET',
  'SOCIAL',
  'ATTENDANCE',
] as const;

export type AchievementFamily = (typeof ACHIEVEMENT_FAMILIES)[number];

// Libellés français des familles, consommés par le serveur et par l'écran des médailles.
export const ACHIEVEMENT_FAMILY_LABELS: Record<AchievementFamily, string> = {
  SCRATCH: 'Grattage',
  COLLECTION: 'Collection',
  TABLEAU: 'La Planche',
  MARKET: 'Le Comptoir',
  SOCIAL: 'Social',
  ATTENDANCE: 'Assiduité',
};

export const ACHIEVEMENT_METRICS = [
  'ticketsScratched',
  'pepitesFound',
  'mythiqueFromTicket',
  'cardsOwned',
  'regionsOwned',
  'departementsOwned',
  'communesOwned',
  'ruesOwned',
  'raritiesOwned',
  'uniqueRue',
  'tableauxCount',
  'bestMultiplierTenths',
  'bestTableauScore',
  'salesCount',
  'purchasesCount',
  'ecusEarned',
  'bestPurchase',
  'friendsAccepted',
  'profileComplete',
  'consecutiveDays',
] as const;

export type AchievementMetric = (typeof ACHIEVEMENT_METRICS)[number];

export interface AchievementDefinition {
  readonly key: string;
  readonly family: AchievementFamily;
  readonly metric: AchievementMetric;
  readonly threshold: number;
  readonly payout: number;
  readonly label: string;
  /** Absente quand elle ne ferait que reprendre le libellé. */
  readonly description?: string;
}

// Catalogue unique des médailles : aucune prime ne se modifie depuis un écran d'administration.
export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  {
    key: 'SCRATCH_FIRST_TICKET',
    family: 'SCRATCH',
    metric: 'ticketsScratched',
    threshold: 1,
    payout: 25,
    label: 'Premier ticket gratté',
  },
  {
    key: 'SCRATCH_TICKETS_10',
    family: 'SCRATCH',
    metric: 'ticketsScratched',
    threshold: 10,
    payout: 25,
    label: 'Dix tickets grattés',
  },
  {
    key: 'SCRATCH_TICKETS_50',
    family: 'SCRATCH',
    metric: 'ticketsScratched',
    threshold: 50,
    payout: 45,
    label: 'Cinquante tickets grattés',
  },
  {
    key: 'SCRATCH_TICKETS_100',
    family: 'SCRATCH',
    metric: 'ticketsScratched',
    threshold: 100,
    payout: 90,
    label: 'Cent tickets grattés',
  },
  {
    key: 'SCRATCH_TICKETS_500',
    family: 'SCRATCH',
    metric: 'ticketsScratched',
    threshold: 500,
    payout: 225,
    label: 'Cinq cents tickets grattés',
  },
  {
    key: 'SCRATCH_TICKETS_1000',
    family: 'SCRATCH',
    metric: 'ticketsScratched',
    threshold: 1000,
    payout: 455,
    label: 'Mille tickets grattés',
  },
  {
    key: 'SCRATCH_FIRST_PEPITE',
    family: 'SCRATCH',
    metric: 'pepitesFound',
    threshold: 1,
    payout: 25,
    label: 'Première Pépite',
  },
  {
    key: 'SCRATCH_PEPITES_10',
    family: 'SCRATCH',
    metric: 'pepitesFound',
    threshold: 10,
    payout: 70,
    label: 'Dix Pépites',
  },
  {
    key: 'SCRATCH_MYTHIQUE',
    family: 'SCRATCH',
    metric: 'mythiqueFromTicket',
    threshold: 1,
    payout: 180,
    label: "Une Mythique sortie d'un ticket",
  },
  {
    key: 'COLLECTION_CARDS_10',
    family: 'COLLECTION',
    metric: 'cardsOwned',
    threshold: 10,
    payout: 25,
    label: 'Dix cartes',
  },
  {
    key: 'COLLECTION_CARDS_50',
    family: 'COLLECTION',
    metric: 'cardsOwned',
    threshold: 50,
    payout: 45,
    label: 'Cinquante cartes',
  },
  {
    key: 'COLLECTION_CARDS_100',
    family: 'COLLECTION',
    metric: 'cardsOwned',
    threshold: 100,
    payout: 110,
    label: 'Cent cartes',
  },
  {
    key: 'COLLECTION_CARDS_500',
    family: 'COLLECTION',
    metric: 'cardsOwned',
    threshold: 500,
    payout: 365,
    label: 'Cinq cents cartes',
  },
  {
    key: 'COLLECTION_REGIONS_18',
    family: 'COLLECTION',
    metric: 'regionsOwned',
    threshold: 18,
    payout: 275,
    label: 'Les 18 régions',
  },
  {
    key: 'COLLECTION_DEPARTEMENTS_101',
    family: 'COLLECTION',
    metric: 'departementsOwned',
    threshold: 101,
    payout: 1260,
    label: 'Les 101 départements',
  },
  {
    key: 'COLLECTION_COMMUNES_25',
    family: 'COLLECTION',
    metric: 'communesOwned',
    threshold: 25,
    payout: 60,
    label: 'Vingt-cinq communes',
  },
  {
    key: 'COLLECTION_COMMUNES_150',
    family: 'COLLECTION',
    metric: 'communesOwned',
    threshold: 150,
    payout: 180,
    label: 'Cent cinquante communes',
  },
  {
    key: 'COLLECTION_RUES_25',
    family: 'COLLECTION',
    metric: 'ruesOwned',
    threshold: 25,
    payout: 60,
    label: 'Vingt-cinq rues',
  },
  {
    key: 'COLLECTION_RUES_150',
    family: 'COLLECTION',
    metric: 'ruesOwned',
    threshold: 150,
    payout: 180,
    label: 'Cent cinquante rues',
  },
  {
    key: 'COLLECTION_SIX_RARITIES',
    family: 'COLLECTION',
    metric: 'raritiesOwned',
    threshold: 6,
    payout: 135,
    label: 'Une carte de chaque rareté',
    description: 'Posséder au moins une carte de chacun des six paliers de rareté.',
  },
  {
    key: 'COLLECTION_UNIQUE_RUE',
    family: 'COLLECTION',
    metric: 'uniqueRue',
    threshold: 1,
    payout: 225,
    label: 'Une rue unique en France',
    description: 'Posséder une rue qui n’existe que dans une seule commune.',
  },
  {
    key: 'TABLEAU_FIRST',
    family: 'TABLEAU',
    metric: 'tableauxCount',
    threshold: 1,
    payout: 25,
    label: 'Premier tableau',
  },
  {
    key: 'TABLEAU_MULTIPLIER_15',
    family: 'TABLEAU',
    metric: 'bestMultiplierTenths',
    threshold: 15,
    payout: 25,
    label: 'Multiplicateur ×1,5',
  },
  {
    key: 'TABLEAU_MULTIPLIER_25',
    family: 'TABLEAU',
    metric: 'bestMultiplierTenths',
    threshold: 25,
    payout: 45,
    label: 'Multiplicateur ×2,5',
  },
  {
    key: 'TABLEAU_MULTIPLIER_50',
    family: 'TABLEAU',
    metric: 'bestMultiplierTenths',
    threshold: 50,
    payout: 135,
    label: 'Multiplicateur ×5',
    description: 'Atteindre l’alignement complet, un multiplicateur de ×5.',
  },
  {
    key: 'TABLEAU_SCORE_5000',
    family: 'TABLEAU',
    metric: 'bestTableauScore',
    threshold: 5000,
    payout: 45,
    label: 'Tableau à 5 000 points',
  },
  {
    key: 'TABLEAU_SCORE_10000',
    family: 'TABLEAU',
    metric: 'bestTableauScore',
    threshold: 10000,
    payout: 135,
    label: 'Tableau à 10 000 points',
  },
  {
    key: 'TABLEAU_SCORE_15000',
    family: 'TABLEAU',
    metric: 'bestTableauScore',
    threshold: 15000,
    payout: 365,
    label: 'Tableau à 15 000 points',
  },
  {
    key: 'MARKET_FIRST_SALE',
    family: 'MARKET',
    metric: 'salesCount',
    threshold: 1,
    payout: 25,
    label: 'Première vente',
  },
  {
    key: 'MARKET_FIRST_PURCHASE',
    family: 'MARKET',
    metric: 'purchasesCount',
    threshold: 1,
    payout: 25,
    label: 'Premier achat',
  },
  {
    key: 'MARKET_SALES_10',
    family: 'MARKET',
    metric: 'salesCount',
    threshold: 10,
    payout: 45,
    label: 'Dix ventes',
  },
  {
    key: 'MARKET_SALES_100',
    family: 'MARKET',
    metric: 'salesCount',
    threshold: 100,
    payout: 275,
    label: 'Cent ventes',
  },
  {
    key: 'MARKET_ECUS_EARNED_10000',
    family: 'MARKET',
    metric: 'ecusEarned',
    threshold: 10000,
    payout: 180,
    label: '10 000 écus gagnés en ventes',
    description: 'Gagner 10 000 écus de ventes au Comptoir.',
  },
  {
    key: 'MARKET_PURCHASE_1000',
    family: 'MARKET',
    metric: 'bestPurchase',
    threshold: 1000,
    payout: 25,
    label: 'Un achat à 1 000 écus',
  },
  {
    key: 'SOCIAL_FIRST_FRIEND',
    family: 'SOCIAL',
    metric: 'friendsAccepted',
    threshold: 1,
    payout: 25,
    label: 'Premier ami',
  },
  {
    key: 'SOCIAL_FRIENDS_10',
    family: 'SOCIAL',
    metric: 'friendsAccepted',
    threshold: 10,
    payout: 45,
    label: 'Dix amis',
  },
  {
    key: 'SOCIAL_FRIENDS_50',
    family: 'SOCIAL',
    metric: 'friendsAccepted',
    threshold: 50,
    payout: 180,
    label: 'Cinquante amis',
  },
  {
    key: 'SOCIAL_FRIENDS_100',
    family: 'SOCIAL',
    metric: 'friendsAccepted',
    threshold: 100,
    payout: 455,
    label: 'Cent amis',
  },
  {
    key: 'SOCIAL_PROFILE_COMPLETE',
    family: 'SOCIAL',
    metric: 'profileComplete',
    threshold: 1,
    payout: 25,
    label: 'Profil public complet',
  },
  {
    key: 'ATTENDANCE_7_DAYS',
    family: 'ATTENDANCE',
    metric: 'consecutiveDays',
    threshold: 7,
    payout: 65,
    label: 'Sept jours consécutifs',
  },
  {
    key: 'ATTENDANCE_30_DAYS',
    family: 'ATTENDANCE',
    metric: 'consecutiveDays',
    threshold: 30,
    payout: 275,
    label: 'Trente jours consécutifs',
  },
];

export const ACHIEVEMENT_PAYOUT_TOTAL = ACHIEVEMENTS.reduce(
  (total, achievement) => total + achievement.payout,
  0,
);

// Une métrique `null` signifie « inconnue » : la médaille concernée reste verrouillée.
export type AchievementMetrics = { readonly [M in AchievementMetric]: number | null };

export function achievementsByFamily(): ReadonlyArray<{
  family: AchievementFamily;
  label: string;
  achievements: readonly AchievementDefinition[];
}> {
  return ACHIEVEMENT_FAMILIES.map((family) => ({
    family,
    label: ACHIEVEMENT_FAMILY_LABELS[family],
    achievements: ACHIEVEMENTS.filter((achievement) => achievement.family === family),
  }));
}

export function achievementProgress(metrics: AchievementMetrics): Record<string, number | null> {
  const progress: Record<string, number | null> = {};
  for (const achievement of ACHIEVEMENTS) {
    progress[achievement.key] = metrics[achievement.metric];
  }
  return progress;
}

export function newlyEarned(
  metrics: AchievementMetrics,
  unlocked: ReadonlySet<string>,
): AchievementDefinition[] {
  return ACHIEVEMENTS.filter((achievement) => {
    if (unlocked.has(achievement.key)) return false;
    const value = metrics[achievement.metric];
    return value !== null && value >= achievement.threshold;
  });
}

/** Seules les amitiés ACCEPTED comptent (Archi §2.9) ; PENDING et DECLINED sont ignorées. */
export function countAcceptedFriends(statuses: readonly string[]): number {
  return statuses.filter((status) => status === 'ACCEPTED').length;
}
