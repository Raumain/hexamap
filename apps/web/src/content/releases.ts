import { CIRCLES_ENABLED, MELT_DAILY_CAP_DEFAULT, MELT_SIZE } from '@hexamap/shared';

/**
 * Les notes de version du cabinet, versionnées par identifiant stable.
 *
 * Le contenu est tourné vers le bénéfice joueur, sans jargon technique ni
 * promesse de phases futures. La version courante porte l’identifiant
 * `CURRENT_RELEASE_ID` : c’est lui qui pilote la clé de lecture et
 * l’ouverture automatique de la modale.
 */

interface ReleaseNoteItem {
  title: string;
  body: string;
}

interface ReleaseNoteCta {
  label: string;
  href: string;
}

export interface ReleaseNote {
  id: string;
  date: string;
  title: string;
  intro?: string;
  items: readonly ReleaseNoteItem[];
  cta?: ReleaseNoteCta;
}

export const CURRENT_RELEASE_ID = '2026-12-21-p0';

const CIRCLE_RELEASE_ITEM: ReleaseNoteItem = {
  title: 'Les Cercles de cartographes',
  body: 'Créez un cercle ou rejoignez jusqu’à dix cartographes avec un code. Les cartes distinctes trouvées ensemble font avancer un objectif hebdomadaire et une récompense à réclamer.',
};

export const RELEASES: readonly ReleaseNote[] = [
  {
    id: CURRENT_RELEASE_ID,
    date: '2026-12-21',
    title: 'Le cabinet se range et s’ajuste à votre quotidien',
    intro:
      'Un tour de rangement pour rendre chaque visite plus fluide : L’Atlas s’allège, votre collection s’affiche en entier et plusieurs gestes du quotidien deviennent plus simples.',
    items: [
      {
        title: 'L’Atlas a tout sous la main',
        body: 'Les règles pour lire la carte se nichent maintenant derrière le bouton « ? », juste à côté de Partager. Votre objectif et vos récompenses sont réunis dans un seul encadré au-dessus de la carte : vous gardez le cap sans avoir à descendre en bas de la page.',
      },
      {
        title: 'Votre collection s’affiche en entier',
        body: 'Fini la limite de 5 000 cartes : toutes vos trouvailles sont visibles, même si vous en avez davantage. La recherche, les filtres et le tri restent exactement là où vous les connaissez.',
      },
      {
        title: 'L’Atelier et le Comptoir respirent',
        body: 'À L’Atelier, le rappel des règles s’efface pour laisser vos cartes au premier plan. Au Comptoir, ventes et enchères partagent désormais les mêmes filtres, plus simples à parcourir, et vous pouvez proposer une carte aux enchères directement depuis sa fiche.',
      },
      {
        title: 'Moins de contrariétés au quotidien',
        body: 'Un ticket terminé n’affiche plus de liens en double, l’aide de la Pépite se replie d’un clic et le premier ticket d’un invité offre un kit complet. Si une carte ne peut pas être mise aux enchères ou si un pseudo est refusé à l’inscription, vous savez enfin pourquoi.',
      },
    ],
    cta: {
      label: 'Ouvrir l’Atlas',
      href: '/atlas',
    },
  },
  {
    id: '2026-12-15-p1',
    date: '2026-12-15',
    title: 'Le cabinet s’agrandit et se raconte',
    intro: CIRCLES_ENABLED
      ? 'Cercles, enchères, patrimoine et une révélation plus vivante : de nouvelles façons de collectionner et de partager.'
      : 'Enchères, patrimoine et une révélation plus vivante : de nouvelles façons de collectionner et de partager.',
    items: [
      ...(CIRCLES_ENABLED ? [CIRCLE_RELEASE_ITEM] : []),
      {
        title: 'Enchères et fonte des doublons',
        body: `Mettez une carte aux enchères : votre dernier exemplaire reste protégé et une mise de dernière minute prolonge la fin de l’enchère. À L’Atelier, ${MELT_SIZE} doubles d’une même rareté se fondent en une charge bonus, au plus ${MELT_DAILY_CAP_DEFAULT} fontes par jour.`,
      },
      {
        title: 'Le Patrimoine',
        body: 'Les quêtes du jour et la 1re place du Palmarès Thème offrent des fragments : ouvrez un carnet pour découvrir 24 monuments et complétez votre collection personnelle du Patrimoine.',
      },
      {
        title: 'Des révélations animées et un retour sonore optionnel',
        body: 'Chaque carte révélée entre en scène selon sa rareté. Un son discret, éteint par défaut, peut accompagner les révélations : activez-le depuis Mon compte.',
      },
    ],
    cta: {
      label: 'Découvrir le Patrimoine',
      href: '/patrimoine',
    },
  },
  {
    id: '2026-12-15-p0',
    date: '2026-12-15',
    title: 'Le cabinet récompense vos gestes',
    intro:
      'Une mise à jour tournée vers ce qui reste : vos tableaux, vos quêtes du jour, vos amis et votre arrivée au cabinet.',
    items: [
      {
        title: 'Le score de vos tableaux ne bouge plus',
        body: 'Un tableau enregistré garde le score obtenu au moment où il est posé. Plus de variation après coup : votre travail reste celui que vous avez réellement accompli.',
      },
      {
        title: 'Des quêtes quotidiennes et une série récompensée',
        body: 'Chaque jour, des missions à mener. Les réunir toutes débloque un bonus, et la régularité sur plusieurs jours fait monter un palier de série.',
      },
      {
        title: 'Un carnet de bienvenue et un ticket d’essai',
        body: 'Chaque nouveau titulaire reçoit 100 écus et 2 charges bonus. Sans compte, le ticket d’essai permet de découvrir le grattage librement.',
      },
      {
        title: 'Des souhaits pour guider vos trouvailles',
        body: 'Publiez jusqu’à 20 cartes souhaitées : le cabinet vous alerte quand une annonce correspond et repère les doubles de vos amis pour un troc équitable.',
      },
      {
        title: 'Complétion et parrainage progressif',
        body: 'Compléter un département ou une région récompense votre collection. Le parrainage a deux paliers : le premier tableau posé par un filleul, puis une série de 7 jours.',
      },
    ],
    cta: {
      label: 'Voir mes quêtes du jour',
      href: '/quetes',
    },
  },
];

export function releaseById(id: string): ReleaseNote | undefined {
  return RELEASES.find((release) => release.id === id);
}

export function currentRelease(): ReleaseNote {
  const found = releaseById(CURRENT_RELEASE_ID) ?? RELEASES[0];
  if (!found) {
    throw new Error('Aucune note de version publiée.');
  }
  return found;
}
