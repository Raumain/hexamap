# 03 — Tâche active

> Seul fichier de consignes. Le journal d'une session va dans `.docs/08-journal.md`.

---

# Tâche en cours — P0 Activation et rétention immédiate

Statut : **7 sous-phases livrées, gate verte (1 167 specs, 0 échec), `ci:check` vert,
E2E complet vert (215 tests sur base neuve, 214 verts + 1 flaky rejoué vert), navigateur
vérifié**, branche `feat/p0-activation-retention` (depuis `docs/plans-concurrence`), aucun
commit. Filet du score figé (`tableaux.score`), quêtes quotidiennes et série encadrées
(`0032`), carnet de bienvenue et ticket d'essai (`0033`), souhaits et alertes marché (`0034`),
récompenses de complétion (`0035`), parrainage progressif (`0036`), migrations `0032` à `0036`
rejouées deux fois sur base neuve. Quêtes quotidiennes : cinq missions (`SCRATCH_TICKETS`,
`FIND_LEGENDAIRE`, `FIND_EPIQUES`, `SAVE_ONE_TABLEAU`, `CRAFT_CARDS`) aux cibles bornées tirées
par jour. Vérité : `.docs/02-database.md` §4.17 à §4.21,
`aidd_docs/tasks/2026_12/2026_12_14_p0-activation-retention/plan.md`.

---

## Points ouverts (hérités)

1. **Relire `v2`** — c'est l'état de référence, mesuré sur place.
2. **`main` n'a rien reçu** : une release fusionne `v2` dans `main` sur demande explicite.
3. **Le test de charge de l'Atlas (`p95 ≤ 200 ms`)** a expiré une fois sous contention.
4. **`market — un double-appui n'achète qu'une fois`** a été instable une fois, non expliqué.
5. **Le service `dev` monte `./node_modules`** : `bun install` installe dans l'arbre principal.
6. **L'Atelier** attend son découpage de commits et sa PR vers `main`.

Points clos par P0 : `GET /tableaux`, le profil et les achèvements lisent désormais
`tableaux.score` figé (spec `tableau-score.spec.ts`) ; la suppression de compte est livrée via
`ACCOUNT_DELETION_ENABLED` et `DELETE /api/v1/account`.

Une nouvelle tâche s'écrit ici ; son journal va dans `08`. À la clôture, la carte est archivée.
