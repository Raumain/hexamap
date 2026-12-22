---
objective: "Restreindre les origines CORS de développement à une liste explicite (liste blanche configurée et origines locales/LAN) sans retour arbitraire true, tout en conservant la liste blanche exacte de production."
status: pending
---

# Plan: Restreindre les origines CORS de développement

Source: issue GitHub #211 — https://github.com/Raumain/hexamap/issues/211

## Phases

| #   | Phase                        | File                         | Depends on |
| --- | ---------------------------- | ---------------------------- | ---------- |
| 1   | Politique d'origines explicite | [`phase-1.md`](./phase-1.md) | none       |

## External sources

| URL   | What it settled |
| ----- | --------------- |
| none  | Aucune source externe consultée ; le code, les mémoires et `@elysiajs/cors` suffisent. |

## Impact

| Category | Verdict and evidence | Handled in |
| --- | --- | --- |
| runtime | Le callback CORS de `apps/api/src/app.ts:282-287` n'accorde plus toute origine en dev ; les requêtes sans en-tête `Origin` ne reçoivent plus `Access-Control-Allow-Origin: *` avec credentials. | phase 1 |
| regression | Les specs API posent déjà `Origin: http://localhost:5174`, couvert par les motifs de dev par défaut ; une nouvelle spec cible le comportement CORS. | phase 1 |
| architecture | Le matcher d'origines et les motifs LAN de dev sont partagés entre `app.ts` (CORS) et `auth.ts` (Better Auth), sans nouvelle dépendance ; `parseOriginPatterns` normalise les origines exactes et conserve les wildcards bruts sans `new URL` (qui lèverait sur `http://192.168.*.*:5174`), et le garde production de `auth.ts` est porté par un helper testable. | phase 1 |
| documentation | Le commentaire de `TRUSTED_ORIGINS` dans `.env.example` précise les motifs de dev et les wildcards acceptés. | phase 1 |

## Rules

| Rule   | Why it applies |
| ------ | -------------- |
| Français, Biome (2 espaces, 100 colonnes, single quotes, point-virgules, trailing commas), pas de `any` (`AGENTS.md` §4). | Conventions du dépôt. |
| Jamais `return true` arbitraire pour une origine avec `credentials: true` (`issue #211`). | Cœur du finding. |
| La liste blanche de production reste appliquée stricte (`FRONTEND_URL` + `TRUSTED_ORIGINS`) et hors production aussi. | Correction suggérée. |
| Vérifications dans le conteneur `dev` (`docker compose -p hexamap ...`), sans gate ni perf (`mission`). | Isolation Docker/DB de l'audit. |

## Decisions

| Decision   | Why   |
| ---------- | ----- |
| En dev, autoriser la liste blanche configurée, les motifs LAN par défaut (localhost et 192.168/10/172 sur 5174) et les motifs de `TRUSTED_ORIGINS`. | Réutilise le seul réglage LAN existant sans nouvelle variable d'environnement. |
| En production, n'accepter que les origines exactes normalisées de `FRONTEND_URL` et `TRUSTED_ORIGINS`, sans wildcard ; les motifs wildcards configurés ne servent qu'en dev. | Conserve le comportement strict actuel de la liste blanche de production sans casser le démarrage sur un motif LAN. |
| Retourner `false` quand la requête n'a pas d'en-tête `Origin`. | Évite que le plugin émette `Access-Control-Allow-Origin: *` avec `credentials: true`. |
| Ajouter `CreateAppOptions.corsOrigins` (surcharge de la liste blanche pour les spécifications) et `devOriginPatterns(nodeEnv)` dans `lib/origins.ts`. | Rend les tests production et le garde de `auth.ts` déterministes sans dépendre de l'environnement CI. |
