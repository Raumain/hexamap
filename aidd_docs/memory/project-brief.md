# Project Brief

Ce qu'est le projet, le problème qu'il résout et son langage de domaine. Le « pourquoi » non déductible, pas le « comment ».

## What it is

- Hexamap, un jeu de cartes à collectionner géographique français jouable au navigateur, en monorepo.
- Les joueurs grattent des tickets pour découvrir des lieux réels de France issus de l'Open Data, constituent des collections et les échangent sur un marché.

## Why it exists

- Transformer la géographie française (régions, départements, communes, rues) en collection ludique, avec une progression gratuite fondée sur des tickets à charges périodiques.
- Tout le produit est en français, sans couche i18n : les textes visibles sont écrits directement en français.

## Domain language

Les termes qu'un contributeur doit connaître pour lire le code.

| Term | Meaning |
| ---- | ------- |
| Ticket / Le Relevé Topographique | Grille de 16 cases à gratter, une seule active par joueur ; le serveur tire le contenu et garde la position de la Pépite secrète. |
| Pépite | Carte garantie Rare à Mythique cachée dans un ticket ; sa position n'est jamais envoyée au client. |
| Charge | Ressource dépensée pour générer un ticket ; le carnet se régénère jusqu'à un plafond et porte aussi des charges bonus gagnées. |
| Écu | Monnaie du jeu (colonne `currency`, grand-livre `currency_ledger`) ; toute entrée passe par une ligne de grand-livre. |
| Carte / planche | Carte de lieu possédée, de catégorie région, département, commune ou rue, avec un palier de rareté et un score. |
| Tableau / La Planche | Composition de cartes du joueur évaluée par le serveur (score, alignements, multiplicateur). |
| L'Atelier | Fonte de trois copies libres d'une carte en une carte du palier supérieur, déterministe et gratuite. |
| L'Atlas | Carte de France interactive de possession et de complétion. |
| Le Cadastre | Collection du joueur, avec recherche et tri. |
| Le Comptoir | Marché : vente à prix fixe, achat direct, liste des annonces du joueur. |
| Le Guichet | Notifications internes du joueur. |
| Le Cartel | Fiche détaillée d'une carte et partage de son image. |
| Le Palmarès | Compétitions hebdomadaire, quotidienne et thématique, avec médailles et primes. |
| Médailles / succès | Primes uniques du catalogue de succès, versées une seule fois via le grand-livre. |
| La Sonnette | Notifications poussées par le navigateur (Web Push), abonnement et préférences par joueur. |
| La Découverte | Parcours d'essai sans compte : session anonyme, deux tickets offerts, cartes récupérées à l'inscription. |
| Le Parrainage | Lien unique par joueur ; le filleul est qualifié après plusieurs tickets grattés, primes plafonnées par mois. |
| La Boutique | Achat d'écus par Stripe, désactivée par défaut et sans obligation pour progresser. |

## Key features

- Grattage de tickets avec carnet de charges, Pépite, lieux jumelés et panneaux.
- Collection géographique de cartes (régions, départements, communes, rues) avec rareté, score et titres.
- Tableaux de cartes, alignements territoriaux et multiplicateur calculés côté serveur.
- Marché à prix fixe, troc entre amis, souhaits et alertes marché.
- L'Atelier : fonte des doublons vers le palier supérieur.
- L'Atlas de possession, les chroniques de lieu et les récompenses de complétion.
- Palmarès compétitif (semaine, jour, thème), succès secrets, médailles.
- Quêtes quotidiennes, série de jours, carnet de bienvenue, parrainage progressif.
- Amis, vitrine publique de joueur, notifications internes et push navigateur.
- Découverte sans compte avec récupération des cartes à la création du compte.
- Pages géographiques SEO, PWA installable et partage d'images composées dans le navigateur.
