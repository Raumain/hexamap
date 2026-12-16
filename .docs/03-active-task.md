# 03 — Tâche active

> Seul fichier de consignes. Le journal d'une session va dans `.docs/08-journal.md`.

---

## Carte d'identité de la vitrine — prête pour revue

Statut : **bio intégrée à la carte d'identité de `/players/$playerId` (à droite du monogramme
sous `sm`, sous l'identité en desktop) et section bio remontée juste après « Identité » sur
`/compte`, validé, non commité, prêt pour revue** — branche `feat/profil-entete-carte`
(depuis `feat/p2-mobile-collection-seo`, commit `bd2c9cb`) ; aucun commit ni push. La carte
(`fieldset[data-profile-card].profile-card.profile-frame[data-frame]`) nommée « Carte
d'identité » garde son monogramme `aria-hidden`, le `<h1>` unique, le `<dl>` de statistiques et
le liseré compensé de 9 px ; la bio (`p.profile-card-bio`) n'est plus une section vélin séparée,
et `/compte` ordonne Identité puis Bio et visibilité avant Courriel/Mot de passe ; la section
Identité porte aussi un lien « Voir mon profil public » vers `/players/<user.id>` de l'utilisateur
connecté (44 px) ; épingles,
compteurs, meilleur tableau (`ol > li` = 4), badges et absence de Médailles inchangés.
Détail et validations : `.docs/08-journal.md` (2026-12-16).

---

## Retours P2 — phases 1 à 4 : terminées, validées, prêtes pour revue

Statut : **Retours P2 — phases 1 à 4 terminées, validées, non commitées, prêtes pour revue** —
branche `feat/p2-mobile-collection-seo`, plan
`aidd_docs/tasks/2026_12/2026_12_16_p2-retours-compte-vitrine/plan.md` (`status: implemented`) ;
aucun commit ni push.
- Phases 1–2 : épingles visuelles filtrables sur `/compte`, « Son des révélations » simplifié.
- Phase 3 : épingles en `Card` compactes sous l'en-tête de `/players/:id` ; E2E `albums` étendu.
- Phase 4 : section « Médailles » retirée de la vitrine, description SEO et `/compte` sans
  mentions fausses, « Badges de concours » et API `achievements`/`badges`/export conservés ;
  E2E `vitrine` étendu (absence de « Médailles » et de clé semée, badges rendus, `ol > li` = 4).
Validation finale : E2E complet **261/261**, `ci:check` et `gate.sh` verts, `docs:check` vert —
détail dans `.docs/08-journal.md` (2026-12-16).

---

## P2 — Mobile, collection, SEO : prête pour revue

Statut : **P2 terminée, non commitée, prête pour revue** — branche `feat/p2-mobile-collection-seo`,
aucun commit ni push. Détail : `.docs/08-journal.md` (entrée P2 du 2026-12-16).
Périmètre : PWA/install, Passeport/commune de cœur (migration `0044`), albums/épingles/cadres
(`0045`), SEO `/communes/:code` (sitemap 619 URLs), notes in-app. Validation : E2E complet 259/259,
migrations rejouées 2×, vérif navigateur desktop/390/320, gate/ci:check verts.

---

## Phases antérieures (validées)

P1 (défis/duels, cercles, enchères, fonte, monuments, révélation) et P0/P0.5 :
détail dans `.docs/08-journal.md`.

---

## Points ouverts (hérités)

1. **Relire `v2`** — état de référence mesuré sur place.
2. **`main` n'a rien reçu** : une release fusionne `v2` dans `main` sur demande explicite.
3. **Test de charge Atlas (`p95 ≤ 200 ms`)** : a expiré une fois sous contention.
4. **Le service `dev` monte `./node_modules`** : `bun install` installe dans l'arbre principal.
5. **L'Atelier** attend son découpage de commits et sa PR vers `main`.
