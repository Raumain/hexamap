---
objective: "P2 rend Hexamap installable et confortable sur mobile, ajoute le passeport du cartographe et la commune de cœur, les albums personnalisés avec vitrine épinglée et cadres gagnables, et étend le SEO aux pages de communes avec Open Graph enrichi, sans monétisation, B2B ni i18n."
status: pending
---

# Plan: P2 — Mobile, collection vivante et SEO longue traîne

Source: `.docs/sessions/etude-concurrence/rapport.md` §6 (P2) et arbitrages utilisateur du 14 décembre 2026 : périmètre P2 produit + technique, sans monétisation, B2B ni i18n ; P1 livré au préalable.

## Phases

| #   | Phase                                                              | File                         | Depends on |
| --- | ------------------------------------------------------------------ | ---------------------------- | ---------- |
| 1   | PWA mobile-first et prompt d'installation                          | [`phase-1.md`](./phase-1.md) | none       |
| 2   | Passeport du cartographe et commune de cœur                        | [`phase-2.md`](./phase-2.md) | 1          |
| 3   | Albums personnalisés, vitrine épinglée et cadres gagnables         | [`phase-3.md`](./phase-3.md) | 2          |
| 4   | SEO longue traîne : pages communes et Open Graph enrichi          | [`phase-4.md`](./phase-4.md) | 1, 2, 3    |
| 5   | Clôture P2 : banc E2E, documentation, gate et vérification navigateur | [`phase-5.md`](./phase-5.md) | 1, 2, 3, 4 |

## External sources

| URL   | What it settled   |
| ----- | ----------------- |
| none  | Le dépôt fournit déjà le manifeste PWA (`apps/web/public/manifest.webmanifest`), le service worker (`apps/web/src/sw.ts`), les pages SSR/SEO (`packages/shared/src/seo-meta.ts`, `packages/shared/src/seo-body.ts`, `apps/api/src/services/geo-seo.ts`, `lib/seo-html.ts`), le profil/vitrine (`routes/profile.ts`, `services/profile.ts`, `routes/players.ts`), les référentiels géographiques et les chroniques. Aucune documentation externe nécessaire. |

## Impact

| Category                                           | Verdict and evidence | Handled in         |
| -------------------------------------------------- | -------------------- | ------------------ |
| runtime | Aucun appel externe nouveau : le prompt d'installation utilise l'événement natif `beforeinstallprompt`, le passeport et les albums restent en base, le SEO lit `ref_communes`/`ref_chroniques` au moment du rendu SSR. Aucune géolocalisation, aucun QR, aucun partenaire B2B, aucun i18n. | 1, 2, 3, 4 |
| regression | Moyen. Le prompt d'installation modifie la coquille et le manifeste existant ; le passeport touche `user_profiles`, `routes/profile.ts`, `routes/players.ts` et les pages SEO ; les albums/vitrine touchent la vitrine existante (`services/profile.ts`, `routes/players.ts`) ; le SEO étend `seo-meta.ts`, `geo-seo.ts`, `seo-body.ts`, `seo.ts` et `static.ts`. Filet : specs existantes `pwa.spec.ts`, `profile.spec.ts`, `vitrine.spec.ts`, `seo.spec.ts`, `seo-body.spec.ts` rejouées à chaque phase et jamais affaiblies. | 1, 2, 3, 4, 5 |
| architecture | Deux migrations (0043 passeport, 0044 albums/vitrine) ; aucune nouvelle dépendance ; le SEO ajoute un modèle de corps `communeSeoBody` et un échantillon borné de pages (top 500 communes) pour rester sous la limite de sitemap et de budget SSR. La vitrine existante reste en place ; l'épinglage est une section additive. | 1, 2, 3, 4 |
| documentation | `.docs/01-architecture.md` §4.2, §4.5, §4.9, §4.12 ; `.docs/02-database.md` §4.27 et §4.28 ; `DESIGN_SYSTEM.md` §8, §9, §12 ; `.docs/03-active-task.md`, `.docs/08-journal.md`, `.docs/INDEX.md` régénéré. | 1, 2, 3, 4, 5 |

## Rules

| Rule   | Why it applies |
| ------ | -------------- |
| Ce plan suppose P0, P0.5 et P1 livrés (migrations jusqu'à 0042, Monuments/Patrimoine et récompenses de complétion inclus) | Les cadres et les albums peuvent s'appuyer sur la collection, les monuments et les profils existants ; les pages SEO peuvent référencer les monuments si P1 est présent. |
| Numérotation des migrations : 0043 et 0044 ; prendre le prochain numéro libre si une migration a été ajoutée entre-temps | Dernière migration de référence après P1 : `0042_monuments.ts`. |
| Tout passe par Docker et par `bun run gate` / `ci:check` | `AGENTS.md` règle 1 et 8 ; aucune commande Bun sur l'hôte. |
| Spec-first : les specs de domaine, d'API et SEO précèdent le code ; aucune spec existante n'est relâchée | `AGENTS.md` règle 2 et `.docs/01-architecture.md` §4.8. |
| Serveur autoritaire pour les entrées de passeport, les albums, les épinglages, les cadres et les pages SEO | `AGENTS.md` règle 5 ; les déblocages de cadres sont calculés depuis les cartes possédées côté serveur. |
| Français uniquement, libellés dans `apps/web/src/content/`, aucun i18n | `AGENTS.md` règle 3 et décision utilisateur P2. |
| Toute table ou colonne commence par `.docs/02-database.md` §4, puis migration `NNNN_snake_case.ts`, `migrator.ts`, `schema.ts` | `AGENTS.md` règle 4 et `.docs/02-database.md` §8. |
| Aucun état React pour le Canvas de grattage ; aucune géolocalisation, aucun QR, aucun partenaire commercial, aucune donnée de localisation personnelle | Décision utilisateur P2 « produit + technique, sans monétisation/B2B/i18n » ; le passeport est manuel et privé. |
| Aucun appel externe au runtime ; les pages SEO n'ajoutent aucun fetch tiers et gardent le cache et les bornes existants | `AGENTS.md` règle 7 et `.docs/01-architecture.md` §4.12. |
| Aucun i18n, aucun paiement, aucune boutique, aucun partenariat B2B en P2 | Arbitrage utilisateur du 14/12/2026. |
| Une phase se livre sur la branche `feat/p2-mobile-collection-seo` (ou branches empilées), créée depuis la branche de base `docs/plans-concurrence` une fois P1 livré, sans commit ni fusion sans demande | `AGENTS.md` règle 8 et section Git. |
| La branche de base des trois phases est `docs/plans-concurrence`, créée depuis `main` ; elle porte l'étude concurrentielle et les plans P0, P1 et P2 | Demande explicite du 14 décembre 2026 : cette branche sert de point de départ aux trois phases d'implémentation, sans PR ouverte à ce stade. |

## Decisions

| Decision   | Why   |
| ---------- | ----- |
| Le prompt d'installation PWA est une bannière discrète affichée après `beforeinstallprompt`, avec report de 14 jours mémorisé localement, et une feuille d'instructions iOS quand l'événement natif n'existe pas ; aucun changement du service worker ni du précache | Le manifeste est déjà conforme et `pwa.spec.ts` verrouille le worker ; on ajoute uniquement l'action d'installation manquante, sans risque de cache API. |
| Le passeport du cartographe est un carnet **manuel et privé** de communes visitées : `travel_entries(user_id, code_insee, visited_on, note)` avec maximum 200 entrées, notes de 280 caractères maximum, aucune géolocalisation ; la commune de cœur est une colonne nullable de `user_profiles`, visible publiquement seulement si la vitrine est publique | Couche terrain légère et respectueuse de la vie privée (CNIL) ; aucune permission navigateur, aucune dépendance mobile native. |
| Les albums personnalisés sont privés par défaut : 5 albums maximum par joueur, 50 références maximum par album, entrées par `(category, ref_code)` même si la carte n'est pas possédée ; le détail indique si la carte est possédée | Reprend l'idée d'albums personnalisés d'Hexapioche sans exposer des données de voyage ; limite la taille et évite une table de possession dénormalisée. |
| La vitrine épinglée est additive à la vitrine existante : jusqu'à 5 cartes possédées épinglées sur le profil public, dans l'ordre choisi ; les emplacements par catégorie existants restent inchangés | Ne casse pas `profile.spec.ts` ni la vitrine actuelle ; répond au besoin « collection vivante » sans refonte du modèle existant. |
| Trois cadres de profil gagnables sont débloqués par le nombre de cartes distinctes possédées (100, 1 000 et 5 000) et choisis côté serveur ; aucun cadre achetable, aucun autre cosmétique | Ajoute une récompense de collection visible sans monnaie premium ni hasard ; les seuils sont lus dans `packages/shared/src/cosmetics.ts`. |
| Le SEO longue traîne publie les **500 communes les plus peuplées** sur `/communes/:codeInsee`, avec titre, description, canonique, Open Graph, corps SSR (population, département, région, chronique si disponible, liens internes) et ajout au sitemap existant ; pas de génération des 34 900 pages, pas d'image OG dynamique, pas de sitemap index | Respecte la limite de sitemap de 50 000 URL et le budget SSR/cache ; cible les requêtes utiles ; l'image OG statique existante reste utilisée, les balises `og:title`/`og:description`/`og:url` deviennent propres à chaque page. |
| La cadence live-ops de P2 se limite à un rituel de release documenté (checklist dans `.docs/08-journal.md` et note de version dans `.docs/03-active-task.md`) ; pas de nouveau back-office, pas de réseau social intégré, pas de sondage | L'implémentation d'une communauté ou d'une page de changement n'est pas un prérequis produit ; la cadence est une pratique d'exploitation, pas une fonctionnalité lourde. |
| Aucune monétisation, aucun B2B, aucun i18n en P2 | Arbitrage explicite de l'utilisateur : on garde la règle français uniquement et le modèle gratuit existant. |
| Écarts assumés avec les lots P2.R et P2.S du rapport : le SEO longue traîne se concentre sur les 500 communes les plus peuplées avec Open Graph enrichi, titre/description/canonique, corps SSR, chronique et liens internes vers département/région/dictionnaire/Atlas ; les pages thèmes, les rues emblématiques, les données structurées `Place`/`Article` distinctes et la génération d'images OG dynamiques ne sont pas planifiées en P2 ; la cadence live-ops est un rituel de release documenté (checklist, note de version dans le statut et le journal) sans back-office, sans page in-app de nouveautés et sans animation communautaire intégrée | Le périmètre P2 est volontairement produit + technique, borné pour rester autonome et sous la limite de sitemap ; les liens internes vers le dictionnaire et l'Atlas sont inclus dans le corps de page commune, et les thèmes pourront être ajoutés quand des données thématiques stables existeront. |
| `packages/shared/src/cosmetics.ts` est un fichier nouveau créé en phase 3 ; `apps/api/src/lib/seo-body.ts` et `packages/shared/src/seo-body.ts` existent séparément | Lève l'ambiguïté de lecture entre le modèle partagé et le résolveur API. |
| Les schémas de profil et de vitrine sont fermés (`additionalProperties: false`) : toute extension (`communeCoeur`, `pins`, `frame`) est ajoutée explicitement à `profileSchema`/`playerSchema`, aux types `PlayerProfile`/`AccountProfileSettings` et aux tests `profile.spec.ts`/vitrine, sans supprimer ni relâcher les champs existants | Constat vérifié dans `routes/profile.ts:7-16`, `routes/players.ts:89-108` et leurs corps `additionalProperties: false` ; un champ non déclaré serait rejeté en 422. |
| `GET /ref/communes` possède déjà `q`, `departement` et `limit` (max 50) : la recherche de commune du passeport et de la commune de cœur réutilise cette route sans modifier `routes/ref.ts` | Constat vérifié dans `routes/ref.ts:69-102` (filtre `ilike` l. 76-78, query TypeBox l. 95-99) ; supprime une modification inutile. |
| Les pages SEO `/communes/:code` s'ajoutent aux côtés des pages régions/départements existantes : `geo-seo.ts` (regex et cache 10 min), `services/geo.ts` (`listCommuneSeo`, `loadCommuneSeo`), `apps/api/src/lib/seo-body.ts` (`COMMUNE_PATH`, `GeoSeoSource` étendu) et `routes/seo.ts` (sitemap) ; l'image OG reste statique et les balises `og:title`/`og:description`/`og:url` suivent `SeoPageMeta` existant | Reprend le câblage déjà lu de `geo-seo.ts`/`seo-body.ts`/`seo-html.ts` sans nouvelle dépendance ni génération d'image. |
| La table `Depends on` d'un plan ne peut référencer que des sous-phases du même plan ; les dépendances inter-plans sont explicites dans les Rules : P2 exige P0 et P1 livrés | Le validateur du skill n'accepte pas les références externes ; le prérequis de lancement est écrit dans les Rules. |
