# 03 — Tâche active

> Seul fichier de consignes. Le journal d'une session va dans `.docs/08-journal.md`.

---

# Tâche en cours — Thème de la semaine au Palmarès

Statut : **phases 0-5 livrées, gate verte (1 114 specs), navigateur vérifié**, branche
`feat/palmares-theme`. Onglet « Le Thème » (`?period=theme`), thème hebdo (`0031`) ; podium
+15 écus +1 charge/place, badge `THEME`. Vérité : `.docs/sessions/palmares-theme/plan.md`.

---

# Tâche en cours — Corps de page rendu côté serveur

Statut : **phases 0-2 livrées, gate verte (1 078 specs)** ; navigateur à vérifier. Branche
`feat/seo-corps` : l'API rend le `<body>` des pages fixes et géographiques (cache dix minutes ;
échec base ⇒ pas de corps), l'injecte dans `#root`, et l'ETag porte l'empreinte du document.
Vérité : `.docs/sessions/seo-corps/plan.md`.

---

# Tâche en cours — Dictionnaire local des cartes

Statut : **implémentée, gate verte**. Page de développement `/dictionnaire` : recherche et
liste paginées des 4 catégories, détail avec rareté de base, rénovations, fusions et liens
géographiques paginés et filtrables (`q`). Hors navigation, `notFound()` hors Vite. Vérité :
`packages/shared/src/dictionary.ts`, `apps/api/src/routes/dictionary.ts`,
`apps/web/src/routes/dictionnaire.index.tsx`, `dictionnaire_.$category.$refCode.tsx`.

---

# Tâche en cours — Accès aux règles depuis le cabinet

Statut : **implémentée, gate verte (1 043 specs), navigateur en attente**. `RULES_NAV` pose
« Les règles du jeu » → `/` comme repère (pied du rail desktop, feuille « Plus », icône 44 px de
l'en-tête mobile). La page `/` offre « Reprendre la partie » → `/releve`, sinon « Ouvrir le
cabinet » → `/register`. Vérité : `nav-items.ts`, `sidebar.tsx`, `more-sheet.tsx`,
`app-shell.tsx`, `routes/index.tsx`.

---

# Tâche en cours — Palmarès du jour : instantané de révélation

Statut : **implémentée, gate verte, navigation en attente**. Branche `feat/palmares-jour-instantane` :
le jour lit l'instantané figé de `ticket_reveals` (migration `0030_ticket_reveals_card_snapshot`),
`PalmaresCard.cardId` nullable n'ouvre `CardLink` que s'il existe. Vérité : `.docs/02-database.md`
§4.13, `apps/api/src/services/palmares.ts`, `packages/spec/src/palmares*.spec.ts`.

---

# Tâche en cours — Exemplaires : meilleur score, vente explicite, origine du score

Statut : **implémentée, gate verte, navigateur en attente**. Branche `feat/exemplaires-origine`.
Le représentant d'un groupe est le **meilleur score** (égalité → plus récent ; sans score → plus
récent) ; la vente choisit un exemplaire **explicitement**. Colonne `user_cards.kind`
(`BASE`/`RENOVATED`/`CRAFT`/`UNKNOWN`), immuable, préservée à la revente ; migration `0029`.
Vérité : `packages/shared/src/exemplaires.ts`, `.docs/02-database.md` §4.2 ; specs
`exemplaires*.spec.ts`, `card-kind*.spec.ts`.

---

# Tâche en cours — Chronique du lieu

Statut : **implémentée, PR ouverte, import régions + départements terminé, communes à relancer**.

Chaque fiche de région, de département et de commune reçoit un court récit de lieu : un résumé
d'article Wikipédia FR de 600 caractères au plus, coupé à la dernière phrase complète, et jusqu'à
trois repères chiffrés (superficie, altitude, gentilé) venus de Wikidata. Le texte est importé une
fois, stocké dans `ref_chroniques`, exposé par l'API sur la fiche de carte et rendu dans un bloc
dédié sous le Cartel. Aucun appel externe ne part du runtime.

- **Décisions** : Wikipédia FR sous **CC BY-SA 4.0**, crédit et lien obligatoires (`source_url`) ;
  repères Wikidata sous **CC0**. Périmètre **18 régions / 101 départements / 34 869 communes** ;
  les rues ne comptent pas. Le bloc est dédié, sous le Cartel, jamais mêlé à la gravure ni au
  blason.
- **Vérité** : `.docs/02-database.md` §4.16, `scripts/import/src/chroniques.ts`,
  `packages/spec/src/chroniques.spec.ts`.

---

## Points ouverts (hérités)

1. **Relire `v2`** — c'est l'état de référence, mesuré sur place.
2. **`main` n'a rien reçu** : une release fusionne `v2` dans `main` sur demande explicite.
3. **`GET /tableaux` recalcule encore le score** alors que `tableaux.score` existe depuis `0019` :
   deux surfaces, deux valeurs possibles. À trancher.
4. **La suppression de compte** reste derrière `LEGAL_PAGES_ENABLED` (PR #58).
5. **Le test de charge de l'Atlas (`p95 ≤ 200 ms`)** a expiré une fois sous contention.
6. **`market — un double-appui n'achète qu'une fois`** a été instable une fois, non expliqué.
7. **Le service `dev` monte `./node_modules`** : `bun install` installe dans l'arbre principal.
8. **L'Atelier** attend son découpage de commits et sa PR vers `main`.

Une nouvelle tâche s'écrit ici ; son journal va dans `08`. À la clôture, la carte est archivée.
