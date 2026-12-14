---
status: pending
---

# Instruction: Mise en scène de la révélation et partage

## Architecture projection

```txt
.
├── packages/shared/src/reveal.ts                         ✅ create  (durées, clés de réglage, règles pures)
├── packages/shared/src/index.ts                          ✏️ modify  (exporter reveal)
├── apps/web/src/lib/scratch-audio.ts                     ✏️ modify  (ajouter le ton de révélation, préférence)
├── apps/web/src/lib/reveal-feedback.ts                   ✅ create  (déclenchement son/animations, sans autoplay)
├── apps/web/src/components/revealed-cell.tsx             ✏️ modify  (classe d'animation de révélation)
├── apps/web/src/components/revealed-cell-modal.tsx       ✏️ modify  (célébration et action Partager)
├── apps/web/src/components/scratch-cell.tsx              ✏️ modify  (accroc visuel si pertinent)
├── apps/web/src/components/layout/app-shell.tsx          ✏️ modify  (monter le réglage ou exposer l'état)
├── apps/web/src/components/account/account-section.tsx   ✏️ modify  (case à cocher du réglage son)
├── apps/web/src/content/tickets.ts                       ✏️ modify  (libellé du réglage)
├── apps/web/src/content/account.ts                       ✏️ modify  (libellé du réglage)
├── apps/web/src/styles.css                               ✏️ modify  (keyframes de révélation et de rareté)
├── packages/spec/src/ui.spec.ts                          ✏️ modify  (constantes verrouillées si ajoutées)
├── packages/e2e/tests/reveal.spec.ts                     ✅ create  (révélation, son optionnel, partage)
├── packages/e2e/tests/design-system.spec.ts              ✏️ modify  (vérif reduced-motion / budget)
├── DESIGN_SYSTEM.md                                      ✏️ modify  (§10 mouvement et son)
├── .docs/03-active-task.md                               ✏️ modify  (statut)
└── .docs/INDEX.md                                        ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Session ouverte (`storageState` du `global-setup`), préférence son absente (valeur par défaut désactivée), `prefers-reduced-motion: no-preference` ; ouvrir `/` ou `/releve` | L'application ne joue aucun son au chargement ; le réglage son est visible dans `account-section.tsx` (ou la section de compte) | browser |
| Happy path | Gratter une case contenant une carte ou une Pépite | La carte révélée reçoit la classe d'animation prévue ; le son n'est joué que si le réglage est activé ; la révélation reste lisible et le modal s'ouvre | browser |
| Edge case | Activer le réglage son puis recharger la page | Le réglage persiste localement (clé partagée `hexamap.reveal-sound`) ; le premier grattage suivant joue le son sans autoplay au chargement | browser |
| Edge case | Émuler `prefers-reduced-motion: reduce` | Aucune animation de mouvement n'est jouée ; les états finaux et modals restent atteignables et lisibles | browser |
| Edge case | Ouvrir le modal d'une carte révélée et cliquer « Partager » | La feuille d'image ou le téléchargement existant (`card-share-button.tsx`/`share-canvas.ts`) s'ouvre sans erreur ; le lien de parrainage reste présent dans l'URL partagée comme aujourd'hui | browser |
| Edge case | Mode anonyme | Aucun réglage persistant n'est requis ; aucune erreur console ; aucun son | browser |
| Teardown | Aucun état serveur touché | Base de test inchangée | system |

## Wireframe

```txt
Modale de carte révélée — 390 px
┌──────────────────────────────────────────────┐
│ (1) Planche de la carte avec animation       │
│     (désactivée sous prefers-reduced-motion)  │
├──────────────────────────────────────────────┤
│ (2) Nom, rareté, score                        │
├──────────────────────────────────────────────┤
│ (3) [Partager]            [Fermer]            │
└──────────────────────────────────────────────┘

Réglage dans /compte
┌──────────────────────────────────────────────┐
│ (1) « Retour sonore des révélations » [ ]     │
└──────────────────────────────────────────────┘
```

1. La planche révélée avec une entrée discrète selon la rareté.
2. Informations de la carte inchangées.
3. Actions de partage et de fermeture.
1. Case à cocher persistée localement, désactivée par défaut.

## Tasks to do

### `1)` Règles partagées et état vérifié du son

1. Créer `packages/shared/src/reveal.ts` : durées d'animation par rareté, clé de stockage `hexamap.reveal-sound`, fonctions pures `shouldPlayRevealSound(preference, reducedMotion)`, `revealAnimationClass(rarity, reducedMotion)` ; exporter depuis `index.ts`.
2. Constat vérifié : `apps/web/src/lib/scratch-audio.ts` expose déjà `setScratchAudioEnabled(next: boolean): void` (l. 123), `primeScratchAudio(): void` (l. 139), `scratchTone(speed: number): void` (l. 151), `silenceScratch(): void` (l. 167) et importe `scratchAudioTone` depuis `@hexamap/shared`. Réutiliser ce moteur et cette préférence existante plutôt que créer un second AudioContext ; si le réglage son des révélations est distinct du son de grattage, ajouter une clé `hexamap.reveal-sound` et un ton dédié dans `scratch-audio.ts` (aucun asset externe, aucun autoplay).
3. Ajouter les cas de `ui.spec.ts` ou d'une spec dédiée pour verrouiller les constantes d'animation et la règle de préférence ; ne pas modifier les constantes existantes du Canvas (`SCRATCH_REVEAL_THRESHOLD`, etc.).

### `2)` Retour sonore et animation

1. Créer `apps/web/src/lib/reveal-feedback.ts` : lit la préférence et `matchMedia('(prefers-reduced-motion: reduce)')`, joue un son court uniquement après interaction et préférence active, aucun autoplay, réagit aux changements de préférence ; expose `playRevealFeedback(rarity)`.
2. Ajouter dans `apps/web/src/styles.css` des keyframes de révélation/rareté en `transform` et `opacity` uniquement, avec `@media (prefers-reduced-motion: reduce)` qui les désactive ; vérifier si des keyframes existent déjà (`enter-salon`, etc.) et ne pas les dupliquer. Appliquer les classes dans `components/revealed-cell.tsx`, `components/revealed-cell-modal.tsx` et `components/scratch-cell.tsx` sans toucher au contrôleur impératif du Canvas (`components/scratch-cell.tsx` reste propriétaire des pointer events).
3. Ajouter le réglage « Retour sonore des révélations » dans `components/account/account-section.tsx` (ou le panneau de préférences existant) avec libellés dans `content/account.ts`/`content/tickets.ts` ; vérifier que le modal de carte révélée propose le bouton Partager existant (`components/card-share-button.tsx` utilise déjà `referralShareUrl`) et ne casse pas le lien de parrainage.
4. Mettre à jour `DESIGN_SYSTEM.md` §10 (mouvement et son) et `.docs/03-active-task.md`.

### `3)` Tests et validation

1. Écrire `packages/e2e/tests/reveal.spec.ts` et adapter `design-system.spec.ts` : animation présente en mouvement normal, absente en réduction de mouvement, son conditionné à la préférence (injecter un espion sur `AudioContext` ou vérifier la préférence avant/après ; ne pas dépendre d'un vrai haut-parleur), partage fonctionnel, aucune erreur console ; se baser sur les patrons de `packages/e2e/tests/core-loop.spec.ts` et `pwa.spec.ts`.
2. Vérifier que les specs existantes de grattage (`core-loop.spec.ts`, `ui.spec.ts`, `design-system.spec.ts`) restent vertes et que le seuil de grattage 65 % est inchangé.
3. Lancer les specs, l'E2E ciblé, `bun run lint` et `bun run typecheck` dans Docker.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | La préférence par défaut est silencieuse ; les règles pures couvrent mouvement réduit et préférence ; le moteur `scratch-audio.ts` est réutilisé (un seul AudioContext) ; aucune constante Canvas existante n'est modifiée. |
| 2 | Aucun son avant interaction ; le réglage persiste et se reflète immédiatement ; les animations n'utilisent que `transform`/`opacity` et sont coupées sous `prefers-reduced-motion` ; le Canvas garde son contrôleur impératif et son seuil ; le partage existant fonctionne avec le code de parrainage. |
| 3 | `reveal.spec.ts` E2E et les specs de design system sont verts ; `core-loop.spec.ts`, `ui.spec.ts`, `pwa.spec.ts` restent verts ; lint et typecheck verts. |
