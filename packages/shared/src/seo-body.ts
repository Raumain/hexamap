/**
 * Le corps prérendu des pages publiques — modèle et rendu.
 *
 * Module **pur** : aucune entrée-sortie — ni base, ni réseau, ni environnement
 * (même modèle que `seo-meta.ts`). Ses seuls imports viennent du package
 * partagé. L'API le consomme juste avant de servir `index.html`, et le banc de
 * spécifications le lit sans rien monter. Les textes reprennent ceux que le
 * front rend déjà (`content/home.ts`, `content/rarete.ts`, `content/legal.ts`,
 * `content/regles.ts`, `content/decouverte.ts`) : la spec de parité verrouille le
 * `<h1>` et, pour `/regles` et `/decouverte`, les sections affichées.
 */

import { CRAFT_BONUS_RATIO, CRAFT_THRESHOLD } from './atelier';
import { PALMARES_BADGE_LABELS, type PalmaresBadgeKey } from './badges';
import { FRANCE_COMMUNE_COUNT_LABEL, isCommunePage } from './geo';
import { MELT_DAILY_CAP_DEFAULT, MELT_SIZE } from './melt';
import {
  PALMARES_ARCHIVES_PATH,
  type PalmaresArchiveKind,
  palmaresArchiveDescription,
  palmaresArchiveTitle,
} from './palmares-archive';
import {
  CARD_RARITIES,
  type Category,
  RARITY,
  RARITY_LABELS,
  RARITY_WEIGHTS,
  type Rarity,
  rarityShares,
  TREASURE_RARITIES,
  TWIN_RARITIES,
} from './rarity';

export interface SeoBodyLink {
  href: string;
  label: string;
}

export interface SeoBodySection {
  title: string;
  paragraphs?: string[];
  items?: string[];
  /** Des liens nommés, rendus dans la même liste que les `items`. */
  links?: SeoBodyLink[];
}

export interface SeoBodyModel {
  h1: string;
  chapeau: string;
  sections: SeoBodySection[];
  links: SeoBodyLink[];
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Un poids de base au format français : une décimale, virgule décimale.
 * Écrit à la main plutôt qu'avec `Intl` : la sortie ne dépend ni de la locale
 * du processus ni de la version d'ICU du runtime.
 */
function formatRarityWeight(weight: number): string {
  return weight.toFixed(1).replace('.', ',');
}

/** Une part en pourcentage, au plus deux décimales, sans espace insécable. */
function formatSharePercent(percent: number): string {
  const rounded = Math.round(percent * 100) / 100;
  const fixed = rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return fixed.replace('.', ',');
}

/**
 * Les six paliers de `/rarete`, dérivés de `RARITY_WEIGHTS` : un changement de
 * poids se propage à la page indexable et casse la spec dédiée.
 */
function rarityWeightItems(): string[] {
  return RARITY.map(
    (rarity) =>
      `${RARITY_LABELS[rarity]} : poids de base ${formatRarityWeight(RARITY_WEIGHTS[rarity])}.`,
  );
}

const RARITY_DISTRIBUTIONS: ReadonlyArray<readonly [string, readonly Rarity[]]> = [
  ['Pépite (Rare ou mieux)', TREASURE_RARITIES],
  ['Lieux jumelés', TWIN_RARITIES],
  ['Cartes communes ou rues', CARD_RARITIES],
];

/**
 * La répartition réelle par type de case : chaque sous-ensemble renormalise
 * les six poids de base, comme `weightedRarity` le fait au tirage.
 */
export function rarityDistributionItems(): string[] {
  return RARITY_DISTRIBUTIONS.map(([label, allowed]) => {
    const shares = rarityShares(allowed)
      .map((share) => `${RARITY_LABELS[share.rarity]} ${formatSharePercent(share.percent)} %`)
      .join(', ');
    return `${label} : ${shares}.`;
  });
}

/** Échappe tout ce qui pourrait sortir d'un nœud texte ou d'un attribut. */
export function escapeSeoText(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ESCAPES[character] ?? character);
}

/** Une liste d'items et de liens nommés ; vide si les deux le sont. */
function renderList(items: string[], links: SeoBodyLink[]): string[] {
  if (items.length === 0 && links.length === 0) return [];

  const parts: string[] = ['<ul>'];
  for (const item of items) {
    parts.push(`<li>${escapeSeoText(item)}</li>`);
  }
  for (const link of links) {
    parts.push(`<li><a href="${escapeSeoText(link.href)}">${escapeSeoText(link.label)}</a></li>`);
  }
  parts.push('</ul>');
  return parts;
}

function renderSection(section: SeoBodySection): string {
  const parts: string[] = ['<section>', `<h2>${escapeSeoText(section.title)}</h2>`];
  for (const paragraph of section.paragraphs ?? []) {
    parts.push(`<p>${escapeSeoText(paragraph)}</p>`);
  }
  parts.push(...renderList(section.items ?? [], section.links ?? []));
  parts.push('</section>');
  return parts.join('');
}

/**
 * Rend le fragment HTML complet. Toute valeur du modèle est échappée, y compris
 * les `href` : une chaîne venue de la base ne peut pas casser un attribut.
 */
export function renderSeoBody(model: SeoBodyModel): string {
  const parts: string[] = ['<main data-seo-body>'];
  parts.push(`<h1>${escapeSeoText(model.h1)}</h1>`);
  parts.push(`<p>${escapeSeoText(model.chapeau)}</p>`);

  for (const section of model.sections) {
    parts.push(renderSection(section));
  }

  if (model.links.length > 0) {
    parts.push('<nav aria-label="Liens">');
    parts.push(...renderList([], model.links));
    parts.push('</nav>');
  }

  parts.push('</main>');
  return parts.join('');
}

/**
 * Le corps des pages publiques sans donnée de base. Toute autre URL rend
 * `null` : les salles `noindex` gardent leur racine vide, et les pages
 * géographiques attendent la phase 2.
 */
export function staticSeoBody(pathname: string): SeoBodyModel | null {
  switch (pathname) {
    case '/':
      return {
        // Identique au `<h1>` de `routes/index.tsx` (`HOME_PAGE.title`).
        h1: 'La France se collectionne, case par case.',
        chapeau:
          'Un carnet de six charges, une charge rendue toutes les vingt minutes. Seize cases, une Pépite, et des milliers de lieux réels — régions, départements, communes, rues — à réunir en tableaux.',
        sections: [
          {
            title: 'Le Relevé Topographique',
            paragraphs: [
              'La grille est un carré de 4 × 4 de seize cases. Chaque ticket s’ouvre avec quatre coups de grattoir et une case standard déjà révélée gratuitement ; avec les deux grattages bonus de la Station-service et la case voisine du Belvédère, jusqu’à huit cases sur seize peuvent être ouvertes par ticket. Le premier ticket de la découverte sans compte garantit une carte de chaque catégorie, sans case pré-révélée. Les cases non ouvertes sont abandonnées à la fin du ticket. Sous la grille : une Pépite Rare ou mieux, deux Lieux jumelés, trois Panneaux et dix cartes communes ou rues (Peu commune au mieux) ; chaque case révélée annonce la distance de pas |L1 - L2| + |C1 - C2| jusqu’à la Pépite.',
              'Les panneaux : Station-Service rend deux coups de grattoir, Belvédère révèle gratuitement une case voisine, Rénovation élève d’un palier la prochaine carte révélée, quelle que soit sa catégorie, jusqu’à Mythique au plus ; une Commune ou une Rue gagne le différentiel du barème d’édition.',
              'Le carnet compte six charges au départ comme au plafond ; une charge revient toutes les vingt minutes, puis la régénération s’arrête au plafond. Les charges bonus — Palmarès, parrainage, cadeau d’accueil et série de jours — s’ajoutent hors plafond, ne se régénèrent pas et se consomment avant les charges normales.',
            ],
          },
          {
            title: 'Quatre façons de tenir un territoire',
            items: [
              'Les 18 régions, de 200 à 3 500 points selon leur édition.',
              'Les 101 départements, même échelle d’édition avec un bonus de population.',
              `Les ${FRANCE_COMMUNE_COUNT_LABEL} communes, rareté et score selon la population INSEE, d’environ 100 à 3 600 points.`,
              'Les rues, à la rareté inversée selon le nombre de communes qui portent le nom, jusqu’à 3 000 points pour un odonyme unique.',
              'La rareté plafonne à Mythique ; le panneau Rénovation élève d’un palier la prochaine carte révélée, quelle que soit sa catégorie.',
            ],
          },
          {
            title: 'La France se dessine depuis vos cartes',
            paragraphs: [
              'L’Atlas compose la carte de France à partir des lieux que vous possédez déjà, de la région au département puis à la commune.',
            ],
          },
          {
            title: 'Quatre cartes, un seul territoire',
            paragraphs: [
              'Un tableau expose une région, un département, une commune et une rue ; une carte n’occupe que l’emplacement de sa catégorie et peut servir dans autant de tableaux que voulu, sans limite de tableaux ni de soumissions. Les liens région-département, département-commune et commune-rue vérifiés donnent le multiplicateur : 0 lien ×1,0, 1 ×1,5, 2 ×2,5, 3 ×5,0. Le score, somme des quatre cartes multipliée, est figé à chaque écriture.',
            ],
          },
          {
            title: 'Le Palmarès en trois onglets',
            paragraphs: [
              'Le Jour : chacun est classé avec sa meilleure carte grattée de la journée ; les ex æquo du sommet reçoivent 10 écus chacun et le badge OR. La journée se remet à zéro chaque nuit à minuit UTC (1 h du matin en hiver, 2 h en été, heure de Paris). La Semaine, du lundi au dimanche, retient un meilleur tableau par joueur et récompense un podium à partir de trois joueurs distincts : 60 / 30 / 10 écus, 3 / 1 / 0 charges bonus, badges OR / ARGENT / BRONZE ; elle se remet à zéro le lundi à minuit UTC (1 h du matin en hiver, 2 h en été, heure de Paris).',
              'Le Thème tire chaque semaine deux types distincts parmi Région, Département et Commune — rues exclues — avec une lettre initiale par type, par exemple « Région en P ou Q · Département en A » ; un tableau participe si chaque type contraint porte une carte dont le nom commence par l’une des lettres, casse et accents ignorés, sans exigence de même région. Une seconde lettre est ajoutée quand la première compte trop peu de lieux. Podium : 75 / 45 / 25 écus, 4 / 2 / 1 charges bonus, badges OR / ARGENT / BRONZE ; aucun rattrapage rétroactif.',
              'Les récompenses sont versées à la clôture de la période, jamais pendant qu’elle court. Dans les deux classements hebdomadaires, une composition couronnée en S reste inéligible en S et S+1 et revient en lice en S+2 ; la couronne est personnelle. Les podiums passés sont archivés.',
            ],
          },
          {
            title: 'L’Atelier : la fusion des copies',
            paragraphs: [
              `${CRAFT_THRESHOLD} copies identiques — même catégorie, même lieu, même rareté — sont consommées exactement pour produire une carte du palier supérieur, jusqu’à Légendaire au maximum, jamais Mythique. La fusion est gratuite, instantanée et déterministe ; la carte porte le sceau de fusion.`,
              `Son score vaut le score d’édition du palier visé augmenté de ${Math.round(CRAFT_BONUS_RATIO * 100)} % de la moyenne des ${CRAFT_THRESHOLD} scores consommés. Une copie engagée dans un tableau peut être fusionnée : la carte produite reprend sa place et le score du tableau est réécrit, une semaine close étant réglée au préalable.`,
            ],
          },
          {
            title: 'Autour du cabinet',
            items: [
              '41 médailles récompensent la collection et les exploits ; leurs primes uniques cumulent 6 480 écus.',
              'Parrainage : un code personnel de 10 caractères, réclamé par le filleul dans les 7 jours, qualifié après 6 tickets distincts grattés ; le parrain reçoit 50 écus et le filleul 1 charge bonus, dans la limite de 10 filleuls par mois calendaire.',
              'Marché actif : on vend un exemplaire explicitement choisi ; dans un groupe de doublons, le représentant est l’exemplaire au meilleur score.',
            ],
          },
        ],
        links: [
          { href: '/rarete', label: 'Le barème complet des raretés' },
          { href: '/regions', label: 'Explorer les régions' },
          { href: '/register', label: 'Ouvrir le cabinet' },
        ],
      };
    case '/decouverte':
      return {
        // Identique au `<h1>`, au chapeau et aux `entryHighlights` rendus sur
        // `/decouverte` (`content/decouverte.ts`).
        h1: 'Découverte sans compte',
        chapeau:
          'Deux tickets d’essai vous attendent, sans charge ni inscription. Aucune session n’est créée avant votre clic sur « Essayer gratuitement » : chaque carte grattée vous est alors réservée, et créer votre compte vous permet de la retrouver dans votre cabinet.',
        sections: [
          {
            title: 'Deux tickets offerts',
            paragraphs: [
              'Deux tickets d’essai à gratter, sans consommer de charge. Le premier garantit une carte de chaque catégorie, sans case pré-révélée.',
            ],
          },
          {
            title: 'Sans inscription au départ',
            paragraphs: ['Ouvrez votre essai en un geste et découvrez de vraies cartes.'],
          },
          {
            title: 'Cartes récupérables',
            paragraphs: [
              'Créez votre compte pour retrouver chaque carte obtenue dans votre cabinet.',
            ],
          },
        ],
        links: [
          { href: '/register', label: 'Créer mon compte' },
          { href: '/login', label: 'Se connecter' },
          { href: '/regles', label: 'Les règles du jeu' },
          { href: '/', label: 'Retour à la vitrine' },
        ],
      };
    case '/regles':
      return {
        // Identique aux textes de `content/regles.ts` (`REGLES`).
        h1: 'Les règles du jeu',
        chapeau:
          'Le ticket, la Pépite, les tableaux, L’Atelier et la collection : l’essentiel d’Hexamap, étape par étape.',
        sections: [
          {
            title: 'Le ticket à gratter',
            paragraphs: [
              'Chaque ticket, le Relevé Topographique, est une grille de 16 cases (4 × 4). Il s’ouvre avec quatre coups de grattoir et une case standard déjà révélée gratuitement ; avec les deux grattages bonus de la Station-service et la case voisine du Belvédère, jusqu’à huit cases sur seize peuvent être ouvertes par ticket. Le premier ticket de la découverte sans compte garantit une carte de chaque catégorie, sans case pré-révélée. Les cases non ouvertes sont abandonnées à la fin du ticket.',
              'Sous la grille : une Pépite Rare ou mieux, deux Lieux jumelés, trois Panneaux et dix cartes communes ou rues (Peu commune au mieux).',
            ],
            items: [
              'Station-service : rend deux coups de grattoir.',
              'Belvédère : révèle gratuitement une case voisine.',
              'Rénovation : élève d’un palier la prochaine carte révélée, quelle que soit sa catégorie, jusqu’à Mythique au plus ; une Commune ou une Rue gagne le différentiel du barème d’édition.',
            ],
          },
          {
            title: 'La Pépite et la distance de pas',
            paragraphs: [
              'Chaque case révélée annonce la distance de pas qui la sépare de la Pépite : |L1 - L2| + |C1 - C2|, soit la différence de lignes plus la différence de colonnes sur la grille 4 × 4.',
              'La distance tombe à zéro sur la case de la Pépite. Le serveur ne transmet jamais sa position ni le contenu des cases non révélées tant que le ticket est en cours.',
            ],
          },
          {
            title: 'Le carnet de charges',
            paragraphs: [
              'Un ticket coûte une charge. Le carnet démarre avec six charges et plafonne à six ; une charge revient toutes les vingt minutes, puis la régénération s’arrête au plafond.',
              'Les charges bonus — Palmarès, parrainage, cadeau d’accueil et série de jours — s’ajoutent hors plafond, ne se régénèrent pas et se consomment avant les charges normales.',
            ],
          },
          {
            title: 'Les tableaux et l’alignement',
            paragraphs: [
              'Un tableau, ou une Planche, expose quatre emplacements : une Région, un Département, une Commune et une Rue. Chaque carte n’occupe que l’emplacement de sa catégorie, et une même carte peut servir dans autant de tableaux que vous le souhaitez, sans limite de tableaux ni de soumissions.',
              'Le serveur vérifie trois liens géographiques : la région contient le département, le département contient la commune, la rue existe réellement dans la commune.',
              'Chaque lien valide élève le multiplicateur : 0 lien ×1,0 ; 1 lien ×1,5 ; 2 liens ×2,5 ; 3 liens ×5,0. Le score du tableau, somme des quatre cartes multipliée, est figé à chaque écriture.',
            ],
          },
          {
            title: 'L’Atelier : la fusion des copies',
            paragraphs: [
              `${CRAFT_THRESHOLD} exemplaires identiques — même catégorie, même lieu, même rareté — sont consommés exactement pour produire une carte du palier supérieur. On ne fusionne que jusqu’à Légendaire : Légendaire et Mythique ne se fusionnent pas, et Mythique n’est jamais produit.`,
              `La fusion est gratuite, instantanée et déterministe. La carte produite vaut le score d’édition de son palier augmenté de ${Math.round(CRAFT_BONUS_RATIO * 100)} % de la moyenne des ${CRAFT_THRESHOLD} scores consommés.`,
              'Seules les copies en vente ou engagées dans un troc sont écartées. Une copie posée dans un tableau est consommée et élevée : la carte produite reprend sa place et le score du tableau est réécrit, une semaine déjà close étant réglée au préalable.',
              'Un refus de fusion indique toujours son motif chiffré : nombre d’exemplaires libres manquants, copies retenues en vente ou en troc, palier au plafond ou monument non fusionnable.',
              `La fonte des doublons est distincte de la fusion : ${MELT_SIZE} exemplaires libres d’une même rareté — au-delà du premier exemplaire de chaque carte — sont détruits pour une charge bonus, dans la limite de ${MELT_DAILY_CAP_DEFAULT} fontes par jour. Ne sont pas utilisées pour la fonte : les cartes verrouillées, posées dans un tableau, en vente, en troc ou aux enchères, ainsi que les monuments.`,
            ],
          },
          {
            title: 'La collection et la rareté',
            paragraphs: [
              'Quatre catégories de cartes se collectionnent : Région, Département, Commune et Rue. Les six paliers de rareté, de Commune à Mythique, ne s’appliquent pas tous à chaque case : chaque type de case renormalise les poids sur son propre sous-ensemble — une Pépite parmi Rare ou mieux, un Lieu jumelé parmi Peu commune ou Rare, une carte commune ou rue parmi Commune ou Peu commune.',
              'La rareté d’une commune est lue dans sa population municipale INSEE ; son score suit la formule 100 × log₁₀(max(P, 10))². La rareté d’une rue est inversée : elle dépend du nombre de communes qui portent ce nom, et son score suit 3 000 ÷ (1 + log₁₀(max(N, 1))).',
              'Une région et un département n’ont pas de rareté propre : la carte reçoit le score d’édition du palier tiré, et un département y ajoute un bonus de population, round(20 × log₁₀(max(P, 10))). La rareté plafonne à Mythique ; le score, lui, n’a pas de plafond.',
            ],
          },
          {
            title: 'La découverte sans compte',
            paragraphs: [
              'Un visiteur peut essayer Hexamap sans s’inscrire : il dispose de deux tickets d’essai, sans consommer de charge. Le premier garantit une carte de chaque catégorie, sans case pré-révélée.',
              'Chaque carte grattée est conservée : créez un compte ou connectez-vous pour la retrouver dans votre cabinet.',
            ],
          },
        ],
        links: [
          { href: '/rarete', label: 'Le barème des raretés' },
          { href: '/decouverte', label: 'Découverte sans compte' },
          { href: '/', label: 'Découvrir Hexamap' },
          { href: '/register', label: 'Créer un compte' },
        ],
      };
    case '/rarete':
      return {
        // Identique au `<h1>` de `routes/rarete.tsx` (`RARETE.title`).
        h1: 'Les Raretés',
        chapeau:
          'Pourquoi une commune est « Peu commune », pourquoi une rue peut valoir plus qu’une métropole : les six paliers, leurs seuils et les deux formules.',
        sections: [
          {
            title: 'Les six paliers',
            paragraphs: [
              'Chaque case grattée tire d’abord une catégorie, puis un palier de rareté, puis une carte au hasard dans ce palier. Les six poids de base sont renormalisés dans le sous-ensemble propre à chaque type de case : la répartition réelle est détaillée ci-dessous.',
            ],
            items: rarityWeightItems(),
          },
          {
            title: 'La répartition réelle par type de case',
            items: rarityDistributionItems(),
          },
          {
            title: 'Les deux formules',
            paragraphs: [
              'Score d’une commune : 100 × log₁₀(max(P, 10))², où P est la population, avec un plancher à 10 habitants.',
              'Score d’une rue : 3 000 ÷ (1 + log₁₀(max(N, 1))), où N est le nombre de communes qui portent ce nom de voie.',
            ],
          },
        ],
        links: [
          { href: '/regions', label: 'Les régions de France' },
          { href: '/', label: 'Découvrir Hexamap' },
        ],
      };
    case '/mentions-legales':
      return {
        // Identique au `<h1>` de `routes/mentions-legales.tsx`
        // (`MENTIONS_LEGALES.title`, rendu par `components/legal/legal-document.tsx`).
        h1: 'Mentions légales',
        chapeau:
          'Les informations d’identification exigées pour un service en ligne édité en France.',
        sections: [
          {
            title: 'Éditeur et hébergeur',
            paragraphs: [
              'Hexamap est édité par un particulier, éditeur non professionnel du jeu. Le service est hébergé par OVH SAS, 2 rue Kellermann, 59100 Roubaix, France.',
            ],
          },
          {
            title: 'Sources de données',
            paragraphs: [
              'Les données publiques sont utilisées sous Licence Ouverte 2.0 (Etalab) ; la Base Adresse Nationale vient de l’IGN, de La Poste et d’Etalab, les populations de l’INSEE, les contours d’IGN Admin Express.',
            ],
          },
        ],
        links: [{ href: '/', label: 'Revenir à l’accueil' }],
      };
    case '/confidentialite':
      return {
        // Identique au `<h1>` de `routes/confidentialite.tsx`
        // (`CONFIDENTIALITE.title`, rendu par `components/legal/legal-document.tsx`).
        h1: 'Politique de confidentialité',
        chapeau:
          'Ce que le service conserve, pourquoi, combien de temps, et comment exercer ses droits.',
        sections: [
          {
            title: 'Ce qui est conservé',
            paragraphs: [
              'Données de compte, de session et de jeu, ainsi que la préférence de son gardée dans le navigateur. Aucune mesure d’audience, aucun traceur publicitaire.',
            ],
          },
          {
            title: 'Vos droits',
            paragraphs: [
              'Les droits d’accès, de rectification, d’effacement, de limitation, d’opposition et de portabilité s’exercent auprès de l’éditeur ; une réclamation peut être adressée à la CNIL.',
            ],
          },
        ],
        links: [{ href: '/', label: 'Revenir à l’accueil' }],
      };
    case '/register':
      return {
        // Identique au `<h1>` de `routes/register.tsx`.
        h1: 'Inscription',
        chapeau: 'Rejoignez Hexamap et commencez votre collection.',
        sections: [
          {
            title: 'Ce qu’ouvre un compte',
            items: [
              'Un premier bordereau topographique et son carnet de charges.',
              'Le Relevé, la collection et les tableaux.',
              'Les médailles et le grand-livre des écus.',
            ],
          },
        ],
        links: [{ href: '/', label: 'Découvrir Hexamap' }],
      };
    default:
      return null;
  }
}

/* ------------------------------------------------------------------------- *
 * Les pages géographiques : l'index des régions, une région, un département.
 *
 * Les textes reprennent ceux que le front rend déjà (`content/geo.ts` et les
 * pages `regions_.$code.tsx` / `departements_.$code.tsx`) : le corps servi doit
 * être le même que celui que React affichera une seconde plus tard, sinon le
 * lecteur voit deux versions. Aucune section n'est inventée : statistiques de
 * découverte, chronique, départements, communes les plus cotées, voisins.
 * ------------------------------------------------------------------------- */

/** Une commune telle que le référentiel la donne : la rareté est encore une clé. */
export interface GeoCommuneInput {
  /** Code INSEE, requis pour un lien vers une fiche de l'échantillon. */
  code?: string;
  nom: string;
  rarity: Rarity;
  population?: number;
  score?: number;
}

/** La commune au moment du rendu : son libellé de rareté est déjà résolu. */
export interface SeoGeoCommune {
  nom: string;
  rarityLabel: string;
  population?: number;
  score?: number;
}

export interface SeoGeoRegion {
  code: string;
  nom: string;
}

/**
 * La chronique d'un lieu. Le crédit fait partie de la donnée, pas de la mise en
 * forme : une chronique sans licence ni source ne doit pas pouvoir s'afficher.
 */
export interface SeoChronique {
  resume: string;
  faits: Array<{ label: string; valeur: string }>;
  sourceTitre: string | null;
  sourceUrl: string;
  licence: string;
}

/**
 * Agrégats publics d'un territoire, calculés sur les seules cartes `COMMUNE` :
 * aucun `user_id`, aucune grille, aucune case verrouillée.
 */
export interface GeoStats {
  players: number;
  communesDiscovered: number;
}

export type GeoStatsScope = 'region' | 'departement';

/** Titre partagé entre le corps prérendu et le bloc React (parité vérifiée par spec). */
export const GEO_STATS_TITLE = 'La découverte en chiffres';

export interface GeoRegionInput {
  code: string;
  nom: string;
  departments: Array<{ code: string; nom: string; communes?: number }>;
  /** Total des communes de la région, tous paliers confondus. */
  communes: number;
  topCommunes: GeoCommuneInput[];
  chronique?: SeoChronique | null;
  stats?: GeoStats | null;
}

export interface GeoDepartementInput {
  code: string;
  nom: string;
  /** Total des communes du département, tous paliers confondus. */
  communes: number;
  region: SeoGeoRegion;
  topCommunes: GeoCommuneInput[];
  neighbours: SeoGeoRegion[];
  chronique?: SeoChronique | null;
  stats?: GeoStats | null;
}

// Mêmes règles de comptage que `content/geo.ts` : le singulier se déduit du
// suffixe, et le nombre reste brut (le front n'y met pas de séparateur).
const NUMBER_FORMAT = new Intl.NumberFormat('fr-FR');

function communesCount(count: number): string {
  return count === 1 ? '1 commune' : `${count} communes`;
}

function departementsCount(count: number): string {
  return count === 1 ? '1 département' : `${count} départements`;
}

/**
 * La phrase courte et unique d'un territoire, partagée par le corps prérendu et
 * l'UI. Déterministe : zéro joueur ou zéro commune découverte donne la même
 * formulation neutre, jamais un chiffre négatif ni une phrase vide.
 */
export function geoStatsSentence(stats: GeoStats, communes: number, scope: GeoStatsScope): string {
  const territory = scope === 'region' ? 'cette région' : 'ce département';
  if (stats.players <= 0 || stats.communesDiscovered <= 0) {
    return `Aucun joueur n’a encore découvert de commune de ${territory}.`;
  }
  const players = NUMBER_FORMAT.format(stats.players);
  const discovered = NUMBER_FORMAT.format(stats.communesDiscovered);
  const total = NUMBER_FORMAT.format(communes);
  const playerWord = stats.players === 1 ? 'joueur' : 'joueurs';
  const verb = stats.players === 1 ? 'a' : 'ont';
  if (communes === 1 && stats.communesDiscovered === 1) {
    return `Déjà ${players} ${playerWord} ${verb} découvert l’unique commune de ${territory}.`;
  }
  const communeWord = communes === 1 ? 'commune' : 'communes';
  return `Déjà ${players} ${playerWord} ${verb} découvert ${discovered} des ${total} ${communeWord} de ${territory}.`;
}

function statsSection(
  stats: GeoStats | null | undefined,
  communes: number,
  scope: GeoStatsScope,
): SeoBodySection[] {
  if (stats === null || stats === undefined) return [];
  return [{ title: GEO_STATS_TITLE, paragraphs: [geoStatsSentence(stats, communes, scope)] }];
}

function toSeoCommune(commune: GeoCommuneInput): SeoGeoCommune {
  const resolved: SeoGeoCommune = {
    nom: commune.nom,
    rarityLabel: RARITY_LABELS[commune.rarity],
  };
  if (commune.population !== undefined) resolved.population = commune.population;
  if (commune.score !== undefined) resolved.score = commune.score;
  return resolved;
}

/** « Lyon — Mythique · 522 250 habitants · 3 500 pts », comme la fiche React. */
function communeItem(commune: SeoGeoCommune): string {
  const parts = [commune.rarityLabel];
  if (commune.population !== undefined) {
    parts.push(`${NUMBER_FORMAT.format(commune.population)} habitants`);
  }
  if (commune.score !== undefined) {
    parts.push(`${NUMBER_FORMAT.format(commune.score)} pts`);
  }
  return `${commune.nom} — ${parts.join(' · ')}`;
}

/**
 * La chronique et son crédit. La licence, le titre de la source et l'URL sont
 * une obligation (CC BY-SA 4.0) : la section ne peut pas être rendue sans eux.
 */
function chroniqueSection(chronique: SeoChronique): SeoBodySection {
  const source = chronique.sourceTitre ?? 'Wikipédia en français';
  const section: SeoBodySection = {
    title: 'La chronique du lieu',
    paragraphs: [chronique.resume, `Source : ${source}, sous licence ${chronique.licence}.`],
  };
  if (chronique.faits.length > 0) {
    section.items = chronique.faits.map((fait) => `${fait.label} : ${fait.valeur}`);
  }
  return section;
}

function chroniqueLink(chronique: SeoChronique): SeoBodyLink {
  return { href: chronique.sourceUrl, label: 'Lire la source de la chronique' };
}

/**
 * Les communes d'un palier doté d'une fiche publique deviennent des liens ;
 * les autres restent du texte. Le maillage ne pointe jamais vers une URL hors
 * échantillon (`isCommunePage`).
 */
function communeEntries(communes: readonly GeoCommuneInput[]): {
  items: string[];
  links: SeoBodyLink[];
} {
  const items: string[] = [];
  const links: SeoBodyLink[] = [];
  for (const commune of communes) {
    const label = communeItem(toSeoCommune(commune));
    if (commune.code !== undefined && isCommunePage(commune.code, commune.rarity)) {
      links.push({ href: `/communes/${commune.code}`, label });
    } else {
      items.push(label);
    }
  }
  return { items, links };
}

function topCommunesSection(topCommunes: GeoCommuneInput[]): SeoBodySection[] {
  if (topCommunes.length === 0) return [];
  const { items, links } = communeEntries(topCommunes);
  const section: SeoBodySection = { title: 'Les communes les plus cotées' };
  if (items.length > 0) section.items = items;
  if (links.length > 0) section.links = links;
  return [section];
}

/** `/regions/:code` : le nom, les comptes, la chronique, les départements, le classement. */
export function regionSeoBody(input: GeoRegionInput): SeoBodyModel {
  const sections: SeoBodySection[] = [];
  sections.push(...statsSection(input.stats, input.communes, 'region'));
  if (input.chronique) sections.push(chroniqueSection(input.chronique));

  if (input.departments.length > 0) {
    sections.push({
      title: 'Les départements',
      links: input.departments.map((department) => ({
        href: `/departements/${department.code}`,
        label:
          department.communes === undefined
            ? department.nom
            : `${department.nom} — ${communesCount(department.communes)}`,
      })),
    });
  }

  sections.push(...topCommunesSection(input.topCommunes));

  const links: SeoBodyLink[] = [{ href: '/regions', label: 'Toutes les régions' }];
  if (input.chronique) links.push(chroniqueLink(input.chronique));

  return {
    h1: input.nom,
    chapeau: `${departementsCount(input.departments.length)} · ${communesCount(input.communes)}`,
    sections,
    links,
  };
}

/** `/departements/:code` : le nom, les comptes, la chronique et ses repères, le classement, les voisins. */
export function departementSeoBody(input: GeoDepartementInput): SeoBodyModel {
  const sections: SeoBodySection[] = [];
  sections.push(...statsSection(input.stats, input.communes, 'departement'));
  if (input.chronique) sections.push(chroniqueSection(input.chronique));

  sections.push(...topCommunesSection(input.topCommunes));

  if (input.neighbours.length > 0) {
    sections.push({
      title: 'Départements voisins',
      links: input.neighbours.map((neighbour) => ({
        href: `/departements/${neighbour.code}`,
        label: neighbour.nom,
      })),
    });
  }

  const links: SeoBodyLink[] = [
    { href: `/regions/${input.region.code}`, label: `Revenir à la région ${input.region.nom}` },
    { href: '/regions', label: 'Toutes les régions' },
  ];
  if (input.chronique) links.push(chroniqueLink(input.chronique));

  return {
    h1: input.nom,
    // Même sous-ligne que `departements_.$code.tsx` : comptes, puis la région.
    chapeau: `${communesCount(input.communes)} · région ${input.region.nom}`,
    sections,
    links,
  };
}

export interface GeoCommuneDetailInput {
  code: string;
  nom: string;
  population: number;
  rarity: Rarity;
  score: number;
  departement: { code: string; nom: string };
  region: { code: string; nom: string };
  neighbours: GeoCommuneInput[];
  chronique?: SeoChronique | null;
}

function communeNeighboursSection(neighbours: readonly GeoCommuneInput[]): SeoBodySection | null {
  if (neighbours.length === 0) return null;
  const { items, links } = communeEntries(neighbours);
  const section: SeoBodySection = { title: 'Communes voisines' };
  if (items.length > 0) section.items = items;
  if (links.length > 0) section.links = links;
  return section;
}

/**
 * `/communes/:code` : les faits de la commune, son territoire parent et
 * ses communes voisines. Les voisines hors échantillon restent du texte pour ne
 * pas promettre une fiche qui n'existe pas.
 */
export function communeSeoBody(input: GeoCommuneDetailInput): SeoBodyModel {
  const rarityLabel = RARITY_LABELS[input.rarity];
  const population = NUMBER_FORMAT.format(input.population);
  const score = NUMBER_FORMAT.format(input.score);
  const sections: SeoBodySection[] = [
    {
      title: 'La commune',
      items: [
        `Code INSEE : ${input.code}`,
        `Population : ${population} habitants`,
        `Rareté : ${rarityLabel}`,
        `Score : ${score} pts`,
      ],
    },
    {
      title: 'Le territoire',
      links: [
        {
          href: `/departements/${input.departement.code}`,
          label: `Département ${input.departement.nom}`,
        },
        {
          href: `/regions/${input.region.code}`,
          label: `Région ${input.region.nom}`,
        },
      ],
    },
  ];

  if (input.chronique) sections.push(chroniqueSection(input.chronique));
  const neighbours = communeNeighboursSection(input.neighbours);
  if (neighbours !== null) sections.push(neighbours);

  const links: SeoBodyLink[] = [
    {
      href: `/departements/${input.departement.code}`,
      label: `Le département ${input.departement.nom}`,
    },
    { href: `/regions/${input.region.code}`, label: `La région ${input.region.nom}` },
    { href: '/regions', label: 'Toutes les régions' },
  ];
  if (input.chronique) links.push(chroniqueLink(input.chronique));

  return {
    h1: input.nom,
    chapeau: `${rarityLabel} · ${population} habitants · ${score} pts`,
    sections,
    links,
  };
}

/** `/regions` : le titre de l'index, son chapeau, et les régions liées. */
export function regionsIndexSeoBody(regions: SeoGeoRegion[]): SeoBodyModel {
  return {
    // Identiques à `GEO.regionsTitle` et `GEO.regionsSubtitle` (`content/geo.ts`).
    h1: 'Les régions de France',
    chapeau: 'Chaque région, ses départements, ses communes et leur rareté.',
    sections: [
      {
        title: 'Les régions',
        links: regions.map((region) => ({
          href: `/regions/${region.code}`,
          label: region.nom,
        })),
      },
    ],
    links: [{ href: '/', label: 'Découvrir Hexamap' }],
  };
}

/* ------------------------------------------------------------------------- *
 * Les vitrines publiques : `/players/:id`.
 *
 * Le modèle est pur et partagé : l'API le remplit depuis `loadPlayerProfile`
 * (projection en liste blanche, anonyme) et le rend avant `index.html`. Les
 * libellés reprennent ceux de la page React (`content/player-profile.ts`,
 * `content/tickets.ts`) : aucun champ interdit (§2.9) n'entre dans le modèle.
 * ------------------------------------------------------------------------- */

const CATEGORY_LABELS: Record<Category, string> = {
  REGION: 'Région',
  DEPARTEMENT: 'Département',
  COMMUNE: 'Commune',
  RUE: 'Rue',
};

/** L'ordre des quatre emplacements d'un tableau : index = catégorie. */
const SHOWCASE_SLOT_CATEGORIES: readonly Category[] = ['REGION', 'DEPARTEMENT', 'COMMUNE', 'RUE'];

const MULTIPLIER_FORMAT = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const MEMBER_SINCE_FORMAT = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export interface PlayerShowcaseCompleteness {
  category: Category;
  owned: number;
  total: number;
}

export interface PlayerShowcaseSlot {
  category: Category;
  rarity: Rarity;
  nom: string;
  score?: number;
}

export interface PlayerShowcaseBadge {
  key: string;
  label: string;
  periodLabel?: string;
}

export interface PlayerShowcaseBestTableau {
  name: string;
  score: number;
  multiplier: number;
  links: number;
  slots: Array<PlayerShowcaseSlot | null>;
}

/**
 * L'entrée du corps prérendu d'une vitrine. Elle ne dépend pas de l'API : le
 * service projette `PlayerProfile` (déjà en liste blanche) dans cette forme.
 */
export interface PlayerShowcaseSeoInput {
  displayName: string;
  bio: string | null;
  title?: string | null;
  memberSince?: string;
  cardsOwned: number;
  completeness: PlayerShowcaseCompleteness[];
  openListings: number;
  friendCount: number;
  bestTableau: PlayerShowcaseBestTableau | null;
  achievements?: string[];
  badges?: PlayerShowcaseBadge[];
}

function memberSinceLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : MEMBER_SINCE_FORMAT.format(date);
}

/** Même formulation que `bestTableauLinksLabel` côté web. */
function alignmentLinksLabel(links: number): string {
  if (links <= 0) return 'Aucun lien d’alignement';
  return links === 1 ? '1 lien d’alignement' : `${links} liens d’alignement`;
}

function badgeMetalLabel(key: string): string {
  return Object.hasOwn(PALMARES_BADGE_LABELS, key)
    ? PALMARES_BADGE_LABELS[key as PalmaresBadgeKey]
    : key;
}

function showcaseSlotItem(category: Category, slot: PlayerShowcaseSlot | null): string {
  if (slot === null) {
    return `${CATEGORY_LABELS[category]} : Emplacement vide`;
  }
  const parts = [`${CATEGORY_LABELS[slot.category]} : ${slot.nom}`, RARITY_LABELS[slot.rarity]];
  if (slot.score !== undefined) parts.push(`${NUMBER_FORMAT.format(slot.score)} pts`);
  return parts.join(' · ');
}

function showcaseBestTableauSection(best: PlayerShowcaseBestTableau | null): SeoBodySection {
  if (best === null) {
    return { title: 'Meilleur tableau', paragraphs: ['Aucun tableau composé.'] };
  }

  return {
    title: 'Meilleur tableau',
    paragraphs: [
      `${best.name} — ${NUMBER_FORMAT.format(best.score)} pts · ×${MULTIPLIER_FORMAT.format(best.multiplier)}`,
      alignmentLinksLabel(best.links),
    ],
    items: SHOWCASE_SLOT_CATEGORIES.map((category, index) =>
      showcaseSlotItem(category, best.slots[index] ?? null),
    ),
  };
}

/**
 * `/players/:id` : le pseudo en titre, la bio (ou son repli), les compteurs, la
 * complétude, le meilleur tableau, puis les médailles et badges fournis.
 */
export function playerShowcaseSeoBody(input: PlayerShowcaseSeoInput): SeoBodyModel {
  const bio = input.bio !== null && input.bio.trim().length > 0 ? input.bio : null;

  const counterItems: string[] = [];
  if (input.title !== null && input.title !== undefined && input.title.trim().length > 0) {
    counterItems.push(`Titre : ${input.title}`);
  }
  if (input.memberSince !== undefined) {
    counterItems.push(`Membre depuis le ${memberSinceLabel(input.memberSince)}`);
  }
  counterItems.push(
    `Cartes possédées : ${NUMBER_FORMAT.format(input.cardsOwned)}`,
    `Annonces ouvertes : ${NUMBER_FORMAT.format(input.openListings)}`,
    `Amis : ${NUMBER_FORMAT.format(input.friendCount)}`,
  );

  const sections: SeoBodySection[] = [
    { title: 'Compteurs', items: counterItems },
    {
      title: 'Complétude',
      items: input.completeness.map(
        (entry) =>
          `${CATEGORY_LABELS[entry.category]} : ${NUMBER_FORMAT.format(entry.owned)} / ${NUMBER_FORMAT.format(entry.total)}`,
      ),
    },
    showcaseBestTableauSection(input.bestTableau),
  ];

  if (input.achievements !== undefined && input.achievements.length > 0) {
    sections.push({ title: 'Médailles', items: [...input.achievements] });
  }

  if (input.badges !== undefined && input.badges.length > 0) {
    sections.push({
      title: 'Badges de concours',
      items: input.badges.map((badge) => `${badgeMetalLabel(badge.key)} · ${badge.label}`),
    });
  }

  return {
    h1: input.displayName,
    chapeau: bio ?? `La vitrine publique de ${input.displayName} sur Hexamap.`,
    sections,
    links: [
      { href: '/', label: 'Découvrir Hexamap' },
      { href: '/regions', label: 'Toutes les régions' },
    ],
  };
}

/* ------------------------------------------------------------------------- *
 * La page partageable d'une carte gagnée : le nom de la carte en titre, ses
 * faits publics et le lien vers son lieu. Aucune donnée privée : le pseudo
 * arrive déjà filtré par l'API (`null` si la vitrine est privée).
 * ------------------------------------------------------------------------- */

export interface ShareCardSeoInput {
  nom: string;
  categoryLabel: string;
  rarityLabel: string | null;
  scoreLabel: string | null;
  pseudo: string | null;
  region: { code: string; nom: string } | null;
  departement: { code: string; nom: string } | null;
}

export function shareCardSeoBody(input: ShareCardSeoInput): SeoBodyModel {
  const facts: string[] = [`Catégorie : ${input.categoryLabel}`];
  if (input.rarityLabel !== null) facts.push(`Rareté : ${input.rarityLabel}`);
  if (input.scoreLabel !== null) facts.push(`Score : ${input.scoreLabel}`);

  const sections: SeoBodySection[] = [{ title: 'La carte', items: facts }];
  const placeLinks: SeoBodyLink[] = [];
  if (input.region !== null) {
    placeLinks.push({
      href: `/regions/${input.region.code}`,
      label: `La région ${input.region.nom}`,
    });
  }
  if (input.departement !== null) {
    placeLinks.push({
      href: `/departements/${input.departement.code}`,
      label: `Le département ${input.departement.nom}`,
    });
  }
  if (placeLinks.length > 0) {
    sections.push({ title: 'Le lieu', links: placeLinks });
  }

  return {
    h1: input.nom,
    chapeau:
      input.pseudo === null
        ? 'Une carte partagée depuis la collection d’un joueur Hexamap.'
        : `Une carte de la collection de ${input.pseudo}, partagée sur Hexamap.`,
    sections,
    links: [
      { href: '/', label: 'Découvrir Hexamap' },
      { href: '/regions', label: 'Toutes les régions' },
    ],
  };
}

/* ------------------------------------------------------------------------- *
 * Les archives du Palmarès : l'index des semaines closes et le podium d'une
 * période. Le modèle est pur ; l'API le remplit depuis le règlement gelé et
 * vérifie l'existence de la période avant de servir la page.
 * ------------------------------------------------------------------------- */

/** « Semaine 49 de 2026 » — libellé court de la liste des archives. */
function archiveWeekListLabel(label: string): string {
  return `Semaine ${Number(label.slice(6))} de ${label.slice(0, 4)}`;
}

export interface PalmaresArchiveWeekSummary {
  label: string;
  settledAt?: string;
}

export interface PalmaresArchiveSeoWinner {
  rank: number;
  score: number;
  player: { pseudo: string };
  cards: ReadonlyArray<{ nom: string; rarity: Rarity }>;
}

export interface PalmaresArchiveSeoInput {
  kind: PalmaresArchiveKind;
  label: string;
  settledAt: string;
  winners: ReadonlyArray<PalmaresArchiveSeoWinner>;
}

const ARCHIVE_SETTLED_FORMAT = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function archiveSettledLabel(iso: string): string | null {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : ARCHIVE_SETTLED_FORMAT.format(date);
}

function archiveWinnerItem(winner: PalmaresArchiveSeoWinner): string {
  const cards = winner.cards
    .map((card) => `${card.nom} (${RARITY_LABELS[card.rarity]})`)
    .join(', ');
  const cardSuffix = cards.length > 0 ? ` — ${cards}` : '';
  return `#${winner.rank} ${winner.player.pseudo} — ${NUMBER_FORMAT.format(winner.score)} pts${cardSuffix}`;
}

/** `/archives/palmares` : titre de l'index, chapeau et liste des semaines closes. */
export function palmaresArchivesIndexSeoBody(
  weeks: ReadonlyArray<PalmaresArchiveWeekSummary>,
): SeoBodyModel {
  const links: SeoBodyLink[] = weeks.map((week) => ({
    href: `${PALMARES_ARCHIVES_PATH}/${week.label}`,
    label: archiveWeekListLabel(week.label),
  }));
  const listSection: SeoBodySection =
    links.length > 0
      ? { title: 'Les semaines closes', links }
      : {
          title: 'Les semaines closes',
          paragraphs: ['Aucune semaine close. Le premier podium ouvrira ce registre.'],
        };

  return {
    h1: 'Les archives du Palmarès',
    chapeau: 'Chaque semaine close : le podium, son score et ses quatre lieux.',
    sections: [listSection],
    links: [{ href: '/palmares', label: 'Revenir au Palmarès' }],
  };
}

/** `/archives/palmares/:label` : podium, gagnants, cartes et liens de retour. */
export function palmaresArchiveSeoBody(input: PalmaresArchiveSeoInput): SeoBodyModel {
  const title = palmaresArchiveTitle(input.label) ?? 'Le Palmarès — archives';
  const description =
    palmaresArchiveDescription(input.label) ??
    (input.kind === 'WEEK'
      ? 'Le podium d’une semaine close : les meilleurs tableaux, leur score et leurs quatre lieux.'
      : 'La plus haute carte grattée d’un jour : son score et son lieu.');
  const settled = archiveSettledLabel(input.settledAt);
  const chapeau = settled === null ? description : `${description} Réglée le ${settled}.`;

  return {
    h1: title,
    chapeau,
    sections: [
      {
        title: 'Podium',
        items:
          input.winners.length > 0
            ? input.winners.map((winner) => archiveWinnerItem(winner))
            : ['Aucun gagnant enregistré pour cette période.'],
      },
    ],
    links: [
      { href: PALMARES_ARCHIVES_PATH, label: 'Toutes les archives du Palmarès' },
      { href: '/palmares', label: 'Le Palmarès' },
    ],
  };
}
