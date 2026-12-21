import {
  AUCTION_DEFAULT_ANTISNIPE_SECONDS,
  AUCTION_DEFAULT_MAX_ACTIVE,
  AUCTION_DEFAULT_MAX_DURATION_HOURS,
  AUCTION_DEFAULT_MIN_DURATION_HOURS,
  CIRCLE_CODE_LENGTH,
  CIRCLE_MAX_MEMBERS,
  CIRCLE_WEEKLY_TIERS,
  CIRCLES_ENABLED,
  CRAFT_BONUS_RATIO,
  CRAFT_THRESHOLD,
  EDITION_SCORE,
  MELT_DAILY_CAP_DEFAULT,
  MELT_SIZE,
  MONUMENTS_DRAW_FRAGMENTS_DEFAULT,
  nextCraftRarity,
  RARITY,
  RARITY_LABELS,
  type Rarity,
  STREAK_MILESTONE_DAY,
  WISHLIST_DEFAULT_MAX,
} from '@hexamap/shared';
import { ATLAS_ROOM } from './atlas';

/**
 * Le mode d'emploi des salles, en langage simple : la section « Règles des
 * salles » de `/` et les panneaux « ? » de chaque salle
 * (DESIGN_SYSTEM.md §8.23).
 *
 * Tous les textes visibles sont ici ; aucune route n'écrit une phrase en dur.
 * Les seuils partagés sont importés de `@hexamap/shared` pour rester alignés
 * sur les règles exécutables.
 */

type RulesRoomKey =
  | 'cercles'
  | 'encheres'
  | 'fonte'
  | 'patrimoine'
  | 'quetes'
  | 'souhaits'
  | 'revelation';

type RulesRoomPath =
  | '/cercles'
  | '/market'
  | '/atelier'
  | '/patrimoine'
  | '/quetes'
  | '/souhaits'
  | '/compte';

interface RulesHomeCard {
  readonly key: RulesRoomKey;
  readonly title: string;
  readonly body: string;
  readonly points: readonly string[];
  readonly to: RulesRoomPath;
  readonly linkLabel: string;
}

const ANTI_SNIPE_MINUTES = AUCTION_DEFAULT_ANTISNIPE_SECONDS / 60;

const numberFormatter = new Intl.NumberFormat('fr-FR');
const percentFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  maximumFractionDigits: 1,
});

/** Le barème de fusion, de `COMMUNE` jusqu'au palier que la fusion produit. */
const CRAFT_LADDER = (() => {
  const parts: string[] = [];
  let rarity: Rarity | null = RARITY[0];
  while (rarity !== null) {
    parts.push(`${RARITY_LABELS[rarity]} ${numberFormatter.format(EDITION_SCORE[rarity])}`);
    rarity = nextCraftRarity(rarity);
  }
  return parts.join(' → ');
})();

const CIRCLE_TIER_POINTS = CIRCLE_WEEKLY_TIERS.map((tier) => {
  const rarityParts: string[] = [];
  if (tier.epiques > 0) {
    rarityParts.push(`${tier.epiques} ${tier.epiques === 1 ? 'Épique' : 'Épiques'}`);
  }
  if (tier.legendaires > 0) {
    rarityParts.push(
      `${tier.legendaires} ${tier.legendaires === 1 ? 'Légendaire' : 'Légendaires'}`,
    );
  }
  if (tier.mythiques > 0) {
    rarityParts.push(`${tier.mythiques} ${tier.mythiques === 1 ? 'Mythique' : 'Mythiques'}`);
  }
  const conditions = [`${tier.distinctCards} cartes différentes`, ...rarityParts].join(', ');
  return `${tier.label} : ${conditions} → ${tier.rewardEcus} écus par membre.`;
});

const RULES_HOME_CARDS = [
  {
    key: 'cercles',
    title: 'Les Cercles',
    body: `Réunissez jusqu’à ${CIRCLE_MAX_MEMBERS} joueurs : ensemble, vous faites progresser le cercle chaque semaine et partagez les récompenses.`,
    points: [
      `Chaque semaine, le cercle additionne les cartes différentes trouvées par ses membres et les cartes Épiques, Légendaires et Mythiques obtenues.`,
      ...CIRCLE_TIER_POINTS,
      `Chaque membre réclame une récompense une fois par palier atteint. Jusqu’à ${CIRCLE_MAX_MEMBERS} membres par cercle, un seul cercle par joueur, et on rejoint avec un code d’invitation de ${CIRCLE_CODE_LENGTH} caractères.`,
    ],
    to: '/cercles',
    linkLabel: 'Ouvrir Les Cercles',
  },
  {
    key: 'encheres',
    title: 'Les Enchères',
    body: 'Vendez une carte aux enchères ou misez sur celles des autres dans l’onglet Enchères du Comptoir.',
    points: [
      `Chaque mise est réservée sur votre solde ; l’ancienne mise est rendue à son joueur. Le vendeur ne peut pas miser sur sa propre enchère.`,
      `Une enchère dure de ${AUCTION_DEFAULT_MIN_DURATION_HOURS} à ${AUCTION_DEFAULT_MAX_DURATION_HOURS} heures, avec ${AUCTION_DEFAULT_MAX_ACTIVE} enchères en cours au maximum par vendeur.`,
      `Une mise placée dans les ${ANTI_SNIPE_MINUTES} dernières minutes prolonge la fin de ${ANTI_SNIPE_MINUTES} minutes.`,
      `Vous ne pouvez pas mettre en vente votre dernier exemplaire d’une carte : il faut en avoir au moins deux. Une carte en vente reste bloquée jusqu’à la fin de l’enchère.`,
      `À la fin, le gagnant reçoit la carte et le vendeur les écus. Sans aucune mise, l’enchère s’arrête et la carte vous est rendue.`,
    ],
    to: '/market',
    linkLabel: 'Ouvrir Le Comptoir — Enchères',
  },
  {
    key: 'fonte',
    title: 'La fonte des doublons',
    body: `À L’Atelier, ${MELT_SIZE} cartes en double d’une même rareté se fondent en une charge bonus.`,
    points: [
      `Seuls les exemplaires au-delà de votre premier exemplaire de chaque carte sont utilisables : votre première copie est toujours gardée.`,
      `Les cartes verrouillées, en vente, en troc, aux enchères, posées dans un tableau ou monuments ne sont pas utilisées.`,
      `L’opération est définitive et limitée à ${MELT_DAILY_CAP_DEFAULT} fontes par jour.`,
      `La fusion classique reste disponible : ${CRAFT_THRESHOLD} exemplaires identiques (même catégorie, même référence, même rareté) donnent une carte du palier supérieur, jusqu’à Légendaire au plus ; Mythique n’est jamais produit.`,
      `Un refus de fusion indique son motif chiffré : exemplaires libres manquants, copies en vente ou en troc, palier au plafond ou monument non fusionnable.`,
    ],
    to: '/atelier',
    linkLabel: 'Ouvrir L’Atelier',
  },
  {
    key: 'patrimoine',
    title: 'Le Patrimoine',
    body: 'Collectionnez les monuments de France grâce aux fragments gagnés en complétant les quêtes et au Palmarès Thème.',
    points: [
      `Deux façons de gagner un fragment : réclamer toutes les quêtes du jour, ou atteindre la 1re place du classement Thème du Palmarès. Un fragment par source et par règlement, attribué à chaque ex æquo de la 1re place.`,
      `${MONUMENTS_DRAW_FRAGMENTS_DEFAULT} fragments permettent d’ouvrir un carnet, qui révèle un monument que vous ne possédez pas encore.`,
      `Les monuments forment une collection personnelle : ils ne servent ni dans les tableaux, ni dans les échanges, ni à la vente, et ne rapportent aucun bonus de jeu.`,
    ],
    to: '/patrimoine',
    linkLabel: 'Ouvrir Le Patrimoine',
  },
  {
    key: 'quetes',
    title: 'Les Quêtes',
    body: 'Des missions vous attendent chaque jour, avec un bonus quand toutes sont réclamées et une récompense pour la régularité.',
    points: [
      `Les missions du jour : gratter des tickets, obtenir une légendaire et obtenir des épiques ; enregistrer un tableau s’ajoute dès que vous possédez une carte de région. Fusionner des cartes à L’Atelier n’est proposée qu’à partir de J+7 après votre inscription (7 jours calendaires écoulés, soit le 8e jour en comptant le jour d’inscription).`,
      `Chaque mission terminée rapporte des écus à réclamer.`,
      `Quand toutes les missions disponibles sont réclamées, vous recevez un bonus en écus et un fragment de patrimoine.`,
      `Revenez chaque jour : ${STREAK_MILESTONE_DAY} jours consécutifs d’activité rapportent une charge bonus.`,
    ],
    to: '/quetes',
    linkLabel: 'Ouvrir Les Quêtes',
  },
  {
    key: 'souhaits',
    title: 'Mes Souhaits',
    body: 'Listez les cartes que vous cherchez : le Comptoir vous prévient quand l’une d’elles est mise en vente, et vos amis savent quoi vous proposer.',
    points: [
      `Ajoutez jusqu’à ${WISHLIST_DEFAULT_MAX} cartes à votre liste, depuis la recherche de la salle ou la fiche d’une carte.`,
      `Quand une carte souhaitée est mise en vente au Comptoir, vous recevez une notification et l’annonce porte la mention « Souhaitée ».`,
      `Sous chaque souhait, vous voyez les amis qui ont un double de cette carte et peuvent vous l’échanger.`,
    ],
    to: '/souhaits',
    linkLabel: 'Ouvrir Mes Souhaits',
  },
  {
    key: 'revelation',
    title: 'La révélation et le son',
    body: 'Chaque carte révélée apparaît avec une petite mise en scène adaptée à sa rareté, et un son discret peut l’accompagner si vous l’activez.',
    points: [
      `La mise en scène d’une carte révélée varie selon sa rareté. Elle est coupée automatiquement si votre appareil demande de réduire les animations.`,
      `Le son est désactivé par défaut : vous pouvez l’activer dans Mon compte, et il ne se déclenche que si vous l’avez choisi.`,
    ],
    to: '/compte',
    linkLabel: 'Régler dans Mon compte',
  },
] as const satisfies readonly RulesHomeCard[];

export const RULES_HOME = {
  eyebrow: 'Le mode d’emploi · Les salles',
  title: 'Les règles des salles',
  subtitle:
    'Chaque salle du cabinet a ses propres règles. Voici l’essentiel, simplement, salle par salle.',
  cards: CIRCLES_ENABLED
    ? RULES_HOME_CARDS
    : RULES_HOME_CARDS.filter((card) => card.key !== 'cercles'),
} as const;

/** Les salles qui portent un panneau de règles « ? ». */
export type RoomRuleKey =
  | 'cercles'
  | 'patrimoine'
  | 'quetes'
  | 'souhaits'
  | 'atelier'
  | 'market'
  | 'atlas';

export interface RoomRuleContent {
  readonly points: readonly string[];
}

export const ROOM_RULES_UI = {
  summary: 'Règles de la salle',
  buttonLabel: (title: string) => `Règles : ${title}`,
  panelLabel: (title: string) => `Règles de la salle ${title}`,
  homeLink: 'Voir toutes les règles des salles',
} as const;

export const ROOM_RULES: Record<RoomRuleKey, RoomRuleContent> = {
  cercles: {
    points: [
      `Un cercle réunit jusqu’à ${CIRCLE_MAX_MEMBERS} joueurs. Chaque semaine, il cumule les cartes différentes trouvées ensemble et les cartes Épiques, Légendaires et Mythiques obtenues.`,
      ...CIRCLE_TIER_POINTS,
      `Chaque membre réclame une récompense une fois par palier atteint. Un seul cercle par joueur ; on rejoint avec un code de ${CIRCLE_CODE_LENGTH} caractères.`,
    ],
  },
  patrimoine: {
    points: [
      `Gagnez un fragment en réclamant toutes les quêtes du jour, et un autre en atteignant la 1re place du classement Thème du Palmarès (attribué à chaque ex æquo de la 1re place). Au plus un fragment par source et par règlement.`,
      `${MONUMENTS_DRAW_FRAGMENTS_DEFAULT} fragments ouvrent un carnet, qui révèle un monument que vous ne possédez pas encore.`,
      `Les monuments forment une collection personnelle : ils ne servent ni dans les tableaux, ni dans les échanges, ni à la vente, et ne rapportent aucun bonus de jeu.`,
    ],
  },
  quetes: {
    points: [
      `Chaque jour, des missions à accomplir : gratter des tickets, obtenir une légendaire et obtenir des épiques ; enregistrer un tableau s’ajoute dès que vous possédez une carte de région. Fusionner des cartes à L’Atelier n’est proposée qu’à partir de J+7 après votre inscription (7 jours calendaires écoulés, soit le 8e jour en comptant le jour d’inscription).`,
      `Chaque mission terminée rapporte des écus à réclamer. Toutes les missions disponibles réclamées donnent un bonus en écus et un fragment de patrimoine.`,
      `${STREAK_MILESTONE_DAY} jours consécutifs d’activité rapportent une charge bonus.`,
    ],
  },
  souhaits: {
    points: [
      `Ajoutez jusqu’à ${WISHLIST_DEFAULT_MAX} cartes à votre liste, depuis la recherche ou la fiche d’une carte.`,
      `Quand une carte souhaitée est mise en vente au Comptoir, vous recevez une notification et l’annonce porte la mention « Souhaitée ».`,
      `Sous chaque souhait, vous voyez les amis qui ont un double de cette carte et peuvent vous l’échanger.`,
    ],
  },
  atelier: {
    points: [
      `Fusion : ${CRAFT_THRESHOLD} exemplaires identiques (même catégorie, même référence, même rareté) donnent une carte du palier supérieur, jusqu’à Légendaire au plus ; Mythique n’est jamais produit.`,
      `La carte produite vaut le barème de son palier (${CRAFT_LADDER}) plus ${percentFormatter.format(CRAFT_BONUS_RATIO)} de la moyenne des scores détruits.`,
      `Seules les copies libres sont fusionnées : une carte en vente ou engagée dans un troc est écartée.`,
      `Fonte des doublons : ${MELT_SIZE} cartes en double d’une même rareté donnent une charge bonus, dans la limite de ${MELT_DAILY_CAP_DEFAULT} fontes par jour. Votre premier exemplaire de chaque carte est toujours gardé.`,
      `Pour la fonte, les cartes verrouillées, en vente, en troc, aux enchères, posées dans un tableau ou monuments ne sont pas utilisées ; l’opération est définitive. Pour la fusion, une copie posée dans un tableau reste libre : elle est consommée et son emplacement est élevé.`,
      `Un refus de fusion indique son motif chiffré : exemplaires libres manquants, copies en vente ou en troc, palier au plafond ou monument non fusionnable.`,
    ],
  },
  market: {
    points: [
      `Annonces : achetez une carte au prix affiché après confirmation. Vous ne pouvez pas acheter vos propres annonces.`,
      `Enchères : chaque mise est réservée sur votre solde et l’ancienne mise est rendue. Le vendeur ne peut pas miser.`,
      `Une enchère dure de ${AUCTION_DEFAULT_MIN_DURATION_HOURS} à ${AUCTION_DEFAULT_MAX_DURATION_HOURS} heures ; toute mise dans les ${ANTI_SNIPE_MINUTES} dernières minutes prolonge la fin de ${ANTI_SNIPE_MINUTES} minutes.`,
      `Le dernier exemplaire d’une carte est protégé : il faut en avoir au moins deux pour la mettre aux enchères. Le gagnant reçoit la carte et le vendeur les écus ; sans mise, l’enchère s’arrête.`,
    ],
  },
  atlas: {
    points: [
      ATLAS_ROOM.legendFill,
      ATLAS_ROOM.legendFillet,
      ATLAS_ROOM.legendOpen,
      ATLAS_ROOM.legendContour,
      ATLAS_ROOM.legendSelection,
      ATLAS_ROOM.legendGesture,
      ATLAS_ROOM.overseasLegend,
    ],
  },
};
