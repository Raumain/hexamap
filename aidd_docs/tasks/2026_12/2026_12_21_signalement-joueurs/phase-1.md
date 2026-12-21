---
status: pending
---

# Instruction: API — issue GitHub, capture et notification

## Architecture projection

```txt
.
├── ✅ packages/shared/src/feedback.ts
├── ✏ packages/shared/src/index.ts
├── ✏ packages/shared/src/notifications.ts
├── ✅ packages/db/migrations/0050_feedback_images.ts
├── ✏ packages/db/src/migrator.ts
├── ✏ packages/db/src/schema.ts
├── ✏ apps/api/src/env.ts
├── ✏ .env.example
├── ✅ apps/api/src/services/github-feedback.ts
├── ✅ apps/api/src/services/feedback.ts
├── ✅ apps/api/src/routes/feedback.ts
├── ✏ apps/api/src/app.ts
├── ✅ packages/spec/src/feedback-api.spec.ts
└── ✏ packages/spec/src/notifications.spec.ts
```

## Test Scope

| Scenario     | Action                  | Observable outcome   | Actor                           |
| ------------ | ----------------------- | -------------------- | ------------------------------- |
| Setup | Préparer la base de test, créer un joueur et sa session, poser `GITHUB_TOKEN`, injecter un `feedbackFetch` bouchon qui répond 201 `{ number: 42, html_url: 'https://github.com/Raumain/hexamap/issues/42' }` | L'app et le joueur de test sont prêts | api |
| Happy path | `POST /api/v1/feedback` multipart avec `type=bug`, message, contexte et capture PNG | 201 `{ url, number }` ; l'issue demandée à `api.github.com` contient message, contexte et lien de la capture, sans pseudo ; notification `FEEDBACK_ISSUE` créée avec `{ url, type }` ; `GET /api/v1/feedback/images/:id` renvoie l'image | api |
| Happy path | `POST /api/v1/feedback` avec `type=suggestion`, sans capture | 201 ; titre `[Suggestion] …` et étiquette `enhancement` demandés ; aucun lien de capture dans le corps | api |
| Edge case | Appel `POST /api/v1/feedback` sans session | 401 `UNAUTHORIZED`, aucune issue ni notification | api |
| Edge case | `type` invalide, message vide ou trop long, capture > 2 Mo ou MIME hors png/jpeg/webp | 422, aucune issue ni notification | api |
| Edge case | `GITHUB_TOKEN` absent | 503 `FEEDBACK_UNAVAILABLE`, rien n'est stocké | api |
| Edge case | Le bouchon GitHub répond 500 | 502 `FEEDBACK_GITHUB_FAILED`, aucune notification et aucune image orpheline en base | api |
| Edge case | 6e envoi du même joueur en moins d'une heure | 429 `FEEDBACK_RATE_LIMITED`, aucune nouvelle issue | api |
| Edge case | `GET /api/v1/feedback/images/inconnu` | 404 JSON stable `FEEDBACK_IMAGE_NOT_FOUND` | api |
| Teardown | Supprimer joueur, notifications et images de test | Base de test rendue à son état initial | system |

## Tasks to do

### `1)` Socle partagé et migration des captures

> Déclarer les constantes du signalement et stocker les captures.

1. Créer `packages/shared/src/feedback.ts` : `FEEDBACK_TYPES = ['bug', 'suggestion'] as const`, `FeedbackType`, `FEEDBACK_MESSAGE_MIN = 10`, `FEEDBACK_MESSAGE_MAX = 4000`, `FEEDBACK_SCREENSHOT_MAX_BYTES = 2_000_000`, `FEEDBACK_SCREENSHOT_MIMES = ['image/png', 'image/jpeg', 'image/webp'] as const`, `FEEDBACK_RATE_LIMIT_PER_HOUR = 5` ; l'exporter depuis `packages/shared/src/index.ts`.
2. Dans `packages/shared/src/notifications.ts` : ajouter `FEEDBACK_ISSUE` à `NOTIFICATION_KINDS`, `SYSTEM` à `NOTIFICATION_FAMILIES`, et `FEEDBACK_ISSUE: 'SYSTEM'` à `NOTIFICATION_FAMILY` ; dans `packages/db/src/schema.ts`, ajouter aussi `'FEEDBACK_ISSUE'` au type miroir `NotificationKind` (parité compile-time vérifiée par `notifications.spec.ts`).
3. Créer `packages/db/migrations/0050_feedback_images.ts` : table `feedback_images` (`id text primary key`, `mime_type text not null`, `data bytea not null`, `created_at timestamptz not null default now()`), avec un `down` qui la supprime ; l'enregistrer dans `packages/db/src/migrator.ts` et ajouter `FeedbackImageTable` + `feedback_images` dans `packages/db/src/schema.ts`.
4. Mettre à jour `packages/spec/src/notifications.spec.ts` (compteur de kinds et assertions de familles) pour le nouveau kind et la famille `SYSTEM`.

### `2)` Configuration GitHub et service d'issue

> Lire la configuration à l'appel et créer l'issue sans exposer le joueur.

1. Dans `apps/api/src/env.ts` : ajouter `GITHUB_TOKEN: z.string().optional()` et `GITHUB_REPO: z.string().optional()` ; ajouter un helper `readGithubEnv()` qui relit `process.env` à l'appel (comme `readMailEnv`) et renvoie `{ token, repo }` avec `repo` par défaut `Raumain/hexamap` ou `null` si le token manque ; documenter `GITHUB_TOKEN` et `GITHUB_REPO` en commentaire dans `.env.example` (aucune vraie valeur).
2. Créer `apps/api/src/services/github-feedback.ts` : `createGithubIssue({ token, repo, type, message, context, screenshotUrl }, fetchImpl)` appelle `POST https://api.github.com/repos/{repo}/issues` avec `Authorization: Bearer`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28` ; titre `[Bug] …` ou `[Suggestion] …` (première ligne du message tronquée autour de 70 caractères), étiquettes `bug` / `enhancement`, corps markdown en français avec sections « Signalement joueur », « Contexte technique » (page, navigateur, langue, version, date) et « Capture d'écran » (`![Capture d'écran](url)`) si présente ; aucune mention du pseudo, de l'e-mail ni de l'id joueur ; lève une erreur nommée si la réponse n'est pas 2xx.
3. Créer `apps/api/src/services/feedback.ts` : orchestration — compter les notifications `FEEDBACK_ISSUE` du joueur sur une heure (`>= FEEDBACK_RATE_LIMIT_PER_HOUR` → `new HttpError(429, 'FEEDBACK_RATE_LIMITED', message)` de `lib/http-error.ts`), vérifier la configuration (`new HttpError(503, 'FEEDBACK_UNAVAILABLE', message)`), valider la capture (taille/MIME), insérer l'image avec un id aléatoire (`randomBytes(16).toString('hex')`), appeler `createGithubIssue`, puis `emitNotification(exec, { userId, kind: 'FEEDBACK_ISSUE', ref: String(issue.number), payload: { url: issue.html_url, type } })` ; en cas d'échec GitHub, supprimer l'image insérée et lever `new HttpError(502, 'FEEDBACK_GITHUB_FAILED', message)`.

### `3)` Routes et montage

> Exposer le POST protégé et le GET public d'image.

1. Créer `apps/api/src/routes/feedback.ts` : `feedbackRoutes({ fetchImpl })` avec `prefix: '/feedback'`, `.use(authPlugin)`, `POST /` en multipart avec `t.File` (Elysia 1.4.32 expose `t.File`/`TFile` ; vérifier ses options `type`/`maxSize` dans les types installés) : `type` dans `FEEDBACK_TYPES`, `message` borné min/max, `page`/`userAgent`/`language`/`release` chaînes bornées, `screenshot` optionnel revalidé en taille/MIME côté handler, garde 401, réponse 201 `{ url, number }`, erreurs `{ code, message }` sur le motif de `routes/notifications.ts` ; exporter aussi `feedbackImageRoutes` avec `GET /feedback/images/:id` public (404 `FEEDBACK_IMAGE_NOT_FOUND`, `Content-Type` du MIME stocké, `Cache-Control: public, max-age=31536000, immutable`).
2. Dans `apps/api/src/app.ts` : le préfixe `/api/v1` est porté par `buildPublicRoutes(provider, ogOptions)` et `buildProtectedRoutes(provider)`. Monter `feedbackImageRoutes` dans `buildPublicRoutes` (route finale `/api/v1/feedback/images/:id`, classée `authRead` par le limiteur global, sans changement de `lib/rate-limit.ts`) ; paramétrer `buildSocialRoutes(feedbackFetch)` pour y monter `feedbackRoutes({ fetchImpl: feedbackFetch })` ; ajouter `feedbackFetch?: typeof fetch` à `CreateAppOptions` et le passer depuis `createApp` (défaut `globalThis.fetch`).

### `4)` Specs API

> Verrouiller les cas du tableau Test Scope.

1. Créer `packages/spec/src/feedback-api.spec.ts` avec le motif `authFetch` + `createApp` des specs existantes, en injectant le bouchon fetch et en posant/restaurant `process.env.GITHUB_TOKEN` ; construire le multipart avec `FormData`.
2. Lancer la spec ciblée, puis `bun run typecheck` et Biome sur les fichiers touchés.

## Test acceptance criteria

| Task | Acceptance criteria              |
| ---- | -------------------------------- |
| 1 | Le kind `FEEDBACK_ISSUE` (famille `SYSTEM`) est valide et la table `feedback_images` existe après migration. |
| 2 | Sans `GITHUB_TOKEN`, le service renvoie l'indisponibilité ; l'issue créée contient le message et le contexte mais ni pseudo, ni e-mail, ni id joueur. |
| 3 | `POST /api/v1/feedback` authentifié renvoie 201 `{ url, number }`, crée la notification et l'image publique est servie ; les cas 401/422/429/502/503 se comportent comme dans le Test Scope. |
| 4 | La spec `feedback-api.spec.ts` passe avec le bouchon fetch, sans appel réseau réel. |
