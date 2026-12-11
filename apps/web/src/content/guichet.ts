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

/**
 * Copie française du Guichet. Les familles nomment les filtres ; les dix `kind`
 * ne fournissent plus de sections : la salle range par date, pas par nature.
 */
export const GUICHIET = {
  eyebrow: 'LE GUICHIET',
  title: 'Le Guichet',
  subtitle:
    'Ce que le cabinet vous adresse : une demande d’ami, une vente conclue, une médaille frappée. Les avis restent ici quatre-vingt-dix jours.',
  loadingSession: 'Ouverture de la salle…',
  loading: 'Chargement des avis…',
  retry: 'Réessayer',
  emptyTitle: 'Le guichet est vide',
  emptyBody:
    'Les avis arriveront ici : une demande d’ami, une vente au Comptoir, une médaille frappée. Rien à dépouiller pour le moment.',
  unknownPseudo: 'un joueur',
  unknownLabel: 'une médaille',
  markAll: 'Tout marquer comme lu',
  markAllDone: (count: number) =>
    count === 1 ? '1 avis marqué comme lu.' : `${count} avis marqués comme lus.`,
  showMore: 'Afficher plus',
  families: {
    SOCIAL: 'Amitiés',
    MARKET: 'Comptoir',
    TRADE: 'Échanges',
    REWARD: 'Récompenses',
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
    unread: 'Aucun avis non lu pour le moment.',
    family: (label: string) => `Aucun avis dans « ${label} » pour le moment.`,
  },
  actions: {
    markRead: 'Marquer comme lu',
    viewPlayer: 'Voir le joueur',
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
    TRADE_OFFER: (pseudo: string) => `${pseudo} vous propose un échange.`,
    TRADE_ACCEPTED: 'Votre échange a été accepté.',
    TRADE_DECLINED: 'Votre échange a été refusé.',
    TRADE_WITHDRAWN: 'L’auteur a retiré sa proposition d’échange.',
    TRADE_EXPIRED: 'Votre échange a expiré sans réponse.',
    REFERRAL_REWARDED: (pseudo: string, ecus: number, bonusCharges: number) =>
      `${pseudo} a qualifié votre invitation : ${ecus} écus et ${bonusCharges} charge${
        bonusCharges === 1 ? '' : 's'
      } bonus.`,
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
