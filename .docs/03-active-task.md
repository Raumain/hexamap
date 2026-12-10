# 03 — Tâche active

> Seul fichier de consignes. Le journal d'une session va dans `.docs/08-journal.md`.

---

# Tâche en cours — Easter eggs

Dix succès secrets, invisibles avant déblocage. Statut : **implémentée, gate verte (1 011 specs)**.
La vérité vit dans `packages/shared/src/secrets.ts`, `packages/spec/src/secrets*.spec.ts` et
`.docs/02-database.md` §4.15 — ce fichier ne les répète pas.

- **Décision (2026-12-09)** : le Cadastre exige **une carte RÉGION pour chacune des 18 régions et
  une carte DÉPARTEMENT pour chacun des 101 départements**, quelle que soit la rareté. Communes et
  rues ne comptent pas.
- **Reste** : vérification navigateur (aucun navigateur en session) et livraison sur demande.
- **Ouvert** : `UNIFORME` se débloque sur quatre communes, assumé (une fois, 250 écus) ;
  `VENDREDI_13` exige la minute 13 h 13, il restera donc un mythe.

## Points ouverts (hérités)

1. **Relire `v2`** — c'est l'état de référence, mesuré sur place.
2. **`main` n'a rien reçu** : une release fusionne `v2` dans `main` sur demande explicite.
3. **`GET /tableaux` recalcule encore le score** alors que `tableaux.score` existe depuis `0019` :
   deux surfaces, deux valeurs possibles. À trancher.
4. **La suppression de compte** reste derrière `LEGAL_PAGES_ENABLED` (PR #58).
5. **Le test de charge de l'Atlas (`p95 ≤ 200 ms`)** a expiré une fois sous contention.
6. **`market — un double-appui n'achète qu'une fois`** a été instable une fois, non expliqué.
7. **Le service `dev` monte `./node_modules`** : `bun install` installe dans l'arbre principal.
8. **L'Atelier** attend son découpage de commits et sa PR vers `main`.

Une nouvelle tâche s'écrit ici ; son journal va dans `08`. À la clôture, la carte est archivée.
