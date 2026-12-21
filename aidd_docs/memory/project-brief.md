# Présentation du projet

## Ce que c'est

- Hexamap, jeu web français de collection géographique : les joueurs collectionnent des cartes (communes, départements, régions, rues, monuments) et des blasons via tickets à gratter, échanges, marché, quêtes.
- Interface et domaine en français ; application web installable (PWA).

## Pourquoi ça existe

- Faire découvrir la géographie et le patrimoine français par la collection ; jeu grand public francophone.

## Langage du domaine

| Terme | Sens |
| --- | --- |
| `écus` | Monnaie du jeu (`user.currency`, packs Stripe). |
| `packs` | Catalogue fermé d'écus achetables (`PACK_500` … `PACK_6000`), ratio croissant par pack (`packages/shared/src/packs.ts`). |
| `rareté` | Six paliers `COMMUNE`, `INHABITUELLE`, `RARE`, `EPIQUE`, `LEGENDAIRE`, `MYTHIQUE` (`packages/shared/src/rarity.ts`). |
| `charges` | Jauge de grattages qui se régénère (ledger `charges` + `lastRegenAt`, `packages/shared/src/charges.ts`). |
| `tableau` / « La Planche » | Grille de collection alignant REGION, DEPARTEMENT, COMMUNE, RUE, score et multiplicateur (`packages/shared/src/tableau.ts`, `scoring.ts`). |
| `exemplaires` | Copies et doublons d'une carte regroupés pour l'Atelier et la fonte (`packages/shared/src/exemplaires.ts`). |
| `atelier` | Fusion déterministe de doublons produisant le palier de rareté suivant (`packages/shared/src/atelier.ts`). |
| `fonte` (melt) | Consommation de doublons avec plafond journalier, règles pures (`packages/shared/src/melt.ts`). |
| `palmarès` | Compétition par périodes clôturées, archives figées (`palmares_settlements`), semaine ISO UTC sans dépendance locale (`packages/shared/src/palmares.ts`, `palmares-archive.ts`). |
| `blasons` | SVG de blasons importés de Wikidata/Commons, nettoyés puis servis sous `/blasons`. |
| `chroniques` | Contenus de référence (`ref_chroniques`) importés de Wikipédia/Wikidata. |
| `patrimoine` | Collection de fragments obtenus par quêtes complètes (`QUESTS`) et 1re place du Palmarès Thème (`THEME`) (`UserPatrimoine*`, `PatrimoineFragmentSource`). |
| `défis` | Duels géographiques (`GeoDuel`, `GeoChallengeAttempt`) ; route web `/defis` retirée, API conservée. |
| `cercles` | Groupes de joueurs avec rôles OWNER/MEMBER et récompense hebdomadaire (`packages/shared/src/circles.ts`) ; masqués de la navigation par défaut (`CIRCLES_ENABLED=false`), API et écran conservés. |
| `souhaits` | Cartes recherchées, plafond `WISHLIST_MAX` en `game_config` (`packages/shared/src/wishlist.ts`). |
| `marché` / « Le Comptoir » | Annonces et enchères encadrées (`MarketListing`, `MarketAuction`, `MarketBid`). |
| `parrainage` | Code unique sans caractères ambigus, mois UTC et borne mensuelle (`packages/shared/src/referral.ts`). |
| `secrets` | Succès secrets dont le catalogue n'est pas exporté au navigateur (`packages/shared/src/secrets.ts`). |
| `commune_code` | Résolution du code INSEE, arrondissements PLM (Paris/Lyon/Marseille) ramenés à la commune racine (`packages/shared/src/commune-code.ts`). |
| `code postal` | Règle du « principal » : premier code à 5 chiffres non vide de `codesPostaux`, ordre source conservé (`packages/shared/src/postal.ts`). |
| `La Sonnette` | Notifications push navigateur (`web-push`, VAPID). |

## Fonctionnalités clés

- Collection et tickets à gratter.
- La Planche (tableau) et L'Atlas.
- Marché et enchères.
- Troc et amis.
- Quêtes et patrimoine ; défis (API conservée) et cercles (masqués par défaut, `CIRCLES_ENABLED=false`).
- Palmarès.
- Boutique d'écus via Stripe.
- Parrainage.
- PWA et notifications push.
