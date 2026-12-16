---
objective: "Les cartes épinglées sont affichées en cartes visuelles et filtrables sur /compte comme sur la vitrine publique, le réglage sonore est renommé et vulgarisé, et la section Médailles brutes disparaît de la vitrine ; le Passeport et l'en-tête de profil en carte sont différés."
status: implemented
---

# Plan: Retours P2 — cartes épinglées, réglage sonore et vitrine

Source: retours utilisateur du 16 décembre 2026 (session locale), points 1, 2.A, 2.B, 3.A, 3.B et 3.C ; priorités 2.A, 2.B, 3.A et 3.C.

## Phases

| #   | Phase        | File                         | Depends on |
| --- | ------------ | ---------------------------- | ---------- |
| 1   | Cartes épinglées visuelles et filtres sur /compte | [`phase-1.md`](./phase-1.md) | none |
| 2   | Réglage sonore : intitulé et textes simples | [`phase-2.md`](./phase-2.md) | none |
| 3   | Vitrine : cartes épinglées visuelles sous l'en-tête | [`phase-3.md`](./phase-3.md) | 1 |
| 4   | Vitrine : retrait de la section Médailles | [`phase-4.md`](./phase-4.md) | 3 |

## External sources

| URL   | What it settled   |
| ----- | ----------------- |
| none  | Aucune documentation externe : les retours portent sur du code et des libellés déjà présents dans le dépôt. |

## Impact

| Category                                           | Verdict and evidence | Handled in         |
| -------------------------------------------------- | -------------------- | ------------------ |
| runtime | Aucun appel externe nouveau : les filtres sont côté client sur la collection déjà chargée (`collectionQueryOptions`, limite 5000) et les cartes épinglées enrichies sont résolues en base via les helpers existants (`resolveCardNoms`/`blasonOf`). | 1 |
| regression | Moyen. Les suites existantes verrouillent le comptage `ol > li` = 4 du meilleur tableau (`packages/e2e/tests/vitrine.spec.ts:56`), le budget DOM des planches (`article.exhibit` ≤ 18 nœuds), la structure des épingles sur `/compte` et la vitrine (`packages/e2e/tests/albums.spec.ts:202-254`), et les parcours `/compte`/mobile (`account.spec.ts`, `mobile.spec.ts`, `design-system.spec.ts`). Filet : ces suites sont rejouées à chaque phase et les assertions nouvelles vérifient le rendu en cartes sans affaiblir les existantes. | 1, 2, 3, 4 |
| architecture | Le contrat partagé `PinnedCard` est enrichi (`score`, `blasonUrl`, `blasonCredit`) pour que la vitrine du visiteur n'ait pas à charger la collection du propriétaire ; le panneau de filtres de `/collection` est extrait en composant partagé réutilisé par `/compte` ; aucune table, colonne, migration ou route API nouvelle. | 1, 3 |
| documentation | `.docs/01-architecture.md` (§4.5, contrat des épingles et écrans), `DESIGN_SYSTEM.md` (§8, comptes et vitrine), `.docs/03-active-task.md`, `.docs/08-journal.md` et `.docs/INDEX.md` régénéré ; `.docs/02-database.md` inchangé. | 1, 2, 3, 4 |

## Rules

| Rule   | Why it applies |
| ------ | -------------- |
| Tout via Docker et gate/ci:check avant livraison | `AGENTS.md` règle 1 et règle 8 ; jamais bun, npm, tsc ni vite sur l'hôte. |
| Français uniquement, libellés dans `apps/web/src/content/` | `AGENTS.md` règle 3 ; les nouveaux libellés de filtres, de son et de vitrine y vivent. |
| Serveur autoritaire | Les cartes épinglées et leurs attributs visuels (`score`, `blasonUrl`) sont résolus côté API ; le client ne calcule ni possession ni déblocage. |
| Ne pas casser le comptage `ol > li` = 4 du meilleur tableau ni le budget DOM des planches | `packages/e2e/tests/vitrine.spec.ts` verrouille la liste du meilleur tableau et `article.exhibit` ; les épingles restent dans une section/liste distincte. |
| Spec-first et aucune assertion existante relâchée | Les specs/E2E sont étendues ou ajustées sans supprimer de contrôle ; chaque phase est validée par les specs ciblées, lint, typecheck et docs:check. |
| Aucun état React pour le Canvas de grattage | Les modifications ne touchent ni le canvas de grattage, ni le prompt d'installation, ni le passage P1/P2 existant. |

## Decisions

| Decision   | Why   |
| ---------- | ----- |
| Enrichir `PinnedCard` avec `score`, `blasonUrl` et `blasonCredit` côté API plutôt que de rendre les épingles à partir de la collection du visiteur | La vitrine publique est consultée par un autre joueur qui n'a pas la collection du propriétaire ; le serveur doit fournir de quoi rendre une `Card` complète. |
| Extraire le panneau de filtres de `/collection` en composant partagé (`components/collection/collection-filters.tsx`) au lieu de dupliquer la recherche, les catégories et les raretés dans `/compte` | Garantit le même comportement et les mêmes libellés que les autres filtres de l'application, sans divergence. |
| Retirer uniquement la section UI des Médailles (`achievements` techniques) et conserver les champs API `achievements`/`badges` ainsi que l'export de compte et `Badges de concours` | La demande porte sur l'affichage de la liste des médailles sur la vitrine ; toucher au contrat API casserait l'export de compte et les specs `achievements` sans bénéfice produit. |
| Renommer la section sonore en « Son des révélations » et simplifier ses textes sans changer le stockage local | La section ne règle qu'un paramètre sonore ; le comportement (localStorage, désactivé par défaut) reste identique. |
| Points 1 (Passeport) et 3.B (en-tête de profil en carte soignée) différés | Explicitement reportés par l'utilisateur : aucune modification dans ce lot ; le Passeport sera soit retiré, soit doté d'une évolution métier, à arbitrer plus tard ; l'en-tête en carte fera l'objet d'une phase de design dédiée. |
