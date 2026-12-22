---
name: audit
description: Codebase audit report template
argument-hint: N/A
---

# Codebase Audit: codebase entier (monorepo Hexamap)

Audit performance statique : requêtes N+1, opérations non batchées, endpoints non bornés et coût des reconstructions côté client.

- **Date**: 2026_12_22
- **Scope**: codebase entier (apps/api, apps/web, packages, scripts)
- **Health**: good
- **Findings**: 0 critical, 4 major, 4 minor

Health: `good` = no critical findings; `fair` = critical findings exist but are isolated and addressable; `poor` = systemic or widespread critical findings.

## Findings

One row per issue. Every row MUST cite a concrete `file:line`. Sort by severity (critical first). Read-only: an audit reports, it never edits code.

Severity (shared rubric across every audit pillar, so a full audit ranks consistently):
- 🔴 critical - exploitable security hole, data loss, or broken correctness. Fix now.
- 🟡 major - real debt or risk that will bite later. Fix soon.
- 🟢 minor - nit or cleanup. Fix when convenient.

Effort: `S` (under 1h), `M` (under 1d), `L` (over 1d).
Category (the audit pillar, one of): `code-quality`, `architecture`, `security`, `dependencies`, `performance`, `tests`, `ui`.

| Sev | Category    | Location                                  | Issue                                                                                                                                                                                                                                                                       | Suggested fix                                                                                                                                                                               | Effort |
| --- | ----------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 🟡  | performance | `apps/api/src/services/wishlist.ts:246`   | `findWishMatches` exécute une requête `count` dans une double boucle `wishes × friendIds` (`lignes 246-282`), chacune avec deux `exists` imbriqués sur `market_listings` et `trade_offers` : coût quadratique en nombre de souhaits × amis.                                      | Remplacer la boucle par une requête groupée (jointure `wanted_cards`/`friendships`/`user_cards`, `GROUP BY` catégorie/référence/ami avec `count(*) filter` sur les conditions de disponibilité). | M      |
| 🟡  | performance | `apps/api/src/services/tableaux.ts:458`   | `detachCardsFromTableaux` boucle sur chaque tableau affecté, appelle `resolveGeography` (`lignes 80-115`, jusqu'à 4 `SELECT` séquentiels) puis fait un `UPDATE` tableau par tableau (`lignes 458-479`). Le fichier possède déjà `loadGeographyReferences` (`ligne 252`) qui charge les référentiels en un `Promise.all`. | Charger les référentiels une fois pour tous les tableaux via `loadGeographyReferences`, évaluer en mémoire, puis appliquer les mises à jour en lot ou dans un `Promise.all` borné.              | M      |
| 🟡  | performance | `apps/api/src/routes/cards.ts:222`        | `GET /cards` calcule `const limit = Math.max(query.limit ?? 20, 1)` sans plafond supérieur (le schéma de query n'impose qu'un `minimum: 1`). Un client peut demander toute sa collection en une requête ; chaque ligne est ensuite enrichie par plusieurs requêtes (`lignes 256-270`), ce qui amplifie mémoire et CPU. | Ajouter une borne `maximum` au schéma de query (par exemple 100 ou 1000) et rejeter en 422 au-delà ; adapter le client à ce plafond.                                                          | S      |
| 🟡  | performance | `apps/api/src/services/wishlist.ts:85`    | `getWishlist` boucle sur toutes les lignes `wanted_cards` et attend `resolveWishlistReference` (`ligne 87`) : une requête référentiel par souhait (N+1), et `findWishMatches` appelle `getWishlist` (`ligne 235`) en plus de sa propre boucle.                              | Charger les références par catégorie avec des requêtes `where ... in (...)` puis les indexer dans des `Map`, comme le font déjà `resolveCardNoms`/`resolveCardAssets`.                       | S      |
| 🟢  | performance | `apps/api/src/services/wishlist.ts:357`   | `notifyWishlistMatchesForListing` appelle `emitNotification` séquentiellement pour chaque joueur en attente ; `emitNotification` fait un `SELECT` invité (`notifications.ts:46`) puis un `INSERT` (`lignes 48-57`). Le même schéma existe dans `trade.ts:388-396`.             | Vérifier les comptes invités en une requête `in`, puis insérer les notifications en `insertInto(...).values([...])` (multi-lignes) avec `onConflict doNothing`.                            | M      |
| 🟢  | performance | `apps/api/src/routes/cards.ts:322`        | `GET /collection/stats` sélectionne toutes les lignes `(category, rarity)` du joueur puis agrège en JS avec des `.filter()` répétés pour chaque rareté (6) et catégorie (4) (`lignes 328-336`). Le coût croît linéairement avec la taille de la collection.                | Calculer les compteurs en SQL (`select category, rarity, count(*) ... group by`) ou avec des `count(*) filter (where ...)` en une requête.                                                  | S      |
| 🟢  | performance | `apps/web/src/lib/collection.ts:60`       | La reconstruction complète de la collection charge des pages de 1000 cartes (`lignes 61-68`, constante `ligne 11`) en boucle séquentielle jusqu'au `total`, filtrage/recherche/tri restant côté client. Chaque page déclenche côté API les enrichissements de `GET /cards` : payload et temps de chargement croissent avec la collection. | Déplacer recherche, filtres et tri côté API avec pagination, ou au minimum borner la page et différer le chargement des pages suivantes ; conserver la virtualisation existante (`collection.tsx`). | L      |
| 🟢  | performance | `apps/api/src/services/palmares-settlement.ts:149` | Les règlements hebdomadaire et journalier écrivent en boucle séquentielle par gagnant (grand-livre, badges, couronne, `evaluateEternelSecond`) : `lignes 149-183`, `lignes 261-283`, `lignes 336-353`. Pour le règlement `DAY`, `winners` contient tous les ex aequo, potentiellement nombreux. | Regrouper les insertions de badges et mises à jour de couronnes en opérations ensemblistes, et traiter les gains de grand-livre par lot dans la même transaction.                            | M      |

## Top actions

Highest impact first. Each action names the finding rows it resolves and, when a fix is wanted, the act-skill to hand off to (refactor, test, impeccable - the audit itself never edits code).

1. Supprimer les N+1 des souhaits et notifications (`wishlist.ts:246`, `wishlist.ts:85`, `wishlist.ts:357`) — hand off `07-refactor`.
2. Batcher le recalcul des tableaux détachés (`tableaux.ts:458`) avec `loadGeographyReferences` et des mises à jour groupées — hand off `07-refactor`.
3. Plafonner `GET /cards` (`cards.ts:222`) et réviser la reconstruction complète de la collection (`collection.ts:60`) ; à défaut, borner immédiatement `limit` — hand off `07-refactor`.

## Coverage

Proves each pillar was examined. A pillar with no findings is still scanned and listed here. A pillar that could not be examined (missing tool or runtime) is listed under Skipped with the reason - never silently dropped.

- **Scanned**: performance
- **Skipped**: none (runtime profiling and bundle analysis not executed: no profiler, static heuristics only; no bundle artifact or runtime latency measurement available)
