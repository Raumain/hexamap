# Review: Licences tierces LGPL/MPL/CC-BY — issue #216

- Rounds: 3
- Started: 2026-12-22

## Round 1 · r-216a

- Date: 2026-12-22
- By: Raumain
- Diff: `audit/wave-4...9330541`
- Axes: code, functional, relevancy
- Verdict: changes-requested
- Score: 5/5 met, 0 unmet, 0 unverified at runtime, 0 out of the diff

### Criteria

- [x] `THIRD_PARTY_LICENSES.md` liste `@img/sharp-libvips-linux-x64` (LGPL-3.0-or-later), `web-push` (MPL-2.0) et `caniuse-lite` (CC-BY-4.0), explique la liaison dynamique de libvips et contient les textes de licence — `THIRD_PARTY_LICENSES.md:7-95,99-1723` ; versions recoupées avec `bun.lock` et les `package.json` de `node_modules/.bun` ; textes GPL-3.0/LGPL-3.0 conformes aux sources officielles, MPL-2.0 identique au `LICENSE` de `lightningcss`, CC-BY-4.0 identique au `LICENSE` de `caniuse-lite`.
- [x] Le stade `prod` du `Dockerfile` copie `THIRD_PARTY_LICENSES.md` dans `/app` et la copie des binaires `@img` reste présente — `Dockerfile:78-88` ; `.dockerignore` n'exclut pas le fichier.
- [x] `bun test packages/spec/src/licences-tierces.spec.ts` passe et échoue si une mention obligatoire ou le `COPY` manque — `packages/spec/src/licences-tierces.spec.ts:16-75` ; exécution indépendante sur `9330541` : 4 pass, 0 fail, 28 expect() calls ; les assertions `toContain` couvrent les mentions et le `COPY`.
- [x] `bun run lint` et `bun run typecheck` passent dans le conteneur `dev` — enregistrement fourni sur `9330541` ; contrôle indépendant `biome check` du fichier de spec : 1 fichier vérifié, aucune correction.
- [x] `aidd_docs/memory/deployment.md` mentionne le fichier de notices embarqué — `aidd_docs/memory/deployment.md:8`.

### Findings

- `THIRD_PARTY_LICENSES.md:5,18,29-62` : le document se présente comme rassemblant « les textes complets des licences tierces applicables » et affirme que les bibliothèques embarquées sont listées d'après `README.md` et `versions.json`, mais le tableau omet `libnsgif` (pourtant listé dans le `README.md` amont et ses symboles `nsgif_*` sont présents dans `libvips-cpp.so.8.18.8`), et `cairo` `1.18.6` est annoncé sous « Mozilla Public License 1.1 » sans que ce texte soit annexé (seule la MPL-2.0 figure en annexe C) ; de même, les notices MIT/BSD/zlib/libpng/libtiff/fontconfig/freetype des bibliothèques citées ne sont pas fournies. → Ajouter `libnsgif` au tableau et annexer au minimum la MPL-1.1 de `cairo` ainsi que les notices requises des bibliothèques embarquées, ou réduire explicitement la prétention du document aux seules licences #216 sans affirmer couvrir tous les textes applicables — 🟡 major, fit.
- `THIRD_PARTY_LICENSES.md:84` : affirmation inexacte « Les sources de chaque paquet sont disponibles […] dans `node_modules` de la chaîne de build (les paquets publiés embarquent leurs sources) » ; par exemple `lightningcss` ne contient que `node/` et ses binaires, `ico-endec` que `dist/bundle.js`. → Conserver les liens vers les dépôts amont et retirer ou nuancer la mention sur les sources embarquées dans `node_modules` — 🟢 minor, fit.
- `packages/spec/src/licences-tierces.spec.ts:20-34` : la date `'22 décembre 2026'` est vérifiée comme mention obligatoire, ce qui fera échouer la spec à toute mise à jour légitime de la date sans rapport avec la conformité, et le test ne détecte pas une troncature du corps des textes annexés. → Retirer la date de la liste des mentions obligatoires (ou vérifier seulement le format) et ajouter si besoin des marqueurs de fin des quatre licences — 🟢 minor, code-health.

## Round 2 · r-216b

- Date: 2026-12-22
- By: Raumain
- Diff: `audit/wave-4...ceec236`
- Axes: code, functional, relevancy
- Verdict: approve
- Score: 5/5 met, 0 unmet, 0 unverified at runtime, 0 out of the diff

### Criteria

- [x] `THIRD_PARTY_LICENSES.md` liste `@img/sharp-libvips-linux-x64` (LGPL-3.0-or-later), `web-push` (MPL-2.0) et `caniuse-lite` (CC-BY-4.0), explique la liaison dynamique de libvips et contient les textes de licence — `THIRD_PARTY_LICENSES.md:1-100,102-1726` ; annexes A–D présentes, MPL-2.0 et CC-BY-4.0 identiques aux `LICENSE` amont ; `libnsgif` ajouté, périmètre #216 explicite.
- [x] Le stade `prod` du `Dockerfile` copie `THIRD_PARTY_LICENSES.md` dans `/app` et la copie des binaires `@img` reste présente — `Dockerfile:81-88`.
- [x] `bun test packages/spec/src/licences-tierces.spec.ts` passe dans le conteneur `dev` et échoue si une mention obligatoire ou le `COPY` manque — `packages/spec/src/licences-tierces.spec.ts:16-85` ; exécution indépendante sur `ceec236` : 4 pass, 0 fail, 32 expect() calls.
- [x] `bun run lint` et `bun run typecheck` passent dans le conteneur `dev` — enregistrement fourni sur `ceec236` ; recoupement indépendant `biome check` du spec et typecheck `packages/spec` exit 0.
- [x] `aidd_docs/memory/deployment.md` mentionne le fichier de notices embarqué — `aidd_docs/memory/deployment.md:8`.

### Findings

- `packages/spec/src/licences-tierces.spec.ts:61` : le marqueur GPL-3.0 `'END OF TERMS AND CONDITIONS'` n'est pas terminal (le texte continue sur ~52 lignes) ; une troncature après cette ligne laisserait la spec verte → utiliser un marqueur réellement terminal tel que `<https://www.gnu.org/licenses/why-not-lgpl.html>.` — 🟢 minor, code-health.
- `THIRD_PARTY_LICENSES.md:14,84` : `ico-endec` est encore décrit comme « chaîne de build front-end » alors qu'il vient de l'outillage manuel de génération d'icônes PWA (`@vite-pwa/assets-generator` → `sharp-ico`) → reformuler en outillage de développement — 🟢 minor, fit.
- `aidd_docs/tasks/2026_12/2026_12_22_licences-tierces/phase-1.md:35` : `postcss-values-parser` reste classé « côté build/dev » dans le plan historique alors que les notices le décrivent comme outillage de développement → mettre à jour la formulation — 🟢 minor, coherence.

## Round 3 · r-216c

- Date: 2026-12-22
- By: Raumain
- Diff: `audit/wave-4...badd3b5`
- Axes: code, functional, relevancy
- Verdict: approve
- Score: 5/5 met, 0 unmet, 0 unverified at runtime, 0 out of the diff

### Criteria

- [x] `THIRD_PARTY_LICENSES.md` liste les paquets et licences ciblés, explique la liaison dynamique de libvips et contient les textes complets — `THIRD_PARTY_LICENSES.md:1-100,102-779,782-951,953-1328,1330-1726` ; annexes A–D présentes, marqueurs de fin uniques et terminaux.
- [x] Le stade `prod` du `Dockerfile` copie `THIRD_PARTY_LICENSES.md` dans `/app` et conserve la copie `@img` — `Dockerfile:81-88`.
- [x] La spec passe et échoue si une mention ou le `COPY` manque — `packages/spec/src/licences-tierces.spec.ts:16-85` ; exécution indépendante sur `badd3b5` : 4 pass, 0 fail, 34 expect() calls.
- [x] `bun run lint` et `bun run typecheck` passent dans le conteneur `dev` — enregistrements fournis sur `badd3b5` ; contrôle Biome indépendant du fichier de spec sans correction.
- [x] `aidd_docs/memory/deployment.md` mentionne le fichier embarqué — `aidd_docs/memory/deployment.md:8`.
