import type { GeoQuestionKind } from '@hexamap/shared';
import { FALLBACK_MESSAGE } from './messages';
import { SESSION } from './session';

const numberFormatter = new Intl.NumberFormat('fr-FR');

const QUESTION_KIND_LABELS: Record<GeoQuestionKind, string> = {
  DEPARTEMENT: 'Département',
  POPULATION: 'Population',
  COMPARE: 'Comparaison',
};

const DUEL_STATUS_LABELS: Record<string, string> = {
  PENDING: 'En attente',
  TO_PLAY: 'À jouer',
  COMPLETED: 'Terminé',
  EXPIRED: 'Expiré',
  DECLINED: 'Refusé',
};

const OUTCOME_LABELS: Record<'WIN' | 'LOSS' | 'DRAW', string> = {
  WIN: 'Victoire',
  LOSS: 'Défaite',
  DRAW: 'Égalité',
};

export const DEFIS = {
  eyebrow: 'SALLE · LES DÉFIS',
  title: 'Les Défis',
  subtitle:
    'Trois questions de géographie sur les communes de France : le défi du jour rapporte des écus, le duel défie un ami à son rythme.',
  loadingSession: SESSION.loading,
  loading: 'Chargement du défi…',
  loadingDuels: 'Chargement de vos défis…',
  loadingDuel: 'Chargement du duel…',
  loadingPreview: 'Préparation des questions…',
  errorTitle: 'Impossible de lire le défi du jour.',
  errorDuelsTitle: 'Impossible de lire vos défis.',
  errorDuelTitle: 'Impossible de lire ce duel.',
  errorPreviewTitle: 'Impossible de préparer ce défi.',
  retry: 'Réessayer',
  tabsLabel: 'Onglets des défis',
  tabs: {
    daily: 'Défi du jour',
    duels: 'Mes défis',
  },
  tabsPanel: {
    daily: 'Panneau du défi du jour',
    duels: 'Panneau de mes défis',
  },
  daily: {
    heading: 'Le défi du jour',
    description:
      'Une seule tentative par jour : trois bonnes réponses rapportent 10 écus, deux en rapportent 5, moins ne rapporte rien.',
    questionCounter: (current: number, total: number) => `Question ${current} sur ${total}`,
    answered: (answered: number, total: number) => `${answered}/${total} répondues`,
    optionsLabel: 'Choisissez une réponse',
    optionLabel: (index: number, label: string) =>
      `Réponse ${String.fromCharCode(65 + index)} : ${label}`,
    next: 'Question suivante',
    previous: 'Précédent',
    submit: 'Valider',
    submitting: 'Validation…',
    resultTitle: 'Résultat du défi du jour',
    resultScore: (correctCount: number, total: number) =>
      `${correctCount} / ${total} bonnes réponses`,
    resultReward: (rewardEcus: number) =>
      rewardEcus > 0 ? `${numberFormatter.format(rewardEcus)} écus gagnés` : 'Aucun écu gagné',
    resultRewardDetail: (rewardEcus: number) =>
      rewardEcus > 0
        ? `Le crédit a été ajouté à votre réserve : +${numberFormatter.format(rewardEcus)} écus.`
        : 'Le défi est enregistré pour aujourd’hui.',
    correctionTitle: 'Les bonnes réponses',
    yourAnswer: (label: string) => `Votre réponse : ${label}`,
    correctAnswer: (label: string) => `Bonne réponse : ${label}`,
    notAnswered: 'Sans réponse',
    alreadyPlayedHint:
      'Vous avez déjà joué le défi du jour. Revenez demain pour une nouvelle série.',
    disabledTitle: 'Les défis sont désactivés',
    disabledDescription: 'Les défis du Cadastre sont momentanément fermés. Revenez plus tard.',
  },
  duels: {
    heading: 'Mes défis',
    description:
      'Les duels reçus et envoyés. Un duel ouvert expire au bout de 72 heures ; seul l’adversaire peut le jouer ou le refuser.',
    receivedTitle: 'Duels reçus',
    sentTitle: 'Duels envoyés',
    emptyReceived: 'Aucun duel reçu pour le moment.',
    emptySent: 'Aucun duel envoyé pour le moment.',
    emptyAll: 'Vous n’avez encore lancé ni reçu aucun duel.',
    challengeFriend: 'Défier un ami',
    cancelChallenge: 'Annuler',
    chooseFriendTitle: 'Choisissez un ami à défier',
    noFriends: 'Aucun ami accepté pour l’instant.',
    noFriendsHint: 'Ajoutez un ami depuis la salle Les Amis pour pouvoir le défier.',
    friendsLink: 'Ouvrir Les Amis',
    friendsLoading: 'Chargement de vos amis…',
    friendsError: 'Impossible de lire votre liste d’amis.',
    friendChoice: (pseudo: string) => `Défier ${pseudo}`,
    vs: (pseudo: string) => `contre ${pseudo}`,
    statusLabel: (status: string) => DUEL_STATUS_LABELS[status] ?? status,
    createdAt: (label: string) => `Envoyé le ${label}`,
    expiresAt: (label: string) => `Expire le ${label}`,
    scoreLine: (
      challengerPseudo: string,
      challengerScore: number | null,
      opponentPseudo: string,
      opponentScore: number | null,
    ) =>
      `${challengerPseudo} ${challengerScore ?? '—'} · ${opponentPseudo} ${opponentScore ?? '—'}`,
    play: 'Jouer le duel',
    decline: 'Refuser',
    declining: 'Refus…',
    playing: 'Envoi…',
    playTitle: (pseudo: string) => `Duel contre ${pseudo}`,
    playSubtitle: 'Répondez aux trois questions avant que le duel n’expire.',
    playOutcome: (outcome: 'WIN' | 'LOSS' | 'DRAW') => OUTCOME_LABELS[outcome],
    playReward: (rewardEcus: number) =>
      rewardEcus > 0
        ? `Vous gagnez ${numberFormatter.format(rewardEcus)} écus.`
        : 'Aucun écu gagné sur ce duel.',
    playScore: (score: number, opponentScore: number) =>
      `Votre score : ${score} / 3 · adversaire : ${opponentScore} / 3`,
    challengeTitle: (pseudo: string) => `Défier ${pseudo}`,
    challengeSubtitle:
      'Répondez d’abord aux trois questions : votre adversaire devra faire au moins aussi bien.',
    challengeSubmit: 'Envoyer le défi',
    challengeSending: 'Envoi du défi…',
    challengeSent: (pseudo: string) => `Défi envoyé à ${pseudo}.`,
    challengePending: 'En attente de réponse de votre adversaire.',
    backToList: 'Retour aux défis',
    viewDetail: 'Voir le détail',
    detailTitle: 'Détail du duel',
    detailUnavailableTitle: 'Détail indisponible',
    detailUnavailableDescription:
      'Ce duel ne propose ni questions à jouer ni correction pour le moment.',
    disabledTitle: 'Les défis sont désactivés',
    disabledDescription: 'Les duels du Cadastre sont momentanément fermés. Revenez plus tard.',
  },
  review: {
    regionLabel: 'Correction du duel',
    heading: 'La correction',
    yourScore: (correctCount: number, total: number) => `Votre score : ${correctCount} / ${total}`,
    otherScore: (pseudo: string, correctCount: number, total: number) =>
      `Score de ${pseudo} : ${correctCount} / ${total}`,
    verdictCorrect: 'Bonne réponse',
    verdictWrong: 'Mauvaise réponse',
    yourAnswer: (label: string, verdict: string) => `Votre réponse : ${label} — ${verdict}`,
    otherAnswer: (pseudo: string, label: string, verdict: string) =>
      `Réponse de ${pseudo} : ${label} — ${verdict}`,
    correctAnswer: (label: string) => `Bonne réponse : ${label}`,
    notAnswered: 'Sans réponse',
  },
} as const;

export const DEFIS_ERRORS = {
  unreachable: 'Les défis n’ont pas répondu. Réessayez.',
  fallback: FALLBACK_MESSAGE,
  codes: {
    CHALLENGE_ALREADY_PLAYED: 'Le défi du jour a déjà été joué.',
    CHALLENGE_INVALID_ANSWER: 'Une réponse est invalide. Rechargez le défi et réessayez.',
    CHALLENGE_INVALID_PREVIEW:
      'L’aperçu du défi a expiré. Relancez le défi pour obtenir de nouvelles questions.',
    DUEL_SELF: 'Vous ne pouvez pas vous défier vous-même.',
    DUEL_DAILY_LIMIT: 'Vous avez atteint la limite de défis ouverts pour aujourd’hui.',
    DUEL_ALREADY_PLAYED: 'Ce duel a déjà été joué.',
    DUEL_EXPIRED: 'Ce duel est expiré ou n’est plus ouvert.',
    DUEL_NOT_FOUND: 'Ce duel est introuvable.',
    DUEL_NOT_OPPONENT: 'Seul l’adversaire peut jouer ou refuser ce duel.',
    DUEL_NOT_PARTICIPANT: 'Ce duel ne vous concerne pas.',
    FRIEND_REQUIRED: 'Seule une amitié acceptée permet de lancer un défi.',
    GEO_CHALLENGES_DISABLED: 'Les défis du Cadastre sont désactivés.',
    USER_NOT_FOUND: 'Ce joueur est introuvable.',
  } satisfies Record<string, string>,
} as const;

export function questionKindLabel(kind: GeoQuestionKind): string {
  return QUESTION_KIND_LABELS[kind];
}

/** Statut lisible d'un duel pour le lecteur : l'adversaire voit « À jouer ». */
export function duelStatusLabel(
  status: 'PENDING' | 'COMPLETED' | 'DECLINED' | 'EXPIRED',
  isOpponent: boolean,
): string {
  if (status === 'PENDING') return isOpponent ? 'À jouer' : 'En attente';
  return DUEL_STATUS_LABELS[status] ?? status;
}

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
});

export function duelDateLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return dateFormatter.format(date);
}

/** Nom du camp adverse d'un duel pour le lecteur connecté. */
export function duelOpponentPseudo(
  duel: {
    challengerId: string;
    opponentId: string;
    challengerPseudo: string | null;
    opponentPseudo: string | null;
  },
  viewerId: string,
): string {
  if (duel.challengerId === viewerId) return duel.opponentPseudo ?? 'Adversaire';
  return duel.challengerPseudo ?? 'Adversaire';
}
