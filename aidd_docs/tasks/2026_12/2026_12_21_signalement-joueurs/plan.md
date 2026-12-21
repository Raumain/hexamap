---
objective: "Un joueur authentifié envoie un bug ou une suggestion depuis le haut du bandeau latéral, une issue GitHub publique est créée avec son message et le contexte technique (sans pseudo), et le lien vers l'issue arrive dans son guichet."
status: pending
---

# Plan: Signalement de bug et suggestion depuis l'app

Source: brief approuvé en conversation le 2026-12-21

## Phases

| #   | Phase        | File                         | Depends on |
| --- | ------------ | ---------------------------- | ---------- |
| 1   | API — issue GitHub, capture et notification | [`phase-1.md`](./phase-1.md) | none |
| 2   | Web — lien vers l'issue dans le guichet | [`phase-2.md`](./phase-2.md) | 1 |
| 3   | Web — formulaire et entrée du bandeau latéral | [`phase-3.md`](./phase-3.md) | 1, 2 |

## External sources

| URL   | What it settled   |
| ----- | ----------------- |
| https://docs.github.com/en/rest/issues/issues#create-an-issue | Endpoint `POST /repos/{owner}/{repo}/issues` avec `title`, `body`, `labels` ; aucun champ d'attache de fichier → la capture est stockée par l'app et référencée par URL dans le corps de l'issue. |

## Impact

| Category                                           | Verdict and evidence | Handled in         |
| -------------------------------------------------- | -------------------- | ------------------ |
| runtime | Appel sortant à l'API GitHub REST (hors dépôt) : non vérifié en réel, couvert par un `fetch` injecté en spec. | 1 |
| regression | Touche les kinds/familles de notification (la spec `notifications.spec.ts` fige 17 kinds), le rendu du guichet, la sidebar et le montage de `app.ts` ; risque moyen ; verrouillé par les specs existantes relancées et les nouvelles specs des phases 1 et 2. | 1, 2 |
| architecture | Ajoute un module de route protégé `POST /api/v1/feedback`, une route publique d'image (`buildPublicRoutes` paramétré), un kind de notification `FEEDBACK_ISSUE` de famille `SYSTEM`, et un dialogue web ; paramètre `buildSocialRoutes(feedbackFetch)` et `CreateAppOptions.feedbackFetch` ; suit les groupes Elysia et le pipeline `emitNotification` existants. | 1, 2, 3 |
| documentation | `.env.example` documente `GITHUB_TOKEN` et `GITHUB_REPO` ; aucune autre documentation n'est demandée. | 1 |

## Rules

| Rule   | Why it applies |
| ------ | ------ |
| Code, commentaires et libellés en français | Convention du dépôt (AGENTS.md §4). |
| Toute migration Kysely est enregistrée dans `packages/db/src/migrator.ts` puis `bun run db:types` | Contrainte schéma (AGENTS.md §5). |
| Ne jamais éditer à la main `routeTree.gen.ts` ni `types.generated.ts` | Fichiers générés (AGENTS.md §4, §6). |
| Aucun secret commité ; seules des variables commentées dans `.env.example` | Contrainte secrets (AGENTS.md §5). |
| Pas de commit, push ni PR automatique sans demande explicite | Stratégie VCS du dépôt (`aidd_docs/memory/vcs.md`). |
| Avant de conclure : `bun run lint`, `bun run typecheck`, `bun run gate` | Porte de sortie du dépôt (AGENTS.md §7). |

## Decisions

| Decision   | Why   |
| ---------- | ----- |
| L'issue est publiée sans pseudo ni identifiant joueur, avec le message et un contexte technique borné (page, navigateur, langue, version, date) | Dépôt public ; le joueur est prévenu que tout est public, le lien joueur↔message reste dans l'app. |
| La capture est stockée en base (`feedback_images`) et servie par `/api/v1/feedback/images/:id` (identifiant aléatoire) puis référencée en markdown dans l'issue | L'API GitHub n'attache pas de fichier à la création d'une issue. |
| Nouveau kind `FEEDBACK_ISSUE` (famille `SYSTEM`) avec payload `{ url, type }`, lien rendu uniquement si l'URL commence par `https://github.com/` | Respecte l'union fermée des kinds et la copie locale du guichet. |
| Limite de 5 signalements par joueur et par heure, en plus du limiteur global `authWrite` | Évite de noyer le dépôt public. |
| Configuration GitHub (`GITHUB_TOKEN`, `GITHUB_REPO` défaut `Raumain/hexamap`) relue à l'appel ; `fetch` injectable via `createApp({ feedbackFetch })` | Permet la réponse 503 `FEEDBACK_UNAVAILABLE` et des specs sans réseau. |
