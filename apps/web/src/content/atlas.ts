import { formatShareCount, type ShareCounts } from '@hexamap/shared';
import { SESSION } from './session';

const PERCENT_FORMAT = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Espace fine insécable : « 12,4 % » ne se coupe jamais avant son signe. */
const NARROW_NO_BREAK_SPACE = '\u202f';

export const ATLAS_ROOM = {
  eyebrow: 'SALLE VIII · LE GRAND LEVÉ',
  title: "L'Atlas",
  subtitle:
    'La carte se dessine depuis vos propres cartes, et la descente est guidée : de la France entière à la région, puis au département et à la commune.',
  legendFill: 'Fond doré : entité possédée (département ou commune).',
  legendFillet: 'Filet de laiton : région possédée, ou cadre de l’entité ouverte.',
  legendOpen: 'Teinte indigo : l’entité ouverte, dont les enfants restent visibles.',
  legendContour: 'Aplat vert : part des communes couvertes d’un département.',
  legendSelection: 'Anneau clair : la commune sélectionnée, sans changer son remplissage.',
  legendGesture: 'Pincez pour zoomer sur la carte, faites glisser pour la parcourir.',
  gestureHint:
    'Au doigt : pincez pour zoomer, faites glisser pour vous déplacer, double-appuyez pour resserrer.',
  recenterMap: 'Recentrer la carte',
  nationalTitle: 'La France entière',
  tableCaption: 'Table équivalente de la carte',
  columnEntity: 'Entité',
  columnState: 'Possession',
  columnCoverage: 'Couverture',
  possessed: 'Possédée',
  missing: 'Manquante',
  cadastreLink: 'Cadastre',
  openRegion: 'Ouvrir les départements : ',
  openDepartment: 'Ouvrir les communes : ',
  openCommune: 'Voir la commune au Cadastre : ',
  selectCommune: 'Sélectionner la commune sur la carte : ',
  selectedCommune: (nom: string, owned: number) =>
    owned > 0
      ? `Commune sélectionnée : ${nom} — possédée (${owned === 1 ? '1 exemplaire' : `${owned} exemplaires`}).`
      : `Commune sélectionnée : ${nom} — manquante.`,
  openDepartmentAtCadastre: 'Voir les cartes au Cadastre : ',
  backToNational: 'Revenir à la France entière',
  backToRegion: (nom: string) => `Revenir à la région ${nom}`,
  loadingSession: SESSION.loading,
  loadingSummary: 'Chargement de la carte…',
  loadingDepartement: 'Chargement des communes…',
  retry: 'Réessayer',
  emptyNational: 'Aucun contour n’est disponible : le référentiel de la carte est vide.',
  emptyRegion: 'Aucun département de cette région n’est référencé dans l’atlas.',
  emptyDepartement: 'Aucune commune de ce département n’est référencée dans l’atlas.',
  overseasTitle: 'Outre-mer',
  overseasLegend: 'Encarts : l’outre-mer, chacun cadré sur son groupe.',
  overseasCaption:
    'Un encart par groupe d’outre-mer : la région, son département et ses communes partagent le même cadre, donc les communes s’assemblent.',
  copies: (n: number) => (n === 1 ? '1 exemplaire' : `${n} exemplaires`),
} as const;

export function coveragePercent(owned: number, total: number): string {
  const value = total > 0 ? (owned / total) * 100 : 0;
  return `${PERCENT_FORMAT.format(value)}${NARROW_NO_BREAK_SPACE}%`;
}

export function nationalSummary(regions: number, departements: number): string {
  const regionLabel = regions > 1 ? 'régions' : 'région';
  const departementLabel = departements > 1 ? 'départements' : 'département';
  return `Niveau national : ${regions} ${regionLabel} et ${departements} ${departementLabel}.`;
}

export function departementSummary(nom: string, communes: number, owned: number): string {
  const communeLabel = communes > 1 ? 'communes' : 'commune';
  const ownedLabel = owned > 1 ? 'couvertes' : 'couverte';
  return `Département ${nom} : ${communes} ${communeLabel}, ${owned} ${ownedLabel}.`;
}

export function regionSummary(nom: string, departements: number, owned: number): string {
  const departementLabel = departements > 1 ? 'départements' : 'département';
  const ownedLabel = owned > 1 ? 'possédés' : 'possédé';
  return `${nom} : ${departements} ${departementLabel}, ${owned} ${ownedLabel}.`;
}

/**
 * Les libellés du panneau d'objectif de L'Atlas : le département incomplet le
 * plus proche d'être complet, et les deux compteurs de complétude.
 * Aucune requête : tout se déduit de `summary.departements` et `summary.regions`.
 *
 * `startTitle` et `start` sont le cas du compte neuf : aucun département
 * n'accueille encore une commune possédée, donc l'objectif ne peut pas se lire
 * comme une progression entamée — le plus petit département est un point de
 * départ, et la phrase le dit.
 */
export const ATLAS_OBJECTIVE = {
  title: 'Prochain objectif',
  startTitle: 'Point de départ',
  missing: (nom: string, owned: number, total: number) => {
    const missing = total - owned;
    const communeLabel = missing > 1 ? 'communes' : 'commune';
    return `Il vous manque ${missing} ${communeLabel} dans ${nom} (${owned} / ${total}).`;
  },
  start: (nom: string, total: number) =>
    `Vous n’avez encore aucune commune : le plus petit département, ${nom} (${total} ${total > 1 ? 'communes' : 'commune'}), est un point de départ.`,
  complete:
    'Tous vos départements chargés sont complets : aucune commune ne vous manque, la France est couverte.',
  departements: (done: number, total: number) => `${done} / ${total} départements complets`,
  regions: (done: number, total: number) => `${done} / ${total} régions complètes`,
  openMissing: 'Voir les communes manquantes',
  releveLink: 'Aller au Relevé',
} as const;

/** Un compteur de partage : sa clé, son libellé de tuile et ses deux noms. */
interface ShareTileCopy {
  key: keyof ShareCounts;
  label: string;
  one: string;
  many: string;
}

export interface AtlasShareCopy {
  action: string;
  modalTitle: string;
  tabsLabel: string;
  loading: string;
  composing: string;
  shareImage: string;
  downloadImage: string;
  close: string;
  retry: string;
  error: string;
  statsTitle: string;
  completenessTitle: string;
  emptyRegions: string;
  statusDownloadedCopied: string;
  statusDownloaded: string;
  tiles: readonly ShareTileCopy[];
}

/**
 * Les libellés du partage de L'Atlas : aucun texte visible n'est écrit dans le
 * composant ni dans le module de composition. `tiles` est la seule source de
 * l'ordre des quatre compteurs, qui est celui de la phrase française.
 */
export const ATLAS_SHARE: AtlasShareCopy = {
  action: 'Partager',
  modalTitle: 'Partager L’Atlas',
  tabsLabel: 'Images à partager',
  loading: 'Chargement de vos données…',
  composing: 'Composition de l’image…',
  shareImage: 'Partager l’image',
  downloadImage: 'Télécharger l’image',
  close: 'Fermer',
  retry: 'Réessayer',
  error: 'L’image n’a pas pu être composée. Réessayez.',
  statsTitle: 'Mes statistiques',
  completenessTitle: 'Complétude par région',
  emptyRegions: 'Aucune région référencée',
  statusDownloadedCopied:
    'Image téléchargée et texte copié : collez-les dans votre réseau préféré.',
  statusDownloaded: 'Image téléchargée.',
  tiles: [
    { key: 'region', label: 'Régions', one: 'région', many: 'régions' },
    { key: 'departement', label: 'Départements', one: 'département', many: 'départements' },
    { key: 'commune', label: 'Communes', one: 'commune', many: 'communes' },
    { key: 'rue', label: 'Rues', one: 'rue', many: 'rues' },
  ],
};

/** « 3 régions · 12 départements · 245 communes · 1 402 rues », en DOM. */
export function shareCountsLine(counts: ShareCounts): string {
  return ATLAS_SHARE.tiles
    .map((tile) => {
      const value = counts[tile.key].owned;
      return `${formatShareCount(value)} ${value > 1 ? tile.many : tile.one}`;
    })
    .join(' · ');
}
