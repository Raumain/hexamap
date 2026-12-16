/**
 * Libellés français du prompt d'installation PWA (`DESIGN_SYSTEM.md` §9).
 * Aucune phrase visible n'est écrite dans le composant.
 */
export const INSTALL_UI = {
  bannerLabel: 'Installer Hexamap',
  title: 'Installer Hexamap',
  description: 'Le cabinet reste à portée de main, même sans réseau.',
  install: 'Installer',
  later: 'Plus tard',
  close: 'Fermer',

  iosAction: 'Installer sur iPhone',
  iosTitle: 'Installer sur iPhone',
  iosIntro: 'Ajoutez Hexamap à votre écran d’accueil depuis Safari.',
  iosSteps: [
    'Touchez « Partager » dans la barre de Safari.',
    'Choisissez « Sur l’écran d’accueil », puis « Ajouter ».',
  ],
  iosConfirm: 'J’ai compris',
} as const;
