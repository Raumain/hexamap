import type { TableauSlot } from '@hexamap/shared';
import { TABLEAU_CANDIDATE_LINKS, TABLEAU_LINK_LABELS, TABLEAU_LINK_SLOTS } from '@hexamap/shared';
import { SESSION } from './session';

const multiplierFormatter = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export const TABLEAU = {
  eyebrow: 'Tableau',
  title: 'La Planche d’alignement',
  subtitle:
    'Assemblez une région, un département, une commune et une rue pour mesurer votre alignement. Une même carte peut servir dans plusieurs tableaux, sans limite de soumissions.',
  loadingSession: SESSION.loading,
  loading: 'Chargement de votre collection…',
  retry: 'Réessayer',
  collectionError: 'Impossible de charger votre collection.',
  emptyCollectionTitle: 'Votre collection est vide.',
  emptyCollectionDescription: 'Grattez un ticket pour découvrir vos premières cartes.',
  slotChoose: 'Choisir une carte',
  slotModify: 'Modifier',
  slotEmpty: 'Aucune carte sélectionnée.',
  drawerClose: 'Fermer',
  searchLabel: 'Recherche',
  searchPlaceholder: 'Rechercher une carte…',
  noResults: 'Aucune carte éligible pour cet emplacement.',
  compatible: 'Compatible',
  compatibilitySort: 'Triées par compatibilité puis par rareté',
  compatibilityNone: 'Aucune carte compatible — triées par rareté',
  compatibilityRarityOnly: 'Triées par rareté',
  multiplierTitle: 'Multiplicateur',
  linksTitle: 'Liens géographiques',
  scoreTitle: 'Détail du score',
  subTotal: 'Sous-total',
  multiplierLine: 'Multiplicateur d’alignement',
  totalLine: 'Total',
  incompleteHint: 'Complétez les 4 emplacements pour connaître le score final.',
  nameLabel: 'Nom du tableau (optionnel)',
  namePlaceholder: 'Mon tableau régional…',
  save: 'Enregistrer le tableau',
  update: 'Enregistrer les modifications',
  recalculating: 'Recalcul…',
  successTitle: 'Votre tableau est prêt !',
  createAnother: 'Créer un autre tableau',
  editingEyebrow: 'Tableau existant',
  editingTitle: 'Modifier votre tableau',
  lockedTitle: 'Composition couronnée',
} as const;

export interface MultiplierTier {
  title: string;
  hint: string;
}

/**
 * Palier visuel indexé par le nombre de liens validés (0..3).
 * La valeur du multiplicateur n'est JAMAIS lue ici : elle vient de
 * `evaluateTableauAlignment` / `alignmentMultiplier` dans `@hexamap/shared`.
 */
export const MULTIPLIER_TIERS: readonly [
  MultiplierTier,
  MultiplierTier,
  MultiplierTier,
  MultiplierTier,
] = [
  {
    title: 'Aucun lien',
    hint: 'Reliez vos cartes pour augmenter le multiplicateur.',
  },
  {
    title: 'Premier lien',
    hint: 'Une première connexion géographique validée.',
  },
  {
    title: 'Deux liens',
    hint: 'Deux connexions validées, le multiplicateur grimpe.',
  },
  {
    title: 'Alignement complet',
    hint: 'Les quatre cartes forment une chaîne géographique complète.',
  },
];

/** Le multiplicateur affiché vient de la valeur calculée, jamais d'une table. */
export function multiplierLabel(multiplier: number): string {
  return `×${multiplierFormatter.format(multiplier)}`;
}

export function linksLabel(links: number): string {
  return links === 1 ? '1 lien' : `${links} liens`;
}

export function multiplierAnnouncement(multiplier: number, links: number): string {
  const linksText = links === 1 ? '1 lien géographique' : `${links} liens géographiques`;
  return `Multiplicateur ${multiplierLabel(multiplier)} — ${linksText} sur 3`;
}

/** Libellé visible d'un lien géographique (DS §6.3). */
export function linkStatusLabel(valid: boolean): string {
  return valid ? '✓ Aligné' : '✗ Hors-zone';
}

/** Texte lecteur d'écran du connecteur — le glyphe visible reste décoratif. */
export function connectorAriaLabel(label: string, valid: boolean): string {
  return `${label} — ${valid ? 'aligné' : 'hors-zone'}`;
}

export function drawerTitleLabel(slotLabel: string): string {
  return `Choisir une carte — ${slotLabel}`;
}

export function resultsLabel(count: number): string {
  return count === 1 ? '1 carte éligible' : `${count} cartes éligibles`;
}

/** Justification lisible d'une pastille « Compatible » : seuls les liens réellement contraignants. */
export function compatibilityReason(slot: TableauSlot, filled: ReadonlySet<TableauSlot>): string {
  const reasons: string[] = [];
  for (const key of TABLEAU_CANDIDATE_LINKS[slot]) {
    const [first, second] = TABLEAU_LINK_SLOTS[key];
    const other = first === slot ? second : first;
    if (other !== slot && filled.has(other)) {
      reasons.push(TABLEAU_LINK_LABELS[key]);
    }
  }
  return reasons.join(' · ');
}

export function removeCardAria(cardName: string): string {
  return `Retirer la carte ${cardName}`;
}

export const TABLEAUX_LIST = {
  title: 'Mes tableaux',
  subtitle:
    'Retrouvez tous vos tableaux et comparez leurs scores, multiplicateurs et dates. Une même carte peut figurer dans plusieurs tableaux.',
  loadingSession: SESSION.loading,
  loading: 'Chargement de vos tableaux…',
  retry: 'Réessayer',
  emptyTitle: 'Aucun tableau.',
  emptyDescription: 'Assemblez votre premier tableau.',
  create: 'Créer un tableau',
  viewBuilder: 'Voir le constructeur',
  viewList: 'Voir mes tableaux',
  sortLabel: 'Trier par',
  sortScore: 'Score total',
  sortMultiplier: 'Multiplicateur',
  sortRecent: 'Plus récents',
  scoreLabel: 'Score total',
  unnamed: 'Tableau sans nom',
  incomplete: 'Incomplet',
  atlasLink: 'Voir ce territoire sur la carte',
  emptySlot: 'Emplacement vide',
  linksTitle: 'Liens géographiques',
  linkValid: 'Lien validé',
  linkInvalid: 'Lien non validé',
  edit: 'Modifier',
  delete: 'Supprimer',
  deleteTitle: 'Supprimer ce tableau ?',
  deleteDescription:
    'Le tableau sera retiré de vos planches. Sa couronne et son badge restent acquis.',
  deleteConfirm: 'Supprimer',
  deletePending: 'Suppression…',
  cancel: 'Annuler',
  notFoundTitle: 'Tableau introuvable',
  notFoundDescription: 'Ce tableau ne figure plus dans vos planches.',
} as const;

export function editTableauAria(name: string): string {
  return `Modifier le tableau ${name}`;
}

export function deleteTableauAria(name: string): string {
  return `Supprimer le tableau ${name}`;
}

/** Le libellé de période vient du serveur : aucune arithmétique de date ici. */
export function eligibilityLockedLabel(retryFromPeriod: string): string {
  return `Composition couronnée — éligible à partir de la semaine ${retryFromPeriod}`;
}

export function rankLabel(rank: number): string {
  return `#${rank}`;
}

export function tableauxCountLabel(count: number): string {
  return count === 1 ? '1 tableau' : `${count} tableaux`;
}
