/**
 * Le partage d’une carte : constantes et textes purs, sans DOM ni réseau.
 *
 * L’image est composée dans le navigateur (canvas), comme celle de L’Atlas ;
 * ce module ne décrit que sa géométrie, son nom de fichier et ses deux textes.
 * Il ne connaît ni la base ni la session : les faits arrivent déjà résolus, et
 * aucune formule n’est recalculée ici.
 */

import { formatShareCount } from './atlas-share';
import { RARITY_LABELS, type Rarity } from './rarity';

export const CARD_SHARE_WIDTH = 1080;
export const CARD_SHARE_HEIGHT = 1350;
export const CARD_SHARE_MIME = 'image/png';

export interface CardShareFacts {
  /** Nom affiché du lieu, tel que la carte le porte. */
  nom: string;
  /** Libellé français de la catégorie (« Commune », « Rue », …). */
  categoryLabel: string;
  rarity: Rarity;
  /** Score figé de la carte (`user_cards.score`). */
  score: number;
}

/** Le segment lisible reste court : un nom de fichier n’est pas un titre. */
const SLUG_MAX_LENGTH = 60;

/** Une carte sans nom exploitable garde un nom de fichier stable. */
const FALLBACK_FILE_NAME = 'hexamap-carte.png';

/**
 * Un slug ne contient que `[a-z0-9-]` : les diacritiques sont décomposés puis
 * retirés, tout le reste devient un tiret, les tirets sont compactés et rognés.
 * Un nom vide, `..` ou `///` produit une chaîne vide, jamais un chemin.
 */
function slugify(nom: string): string {
  return nom
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/g, '');
}

/** `hexamap-<slug>.png` ; jamais de `/`, de `..` ni d’espace. */
export function cardShareFileName(nom: string): string {
  const slug = slugify(nom);
  return slug.length === 0 ? FALLBACK_FILE_NAME : `hexamap-${slug}.png`;
}

/**
 * La phrase d’invitation, toujours terminée par l’URL fournie, sans ponctuation
 * après : le lien reste cliquable et la phrase reste vraie hors de l’image.
 *
 * Un nom de lieu n’est pas une adresse électronique : un `@` dans un toponyme
 * est laissé tel quel ici. La description, elle, le masque (voir plus bas).
 */
export function cardShareInvitation(facts: CardShareFacts, url: string): string {
  const { nom, categoryLabel, rarity, score } = facts;
  const call = 'Grattez votre ticket, collectez les lieux de France';
  return `J’ai obtenu « ${nom} » sur Hexamap : ${categoryLabel}, ${RARITY_LABELS[rarity]}, ${formatShareCount(score)} pts. ${call} → ${url}`;
}

/**
 * Le texte de remplacement de l’image (`alt`), sans URL. Un nom qui porte un
 * `@` ressemblerait à une adresse : il est remplacé plutôt que recopié.
 */
export function cardShareDescription(facts: CardShareFacts): string {
  const { nom, categoryLabel, rarity, score } = facts;
  const safeNom = nom.includes('@') ? 'une carte Hexamap' : nom;
  return `${categoryLabel} — « ${safeNom} », ${RARITY_LABELS[rarity]}, ${formatShareCount(score)} pts.`;
}
