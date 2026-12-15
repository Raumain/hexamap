import {
  CIRCLE_EMBLEM_MAX_LENGTH,
  CIRCLE_EMBLEM_MIN_LENGTH,
  CIRCLE_NAME_MAX_LENGTH,
  CIRCLE_NAME_MIN_LENGTH,
} from '@hexamap/shared';
import { FALLBACK_MESSAGE } from './messages';
import { SESSION } from './session';

const numberFormatter = new Intl.NumberFormat('fr-FR');

export const CERCLES = {
  eyebrow: 'SALLE · LES CERCLES',
  title: 'Les Cercles',
  subtitle:
    'Réunissez jusqu’à dix cartographes : les cartes différentes et les cartes rares acquises ensemble dans la semaine font franchir les paliers du cercle.',
  loadingSession: SESSION.loading,
  loading: 'Chargement de votre cercle…',
  loadingLeaderboard: 'Chargement du classement…',
  errorTitle: 'Impossible de lire votre cercle.',
  errorLeaderboardTitle: 'Impossible de lire le classement.',
  retry: 'Réessayer',
  tabsLabel: 'Onglets des cercles',
  tabs: {
    mine: 'Mon cercle',
    leaderboard: 'Classement',
  },
  panels: {
    mine: 'Panneau de mon cercle',
    leaderboard: 'Panneau du classement',
  },
  disabled: {
    title: 'Les cercles sont désactivés',
    description: 'Les Cercles de cartographes sont momentanément fermés. Revenez plus tard.',
  },
  empty: {
    title: 'Vous n’appartenez à aucun cercle.',
    description:
      'Créez un cercle et partagez son code d’invitation, ou rejoignez un cercle avec un code à six caractères.',
  },
  create: {
    title: 'Créer un cercle',
    nameLabel: 'Nom du cercle',
    nameHint: `De ${CIRCLE_NAME_MIN_LENGTH} à ${CIRCLE_NAME_MAX_LENGTH} caractères.`,
    nameCounter: (length: number) => `${numberFormatter.format(length)}/${CIRCLE_NAME_MAX_LENGTH}`,
    emblemLabel: 'Emblème',
    emblemHint: `Un emblème de ${CIRCLE_EMBLEM_MIN_LENGTH} à ${CIRCLE_EMBLEM_MAX_LENGTH} caractères, par exemple 🧭.`,
    emblemCounter: (length: number) =>
      `${numberFormatter.format(length)}/${CIRCLE_EMBLEM_MAX_LENGTH}`,
    submit: 'Créer le cercle',
    submitting: 'Création…',
    invalidName: `Le nom du cercle doit compter entre ${CIRCLE_NAME_MIN_LENGTH} et ${CIRCLE_NAME_MAX_LENGTH} caractères.`,
    invalidEmblem: `L’emblème doit compter entre ${CIRCLE_EMBLEM_MIN_LENGTH} et ${CIRCLE_EMBLEM_MAX_LENGTH} caractères.`,
  },
  join: {
    title: 'Rejoindre par code',
    codeLabel: 'Code d’invitation',
    codeHint: 'Six caractères, sans ambiguïté (ni I, O, 0 ni 1).',
    placeholder: 'ABCDEF',
    submit: 'Rejoindre le cercle',
    submitting: 'Adhésion…',
    invalidCode: 'Saisissez un code d’invitation à six caractères.',
  },
  header: {
    ownerLine: (pseudo: string) => `Propriétaire : ${pseudo}`,
    inviteTitle: 'Code d’invitation',
    copy: 'Copier le code',
    copied: 'Copié',
    copyFailed: 'Copie impossible. Sélectionnez le code et copiez-le.',
    copiedAnnounce: (code: string) => `Code ${code} copié dans le presse-papiers.`,
  },
  weekly: {
    title: 'Progression hebdomadaire',
    progress: (distinct: number, target: number) =>
      `${numberFormatter.format(distinct)}/${numberFormatter.format(target)} cartes différentes`,
    barLabel: (distinct: number, target: number) =>
      `Progression collective : ${numberFormatter.format(distinct)} sur ${numberFormatter.format(target)} cartes différentes`,
    rarity: {
      epiques: (count: number) =>
        `${numberFormatter.format(count)} ${count === 1 ? 'Épique' : 'Épiques'}`,
      legendaires: (count: number) =>
        `${numberFormatter.format(count)} ${count === 1 ? 'Légendaire' : 'Légendaires'}`,
      mythiques: (count: number) =>
        `${numberFormatter.format(count)} ${count === 1 ? 'Mythique' : 'Mythiques'}`,
    },
    tiersTitle: 'Paliers de la semaine',
    tierConditions: {
      distinct: (current: number, required: number) =>
        `${numberFormatter.format(Math.min(current, required))} / ${numberFormatter.format(required)} cartes différentes`,
      epiques: (current: number, required: number) =>
        `${numberFormatter.format(Math.min(current, required))} / ${numberFormatter.format(required)} ${
          required === 1 ? 'Épique' : 'Épiques'
        }`,
      legendaires: (current: number, required: number) =>
        `${numberFormatter.format(Math.min(current, required))} / ${numberFormatter.format(required)} ${
          required === 1 ? 'Légendaire' : 'Légendaires'
        }`,
      mythiques: (current: number, required: number) =>
        `${numberFormatter.format(Math.min(current, required))} / ${numberFormatter.format(required)} ${
          required === 1 ? 'Mythique' : 'Mythiques'
        }`,
    },
    tierReward: (reward: number) => `${numberFormatter.format(reward)} écus par membre`,
    tierLocked: 'À atteindre',
    claim: (reward: number) => `Réclamer ${numberFormatter.format(reward)} écus`,
    claiming: 'Réclamation…',
    claimed: 'Déjà réclamé',
    claimSuccess: (reward: number, balance: number) =>
      `Récompense de ${numberFormatter.format(reward)} écus créditée. Nouveau solde : ${numberFormatter.format(balance)} écus.`,
  },
  members: {
    title: (count: number, max: number) => `Membres (${count}/${max})`,
    ownerRole: 'Propriétaire',
    memberRole: 'Membre',
    unknownPseudo: 'Joueur sans pseudo',
    you: 'Vous',
    joinedAt: (label: string) => `Adhéré le ${label}`,
    leave: 'Quitter le cercle',
    leaveConfirmLabel: 'Confirmation du départ',
    leaveConfirmTitle: 'Quitter ce cercle ?',
    leaveConfirmBody: 'Vous ne ferez plus partie de ce cercle et ne verrez plus sa progression.',
    leaveConfirmOwnerBody:
      'Vous ne ferez plus partie de ce cercle. La propriété sera transmise au membre le plus ancien, ou le cercle sera supprimé s’il ne reste personne.',
    leaveConfirm: 'Confirmer le départ',
    leaveCancel: 'Rester dans le cercle',
    leaving: 'Départ…',
    leaveSuccess: 'Vous avez quitté le cercle.',
  },
  leaderboard: {
    title: 'Classement hebdomadaire',
    subtitle: 'Les cercles sont classés par cartes différentes de la semaine.',
    empty: 'Aucun cercle au classement pour le moment.',
    page: (page: number) => `Page ${numberFormatter.format(page)}`,
    previous: 'Précédent',
    next: 'Suivant',
    rank: (rank: number) => `Rang ${numberFormatter.format(rank)}`,
    members: (count: number) =>
      `${numberFormatter.format(count)} ${count === 1 ? 'membre' : 'membres'}`,
    cards: (distinct: number, target: number) =>
      `${numberFormatter.format(distinct)}/${numberFormatter.format(target)} cartes différentes`,
    tiersReached: (reached: number, total: number) =>
      `${numberFormatter.format(reached)}/${numberFormatter.format(total)} paliers atteints`,
    yourCircle: 'Votre cercle',
    yourRank: (rank: number) => `Votre cercle : rang ${numberFormatter.format(rank)}`,
  },
} as const;

export const CERCLES_ERRORS = {
  unreachable: 'Les cercles n’ont pas répondu. Réessayez.',
  fallback: FALLBACK_MESSAGE,
  codes: {
    CIRCLES_DISABLED: 'Les cercles de cartographes sont désactivés.',
    CIRCLE_FULL: 'Ce cercle est complet : dix membres au maximum.',
    CIRCLE_ALREADY_MEMBER: 'Vous appartenez déjà à un cercle.',
    CIRCLE_NOT_FOUND: 'Vous n’appartenez à aucun cercle.',
    CIRCLE_CODE_NOT_FOUND: 'Aucun cercle ne correspond à ce code d’invitation.',
    CIRCLE_INVALID_NAME: `Le nom du cercle doit compter entre ${CIRCLE_NAME_MIN_LENGTH} et ${CIRCLE_NAME_MAX_LENGTH} caractères.`,
    CIRCLE_INVALID_EMBLEM: `L’emblème doit compter entre ${CIRCLE_EMBLEM_MIN_LENGTH} et ${CIRCLE_EMBLEM_MAX_LENGTH} caractères.`,
    CIRCLE_GOAL_NOT_REACHED: 'Le palier demandé n’est pas encore atteint.',
    CIRCLE_REWARD_ALREADY_CLAIMED: 'La récompense de ce palier a déjà été réclamée.',
    CIRCLE_WEEK_NOT_ACTIVE: 'Cette semaine n’est pas la semaine en cours.',
    CIRCLE_TIER_UNKNOWN: 'Ce palier de cercle est inconnu.',
    CIRCLE_CODE_EXHAUSTED: 'Impossible de générer un code d’invitation unique. Réessayez.',
  } satisfies Record<string, string>,
} as const;

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Europe/Paris',
});

export function circleDateLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return dateFormatter.format(date);
}

/** Longueur en caractères d'un nom de cercle, espaces de bord retirés. */
export function circleNameLength(value: string): number {
  return Array.from(value.replace(/\s+/g, ' ').trim()).length;
}

/** Longueur en graphèmes d'un emblème, espaces de bord retirés. */
export function circleEmblemLength(value: string): number {
  const trimmed = value.trim();
  if (typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter('fr', { granularity: 'grapheme' });
    let count = 0;
    for (const _ of segmenter.segment(trimmed)) count += 1;
    return count;
  }
  return Array.from(trimmed).length;
}

/** Code d'invitation saisi : majuscules et espaces retirés. */
export function normalizeCircleCode(value: string): string {
  return value.trim().toUpperCase();
}
