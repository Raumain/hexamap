---
status: pending
---

# Instruction: Carnet de bienvenue et ticket d'essai

## Architecture projection

```txt
.
├── packages/db/migrations/0033_welcome_gift.ts          ✅ create  (table + game_config)
├── packages/db/src/migrator.ts                          ✏️ modify  (enregistrer 0033)
├── packages/db/src/schema.ts                            ✏️ modify  (type user_welcome_grants)
├── packages/shared/src/welcome.ts                       ✅ create  (constantes et forme de réponse)
├── packages/shared/src/demo-ticket.ts                   ✅ create  (grille et cartes de démonstration pures)
├── packages/shared/src/index.ts                         ✏️ modify  (exporter welcome et demo-ticket)
├── apps/api/src/services/config.ts                      ✏️ modify  (clés WELCOME_*)
├── apps/api/src/services/welcome.ts                     ✅ create  (réclamation idempotente)
├── apps/api/src/services/charges.ts                     ✏️ modify  (crédit des charges bonus réutilisable)
├── apps/api/src/routes/welcome.ts                       ✅ create  (GET /welcome, POST /welcome/claim)
├── apps/api/src/app.ts                                  ✏️ modify  (monter /welcome)
├── apps/web/src/components/welcome-gift-dialog.tsx      ✅ create  (modale de bienvenue)
├── apps/web/src/components/demo-ticket.tsx              ✅ create  (grille DOM accessible sans compte)
├── apps/web/src/routes/index.tsx                        ✏️ modify  (ticket d'essai public)
├── apps/web/src/routes/home.tsx                         ✏️ modify  (intégration du ticket d'essai)
├── apps/web/src/routes/releve.tsx                       ✏️ modify  (ouverture de la modale de bienvenue)
├── apps/web/src/content/welcome.ts                      ✅ create  (libellés français)
├── apps/web/src/lib/welcome.ts                          ✅ create  (requêtes TanStack Query)
├── packages/spec/src/welcome.spec.ts                    ✅ create  (domaine + API)
├── packages/e2e/tests/welcome.spec.ts                   ✅ create  (démo anonyme + réclamation)
├── .docs/02-database.md                                 ✏️ modify  (§4.18 table de bienvenue)
├── DESIGN_SYSTEM.md                                     ✏️ modify  (§8 modale de bienvenue)
├── .docs/03-active-task.md                              ✏️ modify  (statut)
└── .docs/INDEX.md                                       ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Créer un joueur avec ses charges initiales ; `WELCOME_GIFT_ENABLED = true`, `WELCOME_GIFT_ECUS = 100`, `WELCOME_GIFT_BONUS_CHARGES = 2` ; appeler `GET /api/v1/welcome` | La réponse indique `eligible: true`, `ecus: 100`, `bonusCharges: 2` ; rien n'est encore crédité | api |
| Happy path | `POST /api/v1/welcome/claim` avec session | `granted: true` ; 100 écus crédités via `currency_ledger` raison `WELCOME_GIFT:<userId>` ; `user_scratch_charges.bonus_charges` augmente de 2 ; `user_welcome_grants` contient une ligne ; `GET /welcome` renvoie `eligible: false` | api |
| Edge case | Rappeler `POST /api/v1/welcome/claim` deux fois, y compris en concurrence | Au plus un crédit ; le second appel renvoie `granted: false` et les mêmes montants sans nouvelle écriture | api |
| Edge case | Désactiver `WELCOME_GIFT_ENABLED` | `GET` renvoie `{ enabled: false, eligible: false, ecus: 0, bonusCharges: 0 }` ; `POST /claim` répond `503 WELCOME_GIFT_DISABLED` sans écriture | api |
| Edge case | Ouvrir `/` sans session | Le ticket d'essai est visible et utilisable sans appel réseau ; aucune carte n'est créée en base ; le bouton « Créer un compte » mène à `/register` | browser |
| Happy path (navigateur) | Se connecter avec un compte neuf, ouvrir `/releve` | La modale de bienvenue propose 100 écus et 2 charges ; le clic « Récupérer » affiche le solde de charges et le compteur de la bourse mis à jour ; la modale ne revient plus après rechargement | browser |
| Teardown | Supprimer le joueur | Ligne `user_welcome_grants` supprimée par cascade ; base de test rendue à son état antérieur | system |

## Wireframe

```txt
Modale de bienvenue — 390 px
┌──────────────────────────────────────────────┐
│ (1) Titre : « Votre carnet de bienvenue »     │
│ (2) Texte : 100 écus + 2 charges bonus        │
│     pour commencer votre collection           │
├──────────────────────────────────────────────┤
│ (3) Détail : 2 tickets offerts en plus des    │
│     charges de départ                        │
├──────────────────────────────────────────────┤
│ (4) [Récupérer]              [Plus tard]      │
└──────────────────────────────────────────────┘

Ticket d'essai sur la page d'accueil (public)
┌──────────────────────────────────────────────┐
│ (1) Accroche : « Essayez un ticket sans compte » │
│ (2) Grille DOM 4×4 — (3) 4 cases révélables   │
├──────────────────────────────────────────────┤
│ (4) Trois cartes de démonstration révélées   │
│ (5) [Créer mon compte pour conserver]          │
└──────────────────────────────────────────────┘
```

1. Titre de la modale, centré, sans jargon.
2. Annonce claire des deux récompenses.
3. Rappel du contenu et de l'unicité (une fois par compte).
4. Deux actions : récupérer maintenant ou fermer ; le focus revient au déclencheur.
1. Section d'accueil publique, au-dessus de la ligne de flottaison ou juste après le hero.
2. Grille DOM 4×4 sans Canvas, boutons accessibles au clavier.
3. Quatre cases révélables ; jamais plus que requis par la démo.
4. Cartes de démonstration rendues avec les composants de planche existants ou un rendu de planche simplifié.
5. Appel à l'action vers `/register`.

## Tasks to do

### `1)` Contrat partagé et spec rouge

1. Créer `packages/shared/src/welcome.ts` avec les constantes de réponse et le type `WelcomeState`.
2. Créer `packages/shared/src/demo-ticket.ts` avec une grid 4×4 déterministe (kind, carte de démonstration), sans hasard et sans dépendance serveur ; vérifier les fonctions pures.
3. Créer `packages/spec/src/welcome.spec.ts` pour les règles pures du ticket d'essai et le contrat de réponse ; ajouter le cas API idempotent avant le code.

### `2)` Migration 0033 et service

1. Ajouter à `.docs/02-database.md` §4.18 `user_welcome_grants(user_id text primary key references "user"(id) on delete cascade, granted_at timestamptz not null default now())` et les clés `game_config` `WELCOME_GIFT_ENABLED`, `WELCOME_GIFT_ECUS`, `WELCOME_GIFT_BONUS_CHARGES`.
2. Créer `packages/db/migrations/0033_welcome_gift.ts` avec la table et les insertions de config (`on conflict do nothing`) ; enregistrer dans `migrator.ts` et typer dans `schema.ts`.
3. Créer `apps/api/src/services/welcome.ts` : `getWelcomeState(exec, userId)` et `claimWelcomeGift(exec, userId)` en transaction avec verrou utilisateur, `insert into user_welcome_grants ... on conflict do nothing returning`, crédit `currency_ledger` (`WELCOME_GIFT:<userId>`), mise à jour de `"user".currency` et des charges bonus via le service de charges existant.
4. Lire les clés dans `apps/api/src/services/config.ts` avec les mêmes règles strictes que les autres interrupteurs ; valeurs par défaut de la migration : `true`, `100`, `2`.

### `3)` Routes et interface

1. Créer `apps/api/src/routes/welcome.ts` (`GET /api/v1/welcome`, `POST /api/v1/welcome/claim`), schémas TypeBox complets, erreurs `503 WELCOME_GIFT_DISABLED`, messages français ; monter dans `app.ts`.
2. Créer `apps/web/src/components/welcome-gift-dialog.tsx` (dialog accessible, focus trap/retour, fermeture Échap), `apps/web/src/content/welcome.ts` et `apps/web/src/lib/welcome.ts` ; monter la modale sur `/releve` quand `eligible` est vrai et que l'utilisateur n'a pas choisi « Plus tard » dans la session.
3. Créer `apps/web/src/components/demo-ticket.tsx` et l'intégrer dans `home.tsx`/`index.tsx` : grille DOM, 4 cases révélables, trois cartes de démonstration, aucun appel API, lien vers `/register` ; respecter les cibles 44 px, le clavier et `prefers-reduced-motion`.
4. Ajouter les états et le wireframe dans `DESIGN_SYSTEM.md` §8 ; mettre à jour `.docs/03-active-task.md`.

### `4)` Tests et validation

1. Compléter `packages/spec/src/welcome.spec.ts` avec les scénarios API : état initial, réclamation, double réclamation, concurrence, désactivation, absence de session.
2. Écrire `packages/e2e/tests/welcome.spec.ts` : sur `/` sans session, le ticket d'essai n'appelle aucune ressource `/api/` et révèle les cartes ; avec un compte neuf, la modale s'affiche sur `/releve`, la réclamation met à jour la bourse et les charges, et la modale ne réapparaît pas après rechargement.
3. Lancer specs, lint, typecheck et le cas e2e dans Docker.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | Le ticket d'essai est déterministe, sans état serveur ; les types partagés compilent ; la spec rouge API échoue avant implémentation. |
| 2 | La migration est rejouable ; la réclamation est idempotente même sous deux appels concurrents ; les écritures sont tracées dans `user_welcome_grants`, `currency_ledger` et `user_scratch_charges` ; la désactivation n'écrit rien. |
| 3 | `GET /welcome` et `POST /welcome/claim` respectent le contrat ; la modale est accessible au clavier et ne réapparaît pas après réclamation ; le ticket d'essai public fonctionne sans compte, sans appel API et avec un CTA vers `/register`. |
| 4 | `welcome.spec.ts` et `welcome.spec.ts` E2E sont verts ; `charges.spec.ts`, `account.spec.ts`, `pwa.spec.ts` restent verts ; lint et typecheck verts. |
