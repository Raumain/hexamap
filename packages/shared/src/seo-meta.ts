/**
 * Métadonnées SEO — l'unique propriétaire de la table des pages.
 *
 * Module **pur** : aucune entrée-sortie — ni base, ni réseau, ni `process.env`
 * (même modèle que `packs.ts`). Le web (`apps/web/src/lib/seo.ts`) et l'API
 * (`apps/api/src/routes/seo.ts`, par `sitemapPaths`) le consomment, et le banc
 * de spécifications le lit sans base. Aucune URL absolue n'y est écrite : une
 * origine se concatène au rendu, jamais ici.
 */

import { COMMUNE_PAGE_PATH } from './geo';
import { PALMARES_ARCHIVES_PATH, palmaresArchiveKind } from './palmares-archive';
import { RARITY_LABELS, type Rarity } from './rarity';

export const SITE_NAME = 'Hexamap';

export const BRAND_TITLE = 'Hexamap — Cabinet de cartographie';

export const BRAND_DESCRIPTION =
  'Hexamap — le cabinet de cartographie. Collectionnez les régions, départements, communes et rues de France.';

export const DEFAULT_OG_IMAGE_PATH = '/og/hexamap-1200x630.jpg';

/** Préfixe des pages publiques partageables d'une carte gagnée. */
export const SHARE_CARD_PATH_PREFIX = '/partage/carte/';

/** Modèle de la route partageable d'une carte gagnée. */
export const SHARE_CARD_PAGE_PATH = '/partage/carte/:id';

export function regionOgImagePath(code: string): string {
  return `/api/v1/og/regions/${encodeURIComponent(code)}`;
}

export function departementOgImagePath(code: string): string {
  return `/api/v1/og/departements/${encodeURIComponent(code)}`;
}

export function cardOgImagePath(cardId: string): string {
  return `/api/v1/og/cartes/${encodeURIComponent(cardId)}`;
}

export function playerOgImagePath(playerId: string): string {
  return `/api/v1/og/joueurs/${encodeURIComponent(playerId)}`;
}

export interface SeoPageMeta {
  /** Chemin exact (`/rarete`), préfixe terminé par `/` (`/card/`), ou modèle (`/players/:id`). */
  path: string;
  title: string;
  description: string;
  indexable: boolean;
  /**
   * Libellé humain court de la page pour le fil d'Ariane, quand le titre est
   * plus long (ex. « Finistère » pour une page départementale).
   */
  breadcrumb?: string;
  /**
   * Chemin relatif de l'image Open Graph dédiée à la page. Absent, l'image de
   * marque (`DEFAULT_OG_IMAGE_PATH`) reste utilisée.
   */
  ogImage?: string;
  /** Texte alternatif de l'image Open Graph dédiée. */
  ogImageAlt?: string;
  /**
   * Étapes intermédiaires du fil d'Ariane pour une page à paramètre (une commune
   * descend d'une région puis d'un département). Les chemins sont relatifs à
   * l'origine ; le `BreadcrumbList` les résout au rendu.
   */
  breadcrumbTrail?: readonly { name: string; path: string }[];
  /**
   * Émet une URL canonique même quand la page reste `noindex` : c'est le cas
   * d'une page partageable non listée, qui désigne son propre original.
   */
  canonical?: boolean;
}

/**
 * La table complète des routes, dans l'ordre où le sitemap doit les rendre.
 * Les pages indexables viennent d'abord ; les salles derrière session suivent,
 * avec leurs titres propres pour que le navigateur n'hérite jamais d'un repli.
 * `/home` n'y figure pas : la route redirige vers `/`, elle n'a rien à indexer.
 */
export const SEO_PAGES: readonly SeoPageMeta[] = [
  // Pages publiques : elles ont un intérêt hors session.
  {
    path: '/',
    title: 'Hexamap — Collectionnez les lieux de France',
    description:
      'Un ticket à gratter, seize cases, et des lieux réels de France à collectionner : régions, départements, communes et rues.',
    indexable: true,
  },
  {
    path: '/register',
    title: 'Créer un compte — Hexamap',
    description:
      'Ouvrez votre cabinet de cartographie : un premier ticket, seize cases, et les lieux de France à collectionner.',
    indexable: true,
  },
  {
    path: '/decouverte',
    title: 'Découverte sans compte — Hexamap',
    description:
      'Deux tickets d’essai à gratter sans charge ni inscription : découvrez Hexamap et créez votre compte pour récupérer vos cartes.',
    indexable: true,
  },
  {
    path: '/regles',
    title: 'Les règles du jeu — Hexamap',
    description:
      'Le ticket à gratter, la Pépite, les tableaux et leurs multiplicateurs, L’Atelier et la collection : toutes les règles d’Hexamap.',
    indexable: true,
  },
  {
    path: '/rarete',
    title: 'Les raretés — Hexamap',
    description:
      'Les six paliers de rareté d’Hexamap, leurs poids de tirage, et les formules de score des communes et des rues.',
    indexable: true,
  },
  {
    path: '/regions',
    title: 'Les régions de France — Hexamap',
    description:
      'Les dix-huit régions, leurs départements et leurs communes, avec la rareté que le barème du cabinet leur donne.',
    indexable: true,
  },
  {
    path: '/archives/palmares',
    title: 'Les archives du Palmarès — Hexamap',
    description:
      'Les podiums des semaines closes : les meilleurs tableaux de chaque semaine, leur score et leurs quatre lieux.',
    indexable: true,
  },
  {
    path: '/mentions-legales',
    title: 'Mentions légales — Hexamap',
    description:
      'L’éditeur, l’hébergeur, les sources de données et les attributions du cabinet de cartographie Hexamap.',
    indexable: true,
  },
  {
    path: '/confidentialite',
    title: 'Politique de confidentialité — Hexamap',
    description:
      'Ce que le service conserve, pourquoi, combien de temps, et comment exercer ses droits.',
    indexable: true,
  },

  // Salles derrière session : aucun intérêt hors session, jamais indexées.
  {
    path: '/releve',
    title: 'Le Relevé — Hexamap',
    description: 'Votre tableau de bord : le ticket en cours, le carnet de charges et vos cartes.',
    indexable: false,
  },
  {
    path: '/login',
    title: 'Se connecter — Hexamap',
    description: 'Entrez dans le cabinet de cartographie et reprenez votre relevé.',
    indexable: false,
  },
  {
    path: '/mot-de-passe-oublie',
    title: 'Mot de passe oublié — Hexamap',
    description:
      'Recevez un lien de réinitialisation pour retrouver l’accès à votre cabinet de cartographie.',
    indexable: false,
  },
  {
    path: '/reinitialisation',
    title: 'Réinitialiser le mot de passe — Hexamap',
    description:
      'Choisissez un nouveau mot de passe pour reprendre votre relevé et votre collection.',
    indexable: false,
  },
  {
    path: '/collection',
    title: 'Le Cadastre — Hexamap',
    description: 'Votre collection de cartes, filtrable par catégorie, rareté et recherche.',
    indexable: false,
  },
  {
    path: '/tableau',
    title: 'La Planche — Hexamap',
    description: 'Composez un tableau de quatre cartes et lisez son alignement territorial.',
    indexable: false,
  },
  {
    path: '/tableaux',
    title: 'Les Planches — Hexamap',
    description: 'Les tableaux que vous avez soumis.',
    indexable: false,
  },
  {
    path: '/friends',
    title: 'Les Amis — Hexamap',
    description: 'Vos demandes d’ami, vos relations acceptées et vos blocages.',
    indexable: false,
  },
  {
    path: '/guichet',
    title: 'Le Guichet — Hexamap',
    description: 'Ce qui est arrivé dans votre cabinet.',
    indexable: false,
  },
  {
    path: '/market',
    title: 'Le Comptoir — Hexamap',
    description: 'Les annonces et les enchères ouvertes du marché.',
    indexable: false,
  },
  {
    path: '/market/mine',
    title: 'Mes ventes et enchères — Hexamap',
    description: 'Vos ventes et vos enchères au Comptoir.',
    indexable: false,
  },
  {
    path: '/achievements',
    title: 'Les Médailles — Hexamap',
    description: 'Les médailles obtenues et celles qui restent à décrocher.',
    indexable: false,
  },
  {
    path: '/atlas',
    title: 'L’Atlas — Hexamap',
    description: 'Votre collection posée sur la carte de France.',
    indexable: false,
  },
  {
    path: '/palmares',
    title: 'Le Palmarès — Hexamap',
    description:
      'Les meilleurs tableaux de la semaine, et la plus haute carte grattée de chaque jour.',
    indexable: false,
  },
  {
    path: '/boutique',
    title: 'La Boutique — Hexamap',
    description: 'Les packs d’écus et leur prix ; le crédit suit le paiement.',
    indexable: false,
  },
  {
    path: '/boutique/succes',
    title: 'Le paiement de la Boutique — Hexamap',
    description:
      'Le suivi d’une commande d’écus : son statut, le crédit reçu et le retour au cabinet.',
    indexable: false,
  },
  {
    path: '/compte',
    title: 'Le Compte — Hexamap',
    description: 'Votre pseudo, votre courriel et votre vitrine.',
    indexable: false,
  },
  {
    path: '/assemblage',
    title: 'L’Assemblage — Hexamap',
    description:
      'Ancienne salle de L’Atlas : la redirection mène à la carte de France de votre collection.',
    indexable: false,
  },
  {
    path: '/atelier',
    title: 'L’Atelier — Hexamap',
    description:
      'Fusionnez trois exemplaires identiques en une édition supérieure : le barème paie le palier, la fusion paie ce qui a été détruit.',
    indexable: false,
  },
  {
    path: '/quetes',
    title: 'Les Quêtes — Hexamap',
    description:
      'Vos missions quotidiennes : chaque quête terminée verse sa récompense, et la série récompense la constance.',
    indexable: false,
  },
  {
    path: '/defis',
    title: 'Les Défis — Hexamap',
    description:
      'Trois questions de géographie sur les communes de France : le défi du jour et les duels entre amis.',
    indexable: false,
  },
  {
    path: '/cercles',
    title: 'Les Cercles — Hexamap',
    description:
      'Réunissez jusqu’à dix cartographes et franchissez ensemble les paliers hebdomadaires du cercle.',
    indexable: false,
  },
  {
    path: '/patrimoine',
    title: 'Le Patrimoine — Hexamap',
    description:
      'Réunissez les fragments du Cadastre pour ouvrir des carnets et découvrir les monuments de France.',
    indexable: false,
  },
  {
    path: '/souhaits',
    title: 'Mes Souhaits — Hexamap',
    description:
      'Listez les cartes que vous cherchez : le Comptoir vous prévient quand l’une d’elles est mise en vente.',
    indexable: false,
  },

  // Préfixes : les routes à paramètre n'ont pas de clé exacte.
  {
    path: '/card/',
    title: 'Le Cartel — Hexamap',
    description: 'La planche détaillée d’une carte.',
    indexable: false,
  },
  {
    path: '/tickets/',
    title: 'Le Relevé — Hexamap',
    description: 'Le bordereau à gratter.',
    indexable: false,
  },
];

/**
 * Le descripteur générique d'une archive. Le titre exact (« semaine 49 de 2026 »)
 * est dérivé du libellé par `seo-html.ts` ; cette entrée ne sert que lorsque la
 * forme du libellé est valide, l'existence de la période étant vérifiée par
 * l'API (`services/palmares-archive.ts`) avant de servir la page.
 */
const PALMARES_ARCHIVE_PAGE: SeoPageMeta = {
  path: `${PALMARES_ARCHIVES_PATH}/:label`,
  title: 'Le Palmarès — archives',
  description:
    'Le podium d’une semaine close : les meilleurs tableaux, leur score et leurs quatre lieux.',
  indexable: true,
};

/**
 * Le descripteur d'une archive absente, mal formée ou indisponible. Aucune
 * indexation et aucune canonique : la page ne désigne aucune période réglée.
 */
export function palmaresArchiveUnavailableMeta(): SeoPageMeta {
  return {
    path: `${PALMARES_ARCHIVES_PATH}/:label`,
    title: 'Archive introuvable — Hexamap',
    description: 'Cette période du Palmarès n’a pas été réglée.',
    indexable: false,
  };
}

/**
 * Les descripteurs génériques des pages géographiques. L'API les remplace par le
 * nom réel de la région ou du département (`services/geo-seo.ts`) ; cette
 * version sert de repli quand la base est indisponible, et ne s'indexe jamais
 * seule — le titre exact est ce qui fait la page.
 */
const REGION_PAGE: SeoPageMeta = {
  path: '/regions/:code',
  title: 'Une région — Hexamap',
  description:
    'Les communes d’une région de France, ses départements, et la rareté que le barème leur donne.',
  indexable: false,
};

const DEPARTEMENT_PAGE: SeoPageMeta = {
  path: '/departements/:code',
  title: 'Un département — Hexamap',
  description:
    'Les communes d’un département de France, classées par rareté, et ses départements voisins.',
  indexable: false,
};

/**
 * Le descripteur générique d'une fiche commune : la fiche réelle est nommée
 * après lecture du référentiel (`communePageMeta`) ; ce repli ne s'indexe jamais
 * seul (commune inconnue, hors échantillon ou panne de base).
 */
const COMMUNE_PAGE: SeoPageMeta = {
  path: COMMUNE_PAGE_PATH,
  title: 'Une commune — Hexamap',
  description: 'Une commune de France : sa population, sa rareté, son score et son département.',
  indexable: false,
};

export interface CommunePageMetaInput {
  code: string;
  nom: string;
  population: number;
  rarity: Rarity;
  score: number;
  departement: { code: string; nom: string };
  region: { code: string; nom: string };
}

const COMMUNE_NUMBER_FORMAT = new Intl.NumberFormat('fr-FR');
const COMMUNE_DESCRIPTION_MAX_LENGTH = 160;

function clipCommuneDescription(text: string): string {
  if (text.length <= COMMUNE_DESCRIPTION_MAX_LENGTH) return text;
  return `${text.slice(0, COMMUNE_DESCRIPTION_MAX_LENGTH - 1).trimEnd()}…`;
}

/**
 * Le descripteur d'une fiche commune de l'échantillon public, partagé entre
 * l'API (prérendu, sitemap) et le web (titre client). Il nomme la commune, son
 * département et sa rareté pour ne jamais produire deux fiches au même titre.
 */
export function communePageMeta(input: CommunePageMetaInput): SeoPageMeta {
  const rarityLabel = RARITY_LABELS[input.rarity];
  const population = COMMUNE_NUMBER_FORMAT.format(input.population);
  const score = COMMUNE_NUMBER_FORMAT.format(input.score);
  return {
    path: COMMUNE_PAGE_PATH,
    title: `${input.nom} (${input.departement.code}) — commune ${rarityLabel} — Hexamap`,
    description: clipCommuneDescription(
      `${input.nom} (${input.departement.code}) : commune ${rarityLabel} de ${population} habitants, ${score} pts, dans le département ${input.departement.nom} (${input.region.nom}).`,
    ),
    indexable: true,
    breadcrumb: input.nom,
    breadcrumbTrail: [
      { name: 'Régions', path: '/regions' },
      { name: input.region.nom, path: `/regions/${input.region.code}` },
      { name: input.departement.nom, path: `/departements/${input.departement.code}` },
    ],
  };
}

/** Le descripteur d'une fiche commune absente, hors échantillon ou indisponible. */
export function communeUnavailableMeta(): SeoPageMeta {
  return {
    path: COMMUNE_PAGE_PATH,
    title: 'Commune introuvable — Hexamap',
    description: 'Cette commune n’a pas de fiche publique dans le référentiel Hexamap.',
    indexable: false,
  };
}

/**
 * Le descripteur générique d'une vitrine : la vitrine publique nomme le joueur
 * via `playerShowcaseMeta` ; ce descripteur ne sert qu'au repli (`noindex`) —
 * `/players` sans identifiant, chemin invalide, vitrine privée ou inconnue.
 */
const PLAYER_PAGE: SeoPageMeta = {
  path: '/players/:id',
  title: 'La Vitrine — Hexamap',
  description:
    'La vitrine publique d’un joueur : ses cartes, son meilleur tableau et ses médailles.',
  indexable: false,
};

/**
 * Le descripteur d'une vitrine publique, indexable et nommant le joueur par
 * son pseudo. Le titre et la description sont partagés par l'API (prérendu) et
 * le web (titre client) pour que les deux documents ne divergent jamais.
 */
export function playerShowcaseMeta(pseudo: string, playerId?: string): SeoPageMeta {
  return {
    path: '/players/:id',
    title: `La collection de ${pseudo} — Hexamap`,
    description: `La collection de ${pseudo} sur Hexamap : bio, cartes, compteurs et meilleur tableau.`,
    indexable: true,
    ...(playerId === undefined
      ? {}
      : {
          ogImage: playerOgImagePath(playerId),
          ogImageAlt: `La vitrine publique de ${pseudo} sur Hexamap`,
        }),
  };
}

/**
 * Le descripteur générique d'une page de gain partageable : le titre et la
 * description nomment la carte dès que le serveur ou le client l'ont résolue.
 */
const SHARE_CARD_PAGE: SeoPageMeta = {
  path: SHARE_CARD_PAGE_PATH,
  title: 'Carte partagée — Hexamap',
  description:
    'Une carte gagnée sur Hexamap, partagée depuis la collection d’un joueur du cabinet de cartographie.',
  indexable: false,
};

const SHARE_POINTS_FORMATTER = new Intl.NumberFormat('fr-FR');

export interface ShareCardMetaInput {
  /** Identifiant opaque de la carte possédée (`user_cards.id`). */
  cardId: string;
  nom: string;
  categoryLabel: string;
  rarityLabel: string | null;
  score: number | null;
  /** Pseudo du propriétaire, ou `null` si sa vitrine est privée. */
  pseudo: string | null;
}

/**
 * Le descripteur d'une carte gagnée partageable. La page reste `noindex` et
 * absente du sitemap (URL non listée, UUID non énumérable), mais elle désigne
 * son propre original et porte une image Open Graph dédiée à la carte.
 */
export function shareCardMeta(input: ShareCardMetaInput): SeoPageMeta {
  const details = [
    input.categoryLabel,
    input.rarityLabel,
    input.score === null ? null : `${SHARE_POINTS_FORMATTER.format(input.score)} pts`,
  ].filter((value): value is string => value !== null && value.length > 0);
  const owner = input.pseudo
    ? `Carte de la collection de ${input.pseudo} sur Hexamap.`
    : 'Carte partagée depuis la collection d’un joueur Hexamap.';
  return {
    path: SHARE_CARD_PAGE_PATH,
    title: `${input.nom} — carte partagée sur Hexamap`,
    description: `« ${input.nom} » — ${details.join(' · ')}. ${owner}`,
    indexable: false,
    canonical: true,
    ogImage: cardOgImagePath(input.cardId),
    ogImageAlt: `Carte Hexamap « ${input.nom} »`,
  };
}

/** Le descripteur d'une carte partagée introuvable, sans canonique ni corps. */
export function shareCardUnavailableMeta(): SeoPageMeta {
  return {
    path: SHARE_CARD_PAGE_PATH,
    title: 'Carte partagée introuvable — Hexamap',
    description: 'Cette carte partagée n’existe pas ou n’est plus disponible.',
    indexable: false,
  };
}

/**
 * Le descripteur d'une vitrine indisponible — privée, inconnue ou erreur de
 * lecture. Aucune indexation et aucune canonique : la page ne désigne aucune
 * originale.
 */
export function playerUnavailableMeta(): SeoPageMeta {
  return { ...PLAYER_PAGE, indexable: false };
}

/**
 * Le descripteur d'un chemin : correspondance exacte, puis préfixe terminé par
 * `/`. `/players/<id>` rend le repli générique, non indexable : une vitrine
 * publique n'est nommée qu'après résolution par joueur (`playerShowcaseMeta`).
 * Un chemin inconnu rend `null`, au web de décider du repli.
 */
export function seoPageForPath(pathname: string): SeoPageMeta | null {
  if (pathname === '/players' || pathname.startsWith('/players/')) {
    return PLAYER_PAGE;
  }

  if (pathname.startsWith(SHARE_CARD_PATH_PREFIX)) {
    return SHARE_CARD_PAGE;
  }

  if (pathname.startsWith(`${PALMARES_ARCHIVES_PATH}/`)) {
    const label = pathname.slice(PALMARES_ARCHIVES_PATH.length + 1);
    return palmaresArchiveKind(label) === null ? null : PALMARES_ARCHIVE_PAGE;
  }

  if (pathname.startsWith('/regions/')) return REGION_PAGE;
  if (pathname.startsWith('/departements/')) return DEPARTEMENT_PAGE;
  if (pathname.startsWith('/communes/')) return COMMUNE_PAGE;

  const exact = SEO_PAGES.find((page) => page.path === pathname);
  if (exact !== undefined) {
    return exact;
  }

  // Les préfixes sont les chemins terminés par `/`, sauf la racine : `'/'` est
  // un préfixe de tout, mais une page exacte, jamais un modèle.
  const prefix = SEO_PAGES.filter(
    (page) => page.path !== '/' && page.path.endsWith('/') && pathname.startsWith(page.path),
  ).sort((a, b) => b.path.length - a.path.length)[0];

  return prefix ?? null;
}

/**
 * Les seuls chemins **indexables fixes** : le sitemap les liste et rien d'autre.
 * Une route à paramètre (`/players/:id`) n'est pas un chemin fixe — les vitrines
 * viennent de la base, pas de cette table.
 */
export function sitemapPaths(): readonly string[] {
  return SEO_PAGES.filter((page) => page.indexable && !page.path.includes(':')).map(
    (page) => page.path,
  );
}
