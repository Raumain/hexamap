import type { NotificationFamily } from '@hexamap/shared';

/** Le montant écrit dans une phrase de vente ou d'achat. */
function amountWord(price: number | null): string {
  return price === null ? 'pour un prix convenu' : `pour ${price} écus`;
}

/** « (Rare) » quand la rareté est connue, rien sinon. */
function rarityGroup(label: string | null): string {
  return label === null ? '' : ` (${label})`;
}

/** « à pseudo » quand le joueur est nommé, rien sinon. */
function toPlayer(pseudo: string | null): string {
  return pseudo === null ? '' : ` à ${pseudo}`;
}

/** « 1 écu » / « 5 écus ». */
function ecusCount(amount: number): string {
  return `${amount} ${amount === 1 ? 'écu' : 'écus'}`;
}

/** « 1 charge bonus » / « 2 charges bonus ». */
function bonusChargeCount(count: number): string {
  return `${count} ${count === 1 ? 'charge' : 'charges'} bonus`;
}

/**
 * Copie française du Guichet. Les familles nomment les filtres ; les dix `kind`
 * ne fournissent plus de sections : la salle range par date, pas par nature.
 */
export const GUICHIET = {
  title: 'Le Guichet',
  subtitle:
    'Ce que le cabinet vous adresse : une demande d’ami, une vente conclue, une médaille frappée. Les avis sont conservés quatre-vingt-dix jours.',
  loadingSession: 'Ouverture de la salle…',
  loading: 'Chargement des avis…',
  retry: 'Réessayer',
  emptyTitle: 'Le guichet est vide',
  emptyBody: 'Rien à dépouiller.',
  unknownPseudo: 'un joueur',
  unknownLabel: 'une médaille',
  unknownMilestone: 'un palier de parrainage',
  markAll: 'Tout marquer comme lu',
  markAllDone: (count: number) =>
    count === 1 ? '1 avis marqué comme lu.' : `${count} avis marqués comme lus.`,
  showMore: 'Afficher plus',
  families: {
    SOCIAL: 'Amitiés',
    MARKET: 'Comptoir',
    TRADE: 'Échanges',
    REWARD: 'Récompenses',
    SYSTEM: 'Signalements',
  } satisfies Record<NotificationFamily, string>,
  filters: {
    label: 'Filtrer les avis',
    all: 'Tout',
    unread: 'Non lues',
  },
  buckets: {
    today: 'Aujourd’hui',
    week: 'Ces 7 jours',
    older: 'Plus tôt',
  },
  emptyFilter: {
    unread: 'Aucun avis non lu.',
    family: (label: string) => `Aucun avis dans « ${label} ».`,
    announce: (label: string) => `Filtre « ${label} » : aucun avis.`,
  },
  actions: {
    markRead: 'Marquer comme lu',
    viewPlayer: 'Voir le joueur',
    viewMarket: 'Voir le Comptoir',
    viewIssue: 'Voir l’issue',
  },
  descriptions: {
    FRIEND_REQUEST: (pseudo: string) => `${pseudo} vous demande en ami.`,
    FRIEND_ACCEPTED: (pseudo: string) => `${pseudo} a accepté votre demande d’ami.`,
    ACHIEVEMENT: (label: string, payout: number | null) =>
      payout === null || payout === 0
        ? `Médaille obtenue : ${label}.`
        : `Médaille obtenue : ${label} — ${payout} écus versés.`,
    MARKET_SOLD: (
      price: number | null,
      buyerPseudo: string | null,
      cardName: string | null,
      rarityLabel: string | null,
    ) => {
      const card =
        cardName === null
          ? 'Une carte de votre Comptoir'
          : `Votre carte « ${cardName} »${rarityGroup(rarityLabel)}`;
      return `${card} est partie${toPlayer(buyerPseudo)} ${amountWord(price)}.`;
    },
    MARKET_BOUGHT: (
      price: number | null,
      sellerPseudo: string | null,
      cardName: string | null,
      rarityLabel: string | null,
    ) => {
      const card =
        cardName === null ? 'une carte du Comptoir' : `« ${cardName} »${rarityGroup(rarityLabel)}`;
      return `Vous avez acheté ${card}${toPlayer(sellerPseudo)} ${amountWord(price)}.`;
    },
    WISHLIST_MATCH: (
      cardName: string | null,
      rarityLabel: string | null,
      price: number | null,
      sellerPseudo: string | null,
    ) => {
      const card =
        cardName === null ? 'Une carte' : `La carte « ${cardName} »${rarityGroup(rarityLabel)}`;
      return `${card} que vous souhaitez est en vente au Comptoir${toPlayer(sellerPseudo)} ${amountWord(price)}.`;
    },
    TRADE_OFFER: (pseudo: string) => `${pseudo} vous propose un échange.`,
    TRADE_ACCEPTED: 'Votre échange a été accepté.',
    TRADE_DECLINED: 'Votre échange a été refusé.',
    TRADE_WITHDRAWN: 'L’auteur a retiré sa proposition d’échange.',
    TRADE_EXPIRED: 'Votre échange a expiré sans réponse.',
    DUEL_RECEIVED: (pseudo: string) => `${pseudo} vous a lancé un duel géographique.`,
    REFERRAL_REWARDED: (pseudo: string, ecus: number, bonusCharges: number) =>
      `${pseudo} a qualifié votre invitation : ${ecus} écus et ${bonusCharges} charge${
        bonusCharges === 1 ? '' : 's'
      } bonus.`,
    DAILY_REWARD: (
      reward: string | null,
      ecus: number | null,
      bonusCharges: number | null,
    ): string => {
      if (reward === 'ALL_QUESTS') {
        return ecus === null || ecus <= 0
          ? 'Bonus complet des quêtes du jour réclamé.'
          : `Bonus complet des quêtes du jour : ${ecusCount(ecus)} versé${ecus > 1 ? 's' : ''}.`;
      }
      if (reward === 'STREAK_7') {
        return bonusCharges === null || bonusCharges <= 0
          ? 'Palier de série atteint.'
          : `Palier de série atteint : ${bonusChargeCount(bonusCharges)}.`;
      }
      return 'Récompense quotidienne reçue.';
    },
    COMPLETION_REWARD: (
      kind: string | null,
      nom: string | null,
      ecus: number | null,
      palier: number | null,
    ): string => {
      const territory =
        kind === 'REGION' ? 'Région' : kind === 'DEPARTEMENT' ? 'Département' : 'Territoire';
      const subject = nom === null ? territory : `${territory} : ${nom}`;
      const heading =
        palier === null
          ? `Récompense de complétion — ${subject}`
          : `Palier ${palier} % atteint — ${subject}`;
      if (ecus === null || ecus <= 0) {
        return `${heading}.`;
      }
      return `${heading} — ${ecusCount(ecus)} versé${ecus > 1 ? 's' : ''}.`;
    },
    REFERRAL_MILESTONE: (
      pseudo: string,
      label: string,
      ecus: number | null,
      bonusCharges: number | null,
    ): string => {
      const reached = `${pseudo} a atteint « ${label} »`;
      if (ecus !== null && ecus > 0) {
        return `${reached} : ${ecusCount(ecus)} versé${ecus > 1 ? 's' : ''}.`;
      }
      if (bonusCharges !== null && bonusCharges > 0) {
        return `${reached} : ${bonusChargeCount(bonusCharges)} versée${bonusCharges > 1 ? 's' : ''}.`;
      }
      return `${reached}.`;
    },
    FEEDBACK_ISSUE: (hasLink: boolean) =>
      hasLink
        ? 'Votre signalement a été transmis. Retrouvez l’issue sur GitHub.'
        : 'Votre signalement a été transmis.',
    unknown: 'Un avis est arrivé au guichet.',
  },
  when: {
    now: 'à l’instant',
    minutes: (count: number) => (count === 1 ? 'il y a 1 minute' : `il y a ${count} minutes`),
    hours: (count: number) => (count === 1 ? 'il y a 1 heure' : `il y a ${count} heures`),
    days: (count: number) => (count === 1 ? 'il y a 1 jour' : `il y a ${count} jours`),
  },
  unreadSuffix: (count: number) => (count === 1 ? 'non lue' : 'non lues'),
  countLabel: (count: number) => `${count} avis`,
  readLabel: 'lu',
  unreadLabel: 'non lue',
  feedback: {
    markedOne: 'Avis marqué comme lu.',
  },
  bell: {
    label: 'Le Guichet',
    labelUnavailable: 'Le Guichet, notifications indisponibles',
    announceUnavailable: 'Notifications indisponibles.',
    labelUnread: (count: number) => `Le Guichet, ${count} non lues`,
    announce: (count: number) =>
      count === 0
        ? 'Aucune notification non lue.'
        : count === 1
          ? '1 notification non lue.'
          : `${count} notifications non lues.`,
    cap: 99,
  },
} as const;
