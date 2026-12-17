# 03 — Tâche active

> Seul fichier de consignes. Le journal d'une session va dans `.docs/08-journal.md`.

---

## Retrait du carnet de voyage et des albums — validé, prêt pour revue

Statut : **validé, non commité, prêt pour revue** — branche `feat/retirer-passeport-albums`
(depuis `b722356`) ; aucun commit ni push.
- Retiré : carnet (`travel_entries`, `/api/v1/passport`, `/passeport`) et albums (`user_albums`,
  `user_album_entries`, `/api/v1/albums`, `/albums`).
- Conservé : commune de cœur (`commune_coeur_code`, `PUT /profile/commune-coeur`, `communeCoeur`,
  `PASSPORT_COMMUNE_NOT_FOUND`) et épingles/cadres/vitrine (`user_pinned_cards`, `frame`,
  `PUT /profile/pins|frame`, `cosmetics.ts`, `PinnedCard`).
- Migration `0046_retrait_carnet_albums` symétrique, rejeu `down`/`up` 2× sur base neuve ; specs
  **1366/1366**, E2E ciblés **15/15** puis complets **264/264**, `build`, `gate.sh`, `ci:check` et
  `docs:check` verts. Détail : `.docs/08-journal.md` (2026-12-17).

---

## Phases antérieures (validées)

P2 (PWA, commune de cœur, épingles/cadres, pages communes, notes in-app), Retours P2 phases 1–4 et
carte d'identité de la vitrine : validés, non commités. Détail : `.docs/08-journal.md`
(2026-12-16). P0/P0.5/P1 : `.docs/08-journal.md`.

## Points ouverts (hérités)

1. **Relire `v2`** — état de référence mesuré sur place.
2. **`main` n'a rien reçu** : une release fusionne `v2` dans `main` sur demande explicite.
3. **Test de charge Atlas (`p95 ≤ 200 ms`)** : a expiré une fois sous contention.
4. **Le service `dev` monte `./node_modules`** : `bun install` installe dans l'arbre principal.
5. **L'Atelier** attend son découpage de commits et sa PR vers `main`.
