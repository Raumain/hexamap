# 03 — Tâche active

> Seul fichier de consignes. Le journal d'une session va dans `.docs/08-journal.md`.

---

# Tâche en cours — Copie : retrait du syndrome LLM

Statut : **implémentée, 1 036 specs vertes, relecture passée, rien de commité**. Lots 1 à 3
(sur-titres, 37 descriptions de médailles, méta-commentaires, remplissage, vocabulaire serveur,
doublons, chaînes utilitaires) sur ~69 fichiers. Reste : vérification navigateur et livraison.
Détail : `.docs/08-journal.md`.

---

# Tâche en cours — Guichet — classement et avis détaillés

Statut : **terminée, gate verte, relecture passée, vérification navigateur en attente**.
Familles (`SOCIAL`/`MARKET`/`TRADE`/`REWARD`) et charge utile de vente enrichie (`cardName`,
`rarity`, `sellerPseudo`). Filtres famille et non-lues **appliqués côté serveur** :
`GET /notifications` porte `family` et `unread`, la pagination keyset reste cohérente dans la
liste filtrée et chaque filtre a sa clé de requête. Vérité : `packages/shared/src/notifications.ts`,
`apps/api/src/routes/notifications.ts`, `.docs/02-database.md` §4.10. Front :
`apps/web/src/routes/guichet.tsx`, `apps/web/src/content/guichet.ts` ; spec
`packages/spec/src/notifications.spec.ts`.

---

# Tâche en cours — Dette de complexité payée

Statut : **terminée, gate verte (1 032 specs), relectures passées, rien de commité**.

Les 39 fichiers grandfatés à 15 dans `biome.json` ont été refactorisés : 59 fonctions ramenées
sous le seuil, l'override supprimé, la règle active partout sans exception par fichier.
Méthode et chiffres : `GATE-NOTES.md` §5 (section « Dette payée »). Contrôles : gate verte,
trois relectures de diff indépendantes (API, front, specs/e2e), un écart de comportement trouvé
et corrigé (`requestedSlots`). **Reste** : livraison sur demande (branche `feat/quality-gate`),
et deux points ouverts notés au journal — duplication des chargeurs de référentiels, trois
`biome-ignore` a11y préexistants.

---

# Tâche en cours — Chronique du lieu

Statut : **implémentée, PR ouverte, import régions + départements terminé, communes à relancer**.

Chaque fiche de région, de département et de commune reçoit un court récit de lieu : un résumé
d'article Wikipédia FR de 600 caractères au plus, coupé à la dernière phrase complète, et jusqu'à
trois repères chiffrés (superficie, altitude, gentilé) venus de Wikidata. Le texte est importé une
fois, stocké dans `ref_chroniques`, exposé par l'API sur la fiche de carte et rendu dans un bloc
dédié sous le Cartel. Aucun appel externe ne part du runtime.

- **Décisions** : Wikipédia FR sous **CC BY-SA 4.0**, crédit et lien obligatoires (`source_url`) ;
  repères Wikidata sous **CC0**. Périmètre **18 régions / 101 départements / 34 869 communes** ;
  les rues ne comptent pas. Le bloc est dédié, sous le Cartel, jamais mêlé à la gravure ni au
  blason.
- **Vérité** : `.docs/02-database.md` §4.16, `scripts/import/src/chroniques.ts`,
  `packages/spec/src/chroniques.spec.ts`.

---

# Tâche en cours — Easter eggs

Dix succès secrets, invisibles avant déblocage. Statut : **terminée, gate verte (1 011 specs) ;
vérification navigateur en attente**.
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
