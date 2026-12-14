---
status: pending
---

# Instruction: Filet de sécurité — score figé et acquis vérifiés

## Architecture projection

```txt
.
├── apps/api/src/services/tableaux.ts              ✏️ modify  (lire tableaux.score, ne plus recalculer)
├── apps/api/src/services/profile.ts               ✏️ modify  (meilleur tableau depuis tableaux.score)
├── apps/api/src/services/achievements.ts          ✏️ modify  (métriques de tableaux depuis tableaux.score)
├── packages/spec/src/tableau-score.spec.ts        ✅ create  (spec rouge du score figé)
├── .docs/03-active-task.md                        ✏️ modify  (points ouverts 3 et 4 corrigés)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Créer un joueur, quatre cartes, un tableau persisté avec `tableaux.score` connu, puis modifier `user_cards.score` d'une des cartes | Le tableau reste en base avec son score initial | api |
| Happy path | `GET /api/v1/tableaux` avec la session du joueur | Le score renvoyé est exactement `tableaux.score`, pas la somme recalculée des `user_cards.score` | api |
| Happy path | Lire le meilleur tableau de la vitrine (`services/profile.ts`) et les métriques de `services/achievements.ts` après la même mutation | Les deux surfaces lisent le score persisté du tableau | api |
| Edge case | Appeler `GET /api/v1/tableaux/preview` avec une composition non persistée | La préview continue d'évaluer la composition courante ; aucune régression du contrat | api |
| Edge case | Vérifier les notes de `.docs/03-active-task.md` et les specs `account.spec.ts`, `referral-api.spec.ts` | La suppression de compte ouverte par défaut et les parcours existants sont attestés ; aucune feature livrée n'est reconstruite | api |
| Teardown | Supprimer le joueur et ses cartes | Base de test rendue à son état antérieur | system |

## Tasks to do

### `1)` Écrire la spec rouge du score figé

1. Créer `packages/spec/src/tableau-score.spec.ts` avec les cas du Test Scope : un tableau dont `tableaux.score` vaut une valeur connue, puis mutation de `user_cards.score` ; appeler les routes/services qui exposent le score (`GET /api/v1/tableaux`, meilleur tableau du profil, métriques d'achèvements).
2. Exiger que la réponse de liste et les deux autres surfaces renvoient la valeur persistée, et non la valeur recalculée ; exiger que `GET /api/v1/tableaux/preview` reste sur `evaluateTableau`.
3. Lancer la spec et consigner le rouge observé (le code actuel recalcule depuis `user_cards.score` dans `loadTableauScores`, `apps/api/src/services/tableaux.ts:315-340`).

### `2)` Corriger les lectures de score

1. Dans `apps/api/src/services/tableaux.ts:315-340`, sélectionner `tableaux.score` comme total ; conserver le calcul du multiplicateur d'alignement à partir des références des quatre cartes, sans jamais additionner `user_cards.score`.
2. Vérifier les appelants de `loadTableauScores` : `apps/api/src/services/achievements.ts` (import et appel autour de la ligne 232) et `apps/api/src/services/profile.ts` ; les brancher sur la lecture persistée. Ne pas modifier `POST /tableaux` ni `GET /tableaux/preview`, qui doivent continuer à figer/évaluer la composition à l'écriture.
3. Vérifier qu'aucun autre handler de `apps/api/src/routes/tableaux.ts` n'appelle `evaluateTableau` sur un tableau persisté ; si c'est le cas, le brancher sur `tableaux.score`.

### `3)` Vérifier les acquis et corriger la documentation périmée

1. Confirmer par les specs et le code que `ACCOUNT_DELETION_ENABLED` est ouvert par défaut, que `DELETE /api/v1/account` est livré, et que `/guichet`, `/notifications` et `/push` sont livrés ; ne rien reconstruire.
2. Mettre à jour `.docs/03-active-task.md` : retirer ou requalifier le point ouvert 3 (« `GET /tableaux` recalcule encore le score ») et le point ouvert 4 sur la suppression de compte devenue caduque par rapport au journal.
3. Lancer `docker compose --profile tools run --rm dev bun test packages/spec/src/tableau-score.spec.ts`, `bun run lint` et `bun run typecheck` dans Docker ; consigner le résultat vert.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | La spec échoue sur la branche non corrigée avec un écart visible entre `tableaux.score` et la somme recalculée, et elle couvre les trois surfaces de lecture. |
| 2 | `GET /api/v1/tableaux`, le meilleur tableau du profil et les métriques d'achèvements renvoient tous la valeur de `tableaux.score` après mutation des cartes ; `preview` reste inchangé ; les specs existantes `tableaux.spec.ts` et `profile.spec.ts` restent vertes. |
| 3 | Aucune reconstruction de Guichet/push/suppression de compte ; les specs `account.spec.ts` et `notifications.spec.ts` restent vertes ; les points ouverts périmés de `.docs/03-active-task.md` sont corrigés ; lint et typecheck verts dans Docker. |
