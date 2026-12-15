/**
 * Les notes de version du cabinet, versionnées par identifiant stable.
 *
 * Le contenu est tourné vers le bénéfice joueur, sans jargon technique ni
 * promesse de phases futures. La version courante porte l’identifiant
 * `CURRENT_RELEASE_ID` : c’est lui qui pilote la clé de lecture et
 * l’ouverture automatique de la modale.
 */

export interface ReleaseNoteItem {
  title: string;
  body: string;
}

export interface ReleaseNoteCta {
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

export const CURRENT_RELEASE_ID = '2026-12-15-p0';

export const RELEASES: readonly ReleaseNote[] = [
  {
    id: CURRENT_RELEASE_ID,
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
        title: 'Cinq quêtes quotidiennes et une série récompensée',
        body: 'Chaque jour vous propose cinq missions à mener. Les réunir toutes débloque un bonus, et la régularité sur plusieurs jours fait monter un palier de série.',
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
