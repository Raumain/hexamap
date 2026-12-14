---
status: pending
---

# Instruction: PWA mobile-first et prompt d'installation

## Architecture projection

```txt
.
├── packages/shared/src/install.ts                        ✅ create  (règles pures de report et de plateforme)
├── packages/shared/src/index.ts                          ✏️ modify  (exporter install)
├── packages/shared/src/ui.ts                             ✏️ modify  (constantes partagées si nécessaire)
├── apps/web/src/lib/install.ts                           ✅ create  (écoute beforeinstallprompt, persistance du report)
├── apps/web/src/components/layout/install-prompt.tsx     ✅ create  (bannière et feuille d'instructions iOS)
├── apps/web/src/components/layout/app-shell.tsx          ✏️ modify  (monter le prompt près de PwaUpdatePrompt)
├── apps/web/src/content/install.ts                       ✅ create  (libellés français)
├── apps/web/src/styles.css                               ✏️ modify  (styles de bannière si non couverts par les jetons)
├── packages/spec/src/install.spec.ts                     ✅ create  (règles pures de report/plateforme)
├── packages/e2e/tests/install.spec.ts                    ✅ create  (bannière, report, feuille iOS)
├── packages/e2e/tests/pwa.spec.ts                        ✏️ modify  (si le manifeste ou le layout change)
├── packages/e2e/tests/mobile.spec.ts                     ✏️ modify  (audit 390/320 px)
├── DESIGN_SYSTEM.md                                      ✏️ modify  (§9 navigation et prompt)
├── .docs/01-architecture.md                              ✏️ modify  (§4.10)
├── .docs/03-active-task.md                               ✏️ modify  (statut)
└── .docs/INDEX.md                                        ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Ouvrir `/` ou `/releve` avec le `storageState` du `global-setup` sur le projet mobile ; injecter un événement `beforeinstallprompt` simulé par `page.addInitScript` (objet avec `prompt()` et `userChoice` résolus) ; localStorage vide | La bannière d'installation apparaît dans la coquille, nommée « Installer Hexamap », avec deux actions de 44 px, sans masquer l'action principale | browser |
| Happy path | Cliquer « Installer » puis accepter l'invite native simulée | `beforeinstallprompt.prompt()` est appelé une fois ; la bannière disparaît ; la clé `hexamap.install-dismissed-until` ou l'état installé est mémorisé | browser |
| Edge case | Cliquer « Plus tard », recharger, puis simuler 14 jours écoulés (modifier la date stockée dans localStorage) | La bannière reste masquée avant l'échéance et redevient éligible après le délai ; le test ne dépend pas de l'horloge réelle | browser |
| Edge case | Ouvrir sur iOS/Safari sans `beforeinstallprompt` (projet iPhone 13) | La bannière principale ne s'affiche pas ; un lien « Installer sur iPhone » ouvre la feuille d'instructions (Partager → Sur l'écran d'accueil), accessible au clavier et refermable | browser |
| Edge case | Ouvrir en mode standalone (`matchMedia('(display-mode: standalone)').matches` simulé par `addInitScript`) | Aucune bannière ni feuille d'installation n'est proposée | browser |
| Edge case | Naviguer sur `/tickets/:id` avec le Canvas de grattage | La bannière ne recouvre pas le Canvas et ne capture aucun pointeur ; le contrôleur de grattage reste inchangé | browser |
| Edge case | Vérifier le manifeste et le service worker existants | `manifest.webmanifest` reste conforme (start_url, standalone, icônes 64/192/512 + maskable), `/sw.js` et le précache ne sont pas modifiés, `pwa.spec.ts` reste vert | browser |
| Teardown | Restaurer localStorage et fermer le contexte | Aucun état serveur touché ; base inchangée | system |

## Wireframe

```txt
Bannière d'installation — 390 px
┌──────────────────────────────────────────────┐
│ (1) Coquille existante                         │
├──────────────────────────────────────────────┤
│ (2) Bandeau discret : « Installer Hexamap »   │
│     [Installer]              [Plus tard]      │
└──────────────────────────────────────────────┘

Feuille iOS
┌──────────────────────────────────────────────┐
│ (1) Titre « Installer sur iPhone »     Fermer │
│ (2) Étapes : Partager → Sur l'écran d'accueil │
│ (3) [J'ai compris]                             │
└──────────────────────────────────────────────┘
```

1. Coquille et navigation existantes, sans changement de structure.
2. Bannière discrète, non bloquante, au-dessus de la barre basse ou dans l'en-tête, avec deux actions de taille 44 px.
1. Feuille accessible avec titre et fermeture.
2. Instructions courtes et lisibles.
3. Action de fermeture explicite.

## Tasks to do

### `1)` Règles partagées et spec

1. Créer `packages/shared/src/install.ts` : clé de stockage `hexamap.install-dismissed-until`, délai de report 14 jours (`14 * 24 * 60 * 60 * 1000`), détection de plateforme iOS/Safari, fonctions pures `shouldShowInstallPrompt({ supported, standalone, ios, dismissedUntil, now })` et `installDismissedUntil(now)` ; exporter depuis `packages/shared/src/index.ts`.
2. Écrire `packages/spec/src/install.spec.ts` pour le report, l'expiration, la détection iOS/standalone et le cas `beforeinstallprompt` absent.
3. Constat vérifié : `apps/web/public/manifest.webmanifest` est déjà conforme (start_url `/`, scope `/`, `display: standalone`, 5 icônes dont maskable), `apps/web/src/sw.ts` gère le précache et le NetworkOnly `/api/` ; ne pas modifier le service worker, le manifeste ni `apps/web/index.html` sauf nécessité constatée.

### `2)` Écoute, composant et intégration

1. Créer `apps/web/src/lib/install.ts` : écoute `beforeinstallprompt` (garder l'événement en mémoire, jamais sérialisé), expose `isInstallAvailable()`, `promptInstall(): Promise<'accepted'|'dismissed'|'unavailable'>`, `dismissInstall(now)`, `shouldShowInstall()` ; gérer `appinstalled` pour masquer et mémoriser, et `matchMedia('(display-mode: standalone)')`. Le module doit s'enregistrer dès son import (composant monté tôt dans `AppShell`).
2. Créer `apps/web/src/components/layout/install-prompt.tsx` : bannière non bloquante (`role="region"` avec `aria-label`, pas de piège de focus), deux boutons de 44 px, fermeture par croix/« Plus tard » ; sur iOS sans événement natif, un bouton/lien ouvre une feuille d'instructions via `OverlayPortal` (patron `components/layout/more-sheet.tsx` : `role="dialog" aria-modal`, titre `h2`, fermeture Échap, retour du focus). Textes dans `apps/web/src/content/install.ts` (import direct, pas d'index central).
3. Monter `InstallPrompt` dans `apps/web/src/components/layout/app-shell.tsx` aux deux endroits où `PwaUpdatePrompt` est déjà rendu (`app-shell.tsx:81` pour la présentation publique et `l.126` pour la coquille authentifiée), avec le `pathname` pour ne pas recouvrir `/tickets/:id` si nécessaire ; ne pas modifier le Canvas de grattage.
4. Mettre à jour `DESIGN_SYSTEM.md` §9, `.docs/01-architecture.md` §4.10 et `.docs/03-active-task.md`.

### `3)` Audit mobile et tests E2E

1. Passer en revue les écrans ajoutés depuis P0/P1 à 390 px et 320 px (cibles 44 px, absence de débordement horizontal, modales accessibles) et corriger les défauts éventuels dans `apps/web/src/styles.css` ou les composants concernés, sans changer les règles de design system.
2. Écrire `packages/e2e/tests/install.spec.ts` avec les scénarios du Test Scope : simulation `beforeinstallprompt` (`addInitScript`), clic installer, report + rechargement, feuille iOS sur projet iPhone 13, mode standalone simulé, absence de recouvrement du Canvas sur `/tickets/:id` ; adapter `pwa.spec.ts`/`mobile.spec.ts` si le layout ou un comptage change.
3. Lancer `docker compose --profile tools run --rm dev bun test packages/spec/src/install.spec.ts`, l'E2E ciblé, `bun run lint` et `bun run typecheck` dans Docker.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | Les règles de report sont pures et testées ; le manifeste et le service worker existants ne sont pas modifiés ; aucune erreur de type. |
| 2 | La bannière n'apparaît que lorsque l'événement natif est disponible ou sur iOS selon la règle ; « Installer » appelle l'invite native une seule fois ; le report persiste 14 jours ; la feuille iOS est accessible au clavier et se ferme ; elle ne recouvre pas le Canvas ; un seul `AudioContext`/aucun impact sur le grattage. |
| 3 | `install.spec.ts` E2E est vert ; `pwa.spec.ts`, `mobile.spec.ts`, `design-system.spec.ts` restent verts ; aucun débordement à 320/390 px ; lint et typecheck verts. |
