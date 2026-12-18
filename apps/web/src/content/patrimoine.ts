import { FALLBACK_MESSAGE } from './messages';
import { SESSION } from './session';

/**
 * Libellés français de la salle Le Patrimoine et de la planche Monument
 * (DESIGN_SYSTEM.md §8.22). Aucun texte n'est écrit en dur dans la route.
 */
export const PATRIMOINE = {
  eyebrow: 'SALLE · LE PATRIMOINE',
  title: 'Le Patrimoine',
  subtitle:
    'Réunissez les fragments du Cadastre pour ouvrir des carnets et découvrir les monuments de France.',
  loadingSession: SESSION.loading,
  loading: 'Chargement du Patrimoine…',
  errorTitle: 'Impossible de lire le Patrimoine.',
  retry: 'Réessayer',
  fragmentsTitle: 'Fragments de patrimoine',
  fragmentsLabel: (fragments: number, drawCost: number) => `${fragments}/${drawCost} fragments`,
  draw: 'Ouvrir un carnet',
  drawing: 'Ouverture du carnet…',
  drawCostHint: (drawCost: number) =>
    `Un carnet coûte ${drawCost} fragments et désigne un monument actif que vous ne possédez pas encore.`,
  insufficient: (fragments: number, drawCost: number) => {
    const missing = Math.max(0, drawCost - fragments);
    return `Il manque ${missing} fragment${missing > 1 ? 's' : ''} pour ouvrir un carnet.`;
  },
  complete: 'Vous possédez déjà tous les monuments actuellement disponibles.',
  disabledTitle: 'Le Patrimoine est désactivé.',
  disabledDescription: 'Les monuments du Patrimoine sont momentanément fermés. Revenez plus tard.',
  success: (name: string) => `Nouveau monument obtenu : ${name}.`,
  successDetail: (fragments: number, drawCost: number) =>
    `Il vous reste ${fragments}/${drawCost} fragments.`,
  gridTitle: 'Les monuments',
  gridAriaLabel: 'Grille des monuments',
  gridEmpty: 'Le catalogue des monuments est vide.',
  openDetail: (name: string) => `Voir la fiche de ${name}`,
  detailTitle: 'Fiche du monument',
  detailClose: 'Fermer',
  detailBackdropClose: 'Fermer la fiche du monument',
  ownedBadge: 'Possédé',
  missingBadge: 'À découvrir',
  descriptionLabel: 'Description',
  departmentLabel: 'Département',
  regionLabel: 'Région',
  creditLabel: 'Crédit',
  drawingAria: 'Ouverture du carnet en cours',
  reveal: {
    suspenseTitle: 'Un carnet du Patrimoine s’ouvre…',
    suspenseLine: 'Quel monument va se révéler ?',
    skip: 'Passer l’animation',
    revealedTitle: 'Nouveau monument obtenu',
    announced: (name: string) => `Nouveau monument obtenu : ${name}.`,
    continue: 'Continuer',
  },
  mode: {
    groupLabel: 'Affichage',
    night: 'Nuit',
    day: 'Jour',
    toDay: 'Passer en mode jour',
    toNight: 'Passer en mode nuit',
    lockedHint: 'Le mode jour se débloque avec ce monument.',
  },
} as const;

export const PATRIMOINE_ERRORS = {
  unreachable: 'Le Patrimoine n’a pas répondu. Réessayez.',
  fallback: FALLBACK_MESSAGE,
  codes: {
    MONUMENTS_DISABLED: 'Le Patrimoine est momentanément désactivé.',
    MONUMENTS_NOT_ENOUGH_FRAGMENTS: 'Il faut 5 fragments pour ouvrir un carnet.',
    MONUMENTS_COMPLETE: 'Vous possédez déjà tous les monuments actuellement disponibles.',
    GAME_CONFIG_MISSING: 'La configuration du Patrimoine est incomplète.',
  } satisfies Record<string, string>,
} as const;
