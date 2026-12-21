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
    title: 'Le cabinet ajuste ses salles et corrige le quotidien',
    intro:
      'Un tour de rangement : L’Atlas s’allège, votre collection n’a plus de plafond et plusieurs gestes du quotidien répondent mieux.',
    items: [
      {
        title: 'L’Atlas regroupe l’essentiel au-dessus de la carte',
        body: 'Les règles de la carte se déplient désormais d’un simple bouton « ? » dans l’en-tête, à côté du partage. Votre objectif, le prochain palier et les récompenses de complétion tiennent dans une seule carte compacte au-dessus de la carte, et le défilement reste en place quand vous changez de niveau.',
      },
      {
        title: 'Votre collection dépasse les 5 000 cartes',
        body: 'Le plafond de 5 000 cartes est levé : toutes vos trouvailles sont chargées par pages successives, dans un ordre stable. La recherche, les filtres et le tri restent inchangés, et le bouton Filtres est plus facile à viser.',
      },
      {
        title: 'L’Atelier et le Comptoir gagnent en clarté',
        body: 'L’encadré de règles par défaut disparaît de L’Atelier pour laisser la place à l’essentiel. Au Comptoir, les ventes et les enchères partagent désormais une même barre d’onglets et de filtres, aux textes allégés : vous pouvez aussi mettre une carte aux enchères directement depuis sa fiche.',
      },
      {
        title: 'Tickets et enchères plus justes',
        body: 'Les enchères ouvertes depuis la fiche d’une carte suivent les mêmes règles que celles du Comptoir, avec un motif clair lorsqu’une carte ne peut pas être proposée. Un ticket terminé n’affiche plus de liens en double, l’aide de la Pépite se replie sur le ticket, et le premier ticket d’un invité offre un kit complet sans dévoiler les cartes à l’avance. À l’inscription, un pseudo refusé explique enfin pourquoi.',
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
