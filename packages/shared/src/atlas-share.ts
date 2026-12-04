/**
 * Le partage de L'Atlas : constantes et textes purs, sans DOM ni réseau.
 *
 * Les deux images sont composées dans le navigateur (canvas) : ce module ne
 * décrit que leur géométrie, leurs noms de fichier et la phrase d'invitation.
 * Il n'a aucune dépendance, ne lit aucun `process.env` et n'appelle rien.
 */

export const SHARE_IMAGE_WIDTH = 1080;
export const SHARE_IMAGE_HEIGHT = 1350;
export const SHARE_IMAGE_MIME = 'image/png';

export type AtlasShareKind = 'MAP' | 'STATS';

export interface ShareCategoryCount {
  /** Lieux distincts possédés (`count(distinct ref_code)`), doublons exclus. */
  owned: number;
  /** Lignes du référentiel pour la catégorie. */
  total: number;
}

export interface ShareCounts {
  region: ShareCategoryCount;
  departement: ShareCategoryCount;
  commune: ShareCategoryCount;
  rue: ShareCategoryCount;
}

export interface AtlasShareRegion {
  code: string;
  nom: string;
  hasRegionCard: boolean;
  departementsOwned: number;
  departementsTotal: number;
  communesOwned: number;
  communesTotal: number;
}

export interface AtlasShare {
  pseudo: string | null;
  counts: ShareCounts;
  regions: AtlasShareRegion[];
}

export const ATLAS_SHARE_KINDS: readonly AtlasShareKind[] = ['MAP', 'STATS'];

export const SHARE_KIND_LABELS: Record<AtlasShareKind, string> = {
  MAP: 'Ma carte de France',
  STATS: 'Mes statistiques',
};

const SHARE_FILE_NAMES: Record<AtlasShareKind, string> = {
  MAP: 'hexamap-carte-de-france.png',
  STATS: 'hexamap-statistiques.png',
};

const COUNT_FORMATTER = new Intl.NumberFormat('fr-FR');

interface ShareNoun {
  key: keyof ShareCounts;
  one: string;
  many: string;
}

/**
 * L'ordre est celui de la phrase : région, département, commune, rue. Il ne se
 * déduit pas de l'ordre des clés d'un objet, qui n'est pas un contrat.
 */
const SHARE_NOUNS: readonly ShareNoun[] = [
  { key: 'region', one: 'région', many: 'régions' },
  { key: 'departement', one: 'département', many: 'départements' },
  { key: 'commune', one: 'commune', many: 'communes' },
  { key: 'rue', one: 'rue', many: 'rues' },
];

export function shareFileName(kind: AtlasShareKind): string {
  return SHARE_FILE_NAMES[kind];
}

/** Nombre lisible en français : `1402` devient `1 402` (espace fine insécable). */
export function formatShareCount(count: number): string {
  return COUNT_FORMATTER.format(Math.max(0, Math.trunc(count)));
}

/** Rapport borné à `[0, 1]` ; un référentiel vide vaut `0`, jamais `NaN`. */
export function coverageRatio(owned: number, total: number): number {
  if (!Number.isFinite(owned) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(1, Math.max(0, owned / total));
}

/**
 * En français, `0` et `1` prennent le singulier (« 0 région », « 1 rue ») et le
 * pluriel commence à `2`. Le compte est toujours un entier positif : un négatif
 * n'a pas de sens ici et se lit comme `0`.
 */
function countPhrase(owned: number, one: string, many: string): string {
  const count = Math.max(0, Math.trunc(owned));
  return `${formatShareCount(count)} ${count > 1 ? many : one}`;
}

function joinedCounts(counts: ShareCounts): string {
  const phrases = SHARE_NOUNS.map((noun) =>
    countPhrase(counts[noun.key].owned, noun.one, noun.many),
  );
  const last = phrases[phrases.length - 1] ?? '';
  return `${phrases.slice(0, -1).join(', ')} et ${last}`;
}

/**
 * Un pseudo qui ressemble à une adresse électronique n'est jamais rendu : le
 * partage public ne doit porter aucun `@`, même si le joueur en a mis un dans
 * son pseudo.
 */
function shareAuthor(pseudo: string | null): string {
  const trimmed = pseudo?.trim() ?? '';
  if (trimmed.length === 0 || trimmed.includes('@')) return 'J’ai découvert';
  return `${trimmed} a découvert`;
}

/**
 * La phrase d'invitation, toujours terminée par l'URL fournie, sans ponctuation
 * après : le lien reste cliquable et la phrase reste vraie hors de l'image.
 */
export function shareInvitation(pseudo: string | null, counts: ShareCounts, url: string): string {
  const author = shareAuthor(pseudo);
  const found = joinedCounts(counts);
  const call = 'Grattez votre ticket, collectez les lieux de France et composez vos tableaux';
  return `${author} ${found} sur Hexamap. ${call} → ${url}`;
}

/** Le texte de remplacement d'une image (`alt`), sans `@` et sans URL. */
export function shareDescription(kind: AtlasShareKind, counts: ShareCounts): string {
  return `${SHARE_KIND_LABELS[kind]} — ${joinedCounts(counts)}.`;
}
