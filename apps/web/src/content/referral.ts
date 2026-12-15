/**
 * Les libellés du parrainage. Les clés sont anglaises, les valeurs françaises,
 * et aucune phrase n’est écrite dans un composant. En français, `0` et `1`
 * prennent le singulier : le pluriel commence à `2`.
 */

const COUNT_FORMATTER = new Intl.NumberFormat('fr-FR');

function formatCount(value: number): string {
  return COUNT_FORMATTER.format(Math.max(0, Math.trunc(value)));
}

function plural(count: number, one: string, many: string): string {
  const safe = Math.max(0, Math.trunc(count));
  return `${formatCount(safe)} ${safe > 1 ? many : one}`;
}

export interface ReferralRulesInput {
  readonly rewardEcus: number;
  readonly bonusCharges: number;
  readonly minTickets: number;
  readonly monthlyCap: number;
}

export const REFERRAL_ROOM = {
  title: 'Parrainage',
  description: 'Invitez un joueur avec votre lien personnel.',

  linkLabel: 'Votre lien d’invitation',
  copy: 'Copier le lien',
  copied: 'Lien copié.',
  copyFailed: 'Le presse-papiers est indisponible. Sélectionnez le lien pour le copier.',

  loading: 'Chargement de votre parrainage…',
  error: 'Votre parrainage n’a pas pu être chargé.',
  retry: 'Réessayer',

  counters: {
    invitedLabel: 'Invités',
    qualifiedLabel: 'Qualifiés',
    monthLabel: 'Ce mois-ci',
    invited: (count: number): string => plural(count, 'filleul invité', 'filleuls invités'),
    qualified: (count: number): string => plural(count, 'filleul qualifié', 'filleuls qualifiés'),
    rewardedMonth: (rewarded: number, cap: number): string =>
      `${plural(rewarded, 'prime', 'primes')} sur ${formatCount(cap)}`,
  },

  rulesTitle: 'Les règles',
  rules: (input: ReferralRulesInput): readonly string[] => [
    `Chaque filleul qui gratte ${plural(input.minTickets, 'ticket distinct', 'tickets distincts')} vous rapporte ${plural(input.rewardEcus, 'écu', 'écus')}, et lui offre ${plural(input.bonusCharges, 'charge bonus', 'charges bonus')}.`,
    `Vous touchez au plus ${plural(input.monthlyCap, 'prime', 'primes')} par mois calendaire : une prime au-delà du plafond n’est ni différée au mois suivant, ni réclamable plus tard.`,
    'Aucun achat n’est requis : votre filleul s’inscrit gratuitement et gratte ses tickets.',
    'Votre code est personnel. Un filleul n’a qu’un parrain : le premier code réclamé.',
  ],

  payoutsPaused:
    'Les primes de parrainage sont momentanément suspendues. Vos filleuls déjà qualifiés et vos acquis restent enregistrés.',
  noQualifiedYet: 'Aucun filleul qualifié.',

  milestones: {
    title: 'Progression de vos filleuls',
    description: 'Chaque palier atteint par un filleul qualifié vous verse sa récompense.',
    loading: 'Chargement de la progression de vos filleuls…',
    error: 'La progression de vos filleuls n’a pas pu être chargée.',
    retry: 'Réessayer',
    empty: 'Aucun filleul qualifié à ce jour.',
    disabled:
      'Les nouveaux crédits de paliers sont momentanément suspendus. Les paliers déjà atteints restent enregistrés.',
    labels: {
      FIRST_TABLEAU: 'Premier tableau',
      STREAK_7: 'Série de 7 jours',
    } satisfies Record<'FIRST_TABLEAU' | 'STREAK_7', string>,
    reward: (definition: {
      readonly rewardKind: 'ECUS' | 'CHARGES';
      readonly rewardAmount: number;
    }): string => {
      const amount = Math.max(0, Math.trunc(definition.rewardAmount));
      if (definition.rewardKind === 'ECUS') {
        return `${formatCount(amount)} ${amount > 1 ? 'écus' : 'écu'}`;
      }
      return `${formatCount(amount)} ${amount > 1 ? 'charges' : 'charge'} bonus`;
    },
    reached: 'Atteint',
    upcoming: 'À venir',
    awardedOn: (date: string): string => `obtenu le ${date}`,
  },

  registerInvite:
    'Vous arrivez par une invitation : elle sera rattachée à votre compte dès l’inscription.',
} as const;
