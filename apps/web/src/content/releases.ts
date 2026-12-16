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

export const CURRENT_RELEASE_ID = '2026-12-16-p2';

export const RELEASES: readonly ReleaseNote[] = [
  {
    id: CURRENT_RELEASE_ID,
    date: '2026-12-16',
    title: 'Le cabinet s’installe partout et se range dans vos albums',
    intro:
      'Un passeport, des albums, une vitrine à votre image et des pages dédiées aux communes : votre collection prend de l’ampleur.',
    items: [
      {
        title: 'Installez Hexamap depuis votre navigateur',
        body: 'Sur mobile comme sur ordinateur, une bannière discrète propose d’ajouter Hexamap à votre écran d’accueil. Sur iPhone, une courte feuille explique les gestes de Safari ; « Plus tard » laisse le cabinet tranquille pendant quatorze jours.',
      },
      {
        title: 'Le Passeport du cartographe et votre commune de cœur',
        body: 'Enregistrez les communes visitées avec leur date et une note, suivez vos compteurs de communes, départements et régions, puis choisissez votre commune de cœur. Elle apparaît sur votre vitrine lorsque celle-ci est publique.',
      },
      {
        title: 'Des albums privés pour ranger votre collection',
        body: 'Créez jusqu’à cinq albums de cinquante cartes au plus, garnis par régions, départements, communes, rues ou monuments. Renommez-les, complétez-les et repérez d’un coup d’œil les cartes que vous possédez déjà.',
      },
      {
        title: 'Une vitrine épinglée et des cadres gagnables',
        body: 'Épinglez jusqu’à cinq cartes en tête de votre vitrine et choisissez votre cadre : Cuivre, Argent ou Or se débloquent par le nombre de cartes différentes possédées, sans jamais s’acheter.',
      },
      {
        title: 'Les pages communes et des métadonnées enrichies',
        body: 'Les cinq cents communes les plus peuplées ont désormais leur page publique : chiffres clés, chronique du lieu et liens vers leur département et leur région. Chaque page porte son propre titre, sa description et ses métadonnées enrichies.',
      },
    ],
    cta: {
      label: 'Ouvrir mon Passeport',
      href: '/passeport',
    },
  },
  {
    id: '2026-12-15-p1',
    date: '2026-12-15',
    title: 'Le cabinet s’agrandit et se raconte',
    intro:
      'Défis, cercles, enchères, patrimoine et une révélation plus vivante : de nouvelles façons de collectionner et de partager.',
    items: [
      {
        title: 'Les Défis du Cadastre et les duels entre amis',
        body: 'Chaque jour, trois questions sur les communes de France rapportent des écus. Défiez un ami en duel asynchrone : vous répondez d’abord, il joue les mêmes questions à son rythme.',
      },
      {
        title: 'Les Cercles de cartographes',
        body: 'Créez un cercle ou rejoignez jusqu’à dix cartographes avec un code. Les cartes distinctes trouvées ensemble font avancer un objectif hebdomadaire et une récompense à réclamer.',
      },
      {
        title: 'Enchères et fonte des doublons',
        body: 'Mettez une carte aux enchères : votre dernier exemplaire reste protégé et une mise de dernière minute prolonge la fin de l’enchère. À L’Atelier, dix doubles d’une même rareté se fondent en une charge bonus.',
      },
      {
        title: 'Le Patrimoine',
        body: 'Les quêtes du jour et le défi réussi 3/3 offrent des fragments : ouvrez un carnet pour découvrir 24 monuments et complétez votre collection personnelle du Patrimoine.',
      },
      {
        title: 'Des révélations animées et un retour sonore optionnel',
        body: 'Chaque carte révélée entre en scène selon sa rareté. Un son discret, éteint par défaut, peut accompagner les révélations : activez-le depuis Mon compte.',
      },
    ],
    cta: {
      label: 'Relever le défi du jour',
      href: '/defis',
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
