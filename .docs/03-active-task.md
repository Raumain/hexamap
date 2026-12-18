# 03 — Tâche active

> Seul fichier de consignes. Le journal d'une session va dans `.docs/08-journal.md`.

---

## Branche `feat/p2-mobile-collection-seo` — P2, retrait carnet/albums et P1 fusionnée

Statut : **validé, prêt pour revue**. La branche est fusionnée avec `feat/p1-social-collection`
(elle-même à jour de `main`) ; aucun commit de fusion n'est encore poussé.
- P2 : PWA mobile-first, commune de cœur, épingles/cadres/vitrine, pages communes SEO, carte
  d'identité/bio et notes de version.
- Retrait du carnet de voyage et des albums (`travel_entries`, `user_albums`, `user_album_entries`,
  `/api/v1/passport`, `/passeport`, `/api/v1/albums`, `/albums`) ; conservé : commune de cœur,
  épingles, cadre et vitrine. Migrations renumérotées pour cohabiter avec la P1 :
  `0045_passport`, `0046_albums_vitrine`, `0047_retrait_carnet_albums` (symétrique).
- P1 : monuments en collection pure sans rareté ni score (migration `0044_monuments_collection`),
  planches nocturnes uniques et versions jour déblocables par possession, révélation scénarisée
  à l'ouverture d'un carnet, règles `/regles` et panneaux « ? » par salle.
- Validation Docker : `ci:check` vert (1 331 specs, 2 perf) ; E2E ciblées `patrimoine`, `regles`
  et `seo` 19/19 après fusion. Détail : `.docs/08-journal.md`.

---

## Phases antérieures (validées)

P2 (PWA, commune de cœur, épingles/cadres, pages communes, notes in-app), Retours P2 phases 1–4 et
carte d'identité de la vitrine : validés. Détail : `.docs/08-journal.md` (2026-12-16).
P0/P0.5/P1 : `.docs/08-journal.md`.

## Points ouverts (hérités)

1. **Relire `v2`** — état de référence mesuré sur place.
2. **`main` n'a rien reçu** : une release fusionne `v2` dans `main` sur demande explicite.
3. **Test de charge Atlas (`p95 ≤ 200 ms`)** : a expiré une fois sous contention.
4. **Le service `dev` monte `./node_modules`** : `bun install` installe dans l'arbre principal.
5. **L'Atelier** attend son découpage de commits et sa PR vers `main`.
