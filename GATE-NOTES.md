# GATE-NOTES — la gate qualité de Hexamap

> Ce fichier est **la** justification écrite de chaque écart, exclusion et limite connue.
> Il ne remplace pas la gate : il explique pourquoi elle est configurée ainsi.
> Règle : jamais d'exclusion globale, jamais d'affaiblissement de `strict`, jamais de
> `biome-ignore` / `@ts-ignore` / `as any` / `@ts-expect-error` ajouté pour faire passer une couche.

---

## 1. Baseline mesurée avant toute modification (phase 0)

Date de mesure : 2026-12-10. Commit de départ : `main`.

### Outils en place avant la gate

| Élément | État initial |
| :--- | :--- |
| `@biomejs/biome` | `2.6.10` (devDependency) |
| `typescript` | `7.0.2` (devDependency) |
| `bun` | `1.4.4` |
| `biome.json` | présent, `linter.rules.preset: "recommended"` uniquement |
| `tsconfig.json` racine | **absent** |
| `tsconfig.base.json` | `strict: true`, `noUncheckedIndexedAccess: true`, `skipLibCheck: true` (déjà présent, conservé) |
| `scripts/gate.sh` | absent |
| `GATE-NOTES.md` | absent |
| `scripts/ci-check.ts` | **présent** — gate en 6 couches (docs → lint → typecheck → `db:prepare` → specs → perf) |
| `.github/workflows/ci.yml` | appelle `bun run ci:check` |
| Semgrep | **absent de l'environnement** (voir §4) |

### Comptes exacts

| Commande | Hôte | Dans le conteneur `dev` |
| :--- | :--- | :--- |
| `bunx biome check .` | **exit 0** — 495 fichiers, 0 erreur, 0 warning | idem |
| `bunx tsc --noEmit` | **exit 1** — aucun `tsconfig.json` racine : `tsc` affiche son aide et sort en 1 (**no-op**) | idem |
| `bun run typecheck` | **exit 0** — 6 workspaces en chaîne | idem |
| `bun test` (nu, racine) | **exit 1** — 516 pass / **98 fail** / **29 errors** | non tenté |
| `bun run test` (scopé) | **exit 1** — 516 pass / **67 fail** (`getaddrinfo ENOTFOUND db`) | — |
| `bun run ci:check` | non tenté | **exit 0** — 1032 pass / 0 fail, puis 2 pass / 0 fail (charge) |

### Deux défauts de la gate d'origine, établis par la mesure

1. **`bunx tsc --noEmit` à la racine ne vérifiait rien.** Il n'existait pas de
   `tsconfig.json` racine : la commande imprimait l'aide de `tsc` et sortait en 1. Le DoD
   « `bunx tsc --noEmit` exit 0 » était donc soit inatteignable, soit satisfait en le
   vidant de son sens. Corrigé en phase 0 (voir §2).

2. **`scripts/**` n'était typé par aucun tsconfig.** Chaque workspace déclare son
   `include` (`<pkg>/src/**`), et `scripts/` n'est couvert que pour `scripts/import/`.
   Conséquence mesurée : une fois le tsconfig racine créé, **14 erreurs réelles**
   apparaissent dans `scripts/agents/dashboard.ts` (11) et `scripts/palmares-demo.ts` (4),
   toutes des accès à un index possiblement `undefined` sous `noUncheckedIndexedAccess`.
   Elles sont corrigées en phase 0 (voir §2), pas contournées.

### `bun test` nu est structurellement invalide sur ce dépôt

Bun ramasse `*.spec.ts` partout, y compris les **29 specs Playwright** de `packages/e2e`,
qui ne peuvent pas tourner sous `bun test` :

```
error: Playwright Test did not expect test.beforeAll() to be called here.
```

C'est pourquoi le script `test` du dépôt scope la suite à `packages/spec/src` puis
`packages/spec/perf`. La gate fait de même.

### Les specs exigent le réseau Docker

Sur l'hôte, `bun run test` échoue avec `getaddrinfo ENOTFOUND db` : `.env` pointe
`DATABASE_URL` et `TEST_DATABASE_URL` vers l'hôte Docker `db`. Dans le conteneur `dev`,
`db` résout (mesuré : `172.20.0.2`) et la même suite passe à **1032/1032**.

Conséquence : la gate s'exécute **dans le conteneur `dev`** (AGENTS.md règle 1). Depuis
l'hôte, `scripts/gate.sh` se relance lui-même dans le conteneur et propage le code de
sortie.

---

## 2. Phase 0 — ce qui a changé

- **`tsconfig.json` racine créé**, exhaustif (`**/*.ts`, `**/*.tsx`) avec les exclusions de
  build, plus deux exclusions délibérées et justifiées :
  - `apps/web/src/sw.ts` — globales `ServiceWorkerGlobalScope` en collision avec `lib.dom` ;
    il conserve `apps/web/tsconfig.sw.json`, vérifié séparément par la gate.
  - `.opencode/` — le plugin est chargé par l'hôte OpenCode ; son SDK
    `@opencode-ai/plugin` n'est pas une dépendance de ce dépôt.
- **14 erreurs de typage corrigées** dans `scripts/agents/dashboard.ts` et
  `scripts/palmares-demo.ts` par des gardes réelles (`undefined`, valeurs de repli,
  vérifications de longueur). Aucun `!`, aucun `as`, aucune annotation de suppression.
- `tsconfig.base.json` **inchangé** : `strict: true` et `noUncheckedIndexedAccess: true`
  étaient déjà là et le restent.

Vérification de la phase : `bunx tsc --noEmit` **et** `bunx biome check .` sortent en 0.

---

## 3. Exclusions de règles Biome

*(section renseignée en phase 2 et complétée en phase 5 — une ligne par règle et par
fichier, avec sa justification ; jamais d'exclusion globale)*

---

## 4. Semgrep

État : **non installé dans cet environnement**, et non installable proprement de façon
vérifiée :

- `command -v semgrep` → absent ;
- pas de `pipx`, pas de `pip3` ; `uv` et `uvx` existent mais installer Semgrep hors du
  périmètre du dépôt (ou via une image Docker non épinglée) serait un contournement
  non reproductible, ce que la mission interdit.

Conséquence assumée : `scripts/gate.sh` contient une **couche Semgrep prévue et
désactivée proprement** — elle s'exécute si `semgrep` est présent dans le `PATH`, et
sinon affiche un bandeau explicite `=== gate: semgrep (ignoré : semgrep absent) ===`
sans faire échouer la gate. Aucune simulation, aucun faux positif fabriqué.

Pour l'activer plus tard : `uv tool install semgrep` (ou l'image officielle épinglée), et
la couche s'active sans modifier `scripts/gate.sh`.

---

## 5. Limites connues

*(section complétée en phase 5)*
