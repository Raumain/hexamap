import { type Category, type DisplayCategory, isMonument } from '@hexamap/shared';
import { SESSION } from './session';
/** Les libellés de rareté appartiennent au domaine : une seule source. */

/** Les quatre catégories de jeu gardent leurs libellés ; `MONUMENT` n'y entre pas. */
export const CATEGORY_LABELS: Record<Category, string> = {
  REGION: 'Région',
  DEPARTEMENT: 'Département',
  COMMUNE: 'Commune',
  RUE: 'Rue',
};

/** Libellé centralisé de la catégorie d'affichage Monument. */
const MONUMENT_LABEL = 'Monument';

/** Libellé d'une catégorie de carte possédée, y compris `MONUMENT`. */
export function categoryLabelOf(category: DisplayCategory): string {
  return isMonument(category) ? MONUMENT_LABEL : CATEGORY_LABELS[category];
}

export const STATUS_LABELS: Record<'ACTIVE' | 'EXHAUSTED' | 'EXPIRED', string> = {
  ACTIVE: 'En cours',
  EXHAUSTED: 'Terminé',
  EXPIRED: 'Expiré',
};

export type PanelKind = 'STATION' | 'BELVEDERE' | 'RENOVATION';

export interface PanelContent {
  label: string;
  description: string;
  /** Tracé SVG (viewBox 24×24, rendu en trait) — purement décoratif. */
  icon: string;
}

export const PANEL_CONTENT: Record<PanelKind, PanelContent> = {
  STATION: {
    label: 'Station-service',
    description: '+2 grattages.',
    icon: 'M5 21h14M8 21V9a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v12M9 4h6l-1 3h-4Z',
  },
  BELVEDERE: {
    label: 'Belvédère',
    description: 'Une case voisine révélée gratuitement.',
    icon: 'M4 8V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v3M16 8V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v3M2 12a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2ZM14 12a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2ZM12 10v9',
  },
  RENOVATION: {
    label: 'Rénovation',
    description: '+1 palier de rareté sur la prochaine carte.',
    icon: 'M15 12l-8.5 8.5a2.12 2.12 0 1 1-3-3L12 9M18 15l4-4M21.5 11.5l-1.9-1.9a2 2 0 0 0-2.8 0l-4.8 4.8',
  },
};

export const TICKET = {
  title: 'Le Relevé Topographique',
  subtitle: 'Grattez les cases pour révéler des cartes, des panneaux et la Pépite.',
  loadingSession: SESSION.loading,
  loading: 'Chargement du ticket…',
  emptyTitle: 'Aucun ticket actif.',
  emptyDescription: 'Obtenez un ticket pour commencer à gratter.',
  getTicket: 'Obtenir un ticket',
  exhaustedTitle: 'Ticket terminé',
  exhaustedDescription:
    'Les cartes révélées rejoignent votre collection ; les cases non ouvertes sont abandonnées à la fin du ticket.',
  newTicket: 'Ouvrir un nouveau ticket',
  notCurrent: "Ce ticket n'est plus votre ticket actif.",
  goToCurrent: 'Reprendre le ticket actif',
  gridAriaLabel: 'Grille du ticket',
  renovationPending: 'Rénovation en attente : la prochaine carte gagne un palier.',
  treasureFound: 'Pépite trouvée !',
  treasureFoundLink: 'Voir la collection',
  treasureEyebrow: 'Découverte',
  treasureFallbackName: 'Pépite',
  treasureModalLink: 'Ranger dans le cadastre',
  atlasLink: 'Voir sur la carte',
  cellDialogEyebrow: 'Détail de la case',
  cellDialogClose: 'Fermer',
  cellDialogCardFallback: 'Carte',
  closeModal: 'Fermer',
  retry: 'Réessayer',
  soundOn: 'Activer les retours sonores',
  soundOff: 'Couper les retours sonores',
  distanceHelpTitle: 'Repérer la Pépite',
  distanceHelpBody:
    'Chaque case révélée indique sa distance à la Pépite : différence de lignes + différence de colonnes. Recoupez plusieurs distances : la seule case compatible avec toutes est la Pépite (0 pas).',
  distanceHelpAriaLabel: 'Aide pour repérer la Pépite',
  distanceHelpExampleLabel: 'Exemple : distances autour de la Pépite ; la case 0 est la Pépite.',
  distanceHelpExampleCaption: 'Exemple : 0 = Pépite',
  missedTreasureBadge: 'Pépite manquée',
};

/** Bilan de la Pépite affiché à la fin d'un ticket terminé. */
export function bilanPepiteLabel(
  treasureFound: boolean,
  treasureIndex: number | null,
): string | null {
  if (treasureIndex === null) return null;
  return treasureFound
    ? `Pépite trouvée en case R${treasureIndex + 1}.`
    : `Pépite manquée : elle se cachait en case R${treasureIndex + 1}. Recoupez les distances de vos cases révélées pour la repérer au prochain ticket.`;
}

/** Nom accessible de la case mise en évidence quand la Pépite a été manquée. */
export function missedTreasureCellLabel(index: number): string {
  return `Case ${index + 1} : la Pépite se cachait ici.`;
}

export function scrapesLabel(count: number): string {
  return count === 1 ? '1 grattage restant' : `${count} grattages restants`;
}

function _cellLabel(index: number): string {
  return `Case ${index + 1} à gratter`;
}

export function revealedCellLabel(index: number, name: string, edition?: string | null): string {
  return edition
    ? `Agrandir la case ${index + 1} — ${name}, ${edition}`
    : `Agrandir la case ${index + 1} — ${name}`;
}

export function lockedCellLabel(index: number): string {
  return `Case ${index + 1} : verrouillée`;
}

export function distanceLabel(distance: number): string {
  return distance === 0 ? 'Pépite' : `${distance} pas`;
}

export function distanceAriaLabel(distance: number): string {
  return distance === 0
    ? 'Distance à la pépite : aucune, vous y êtes.'
    : `Distance à la pépite : ${distance} pas.`;
}

export function revealAnnouncement(index: number, name: string): string {
  return `Case ${index + 1} révélée : ${name}.`;
}

export const CHARGES = {
  title: 'Carnet de charges',
  empty: 'Aucune charge disponible',
  nextCharge: 'Prochaine charge dans',
  disabledReason: 'Prochaine charge à venir.',
};

export function chargesLabel(count: number, cap: number): string {
  return count === 1 ? `1 charge sur ${cap}` : `${count} charges sur ${cap}`;
}

/** Le total du carnet est la somme des deux seaux ; le détail bonus a sa propre ligne. */
export function chargesSummaryLabel(charges: number, bonus: number): string {
  const total = charges + bonus;
  return total === 1 ? '1 charge au total' : `${total} charges au total`;
}

export function bonusChargesLabel(count: number): string {
  return count === 1 ? '1 charge bonus' : `${count} charges bonus`;
}
