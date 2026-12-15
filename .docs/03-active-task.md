# 03 — Tâche active

> Seul fichier de consignes. Le journal d'une session va dans `.docs/08-journal.md`.

---

# Tâche en cours — P0.5 Découverte sans compte avec récupération des cartes

Statut : **livrée sur la branche `feat/guest-discovery` (depuis `docs/plans-concurrence`),
correctifs accueil + Rénovation validés (gate verte : 1 184 specs, 0 échec ; 2 perf ; E2E ciblé
6/6), premier lot commité/poussé et PR #147 ouverte, correctifs non commités**. Migration
`0037_guest_discovery` (colonne `"user".isAnonymous`, tables
`guest_discovery_state` et `guest_discovery_claims`, clés `GUEST_DISCOVERY_*`), session Better
Auth anonyme avec pseudo réservé `Invite-`, quota de 2 tickets sans charges avec TTL 24 h,
garde `GUEST_REGISTRATION_REQUIRED` sur les routes du cabinet, cookie de réclamation HMAC
HttpOnly 72 h, transfert transactionnel et idempotent des cartes vers un compte enregistré puis
suppression de l'invité, nettoyage horaire des invités inactifs après 72 h. Front : `/decouverte`
publique hors coquille du cabinet, réutilisation de `ScratchCell`/`RevealedCell`, compteur de
cartes à récupérer, réclamation isolée après inscription ou connexion, redirection des invités
hors des salles classiques. Vérité : `.docs/02-database.md` §4.22 et `.docs/01-architecture.md`
§2.6, §4.2, §4.4, §4.5. Migrations P1/P2 décalées d'une unité (`0038`–`0042`, `0043`–`0044`).

---

## Points ouverts (hérités)

1. **Relire `v2`** — c'est l'état de référence, mesuré sur place.
2. **`main` n'a rien reçu** : une release fusionne `v2` dans `main` sur demande explicite.
3. **Le test de charge de l'Atlas (`p95 ≤ 200 ms`)** a expiré une fois sous contention.
4. **`market — un double-appui n'achète qu'une fois`** a été instable une fois, non expliqué.
5. **Le service `dev` monte `./node_modules`** : `bun install` installe dans l'arbre principal.
6. **L'Atelier** attend son découpage de commits et sa PR vers `main`.

Vérification finale P0.5 consignée dans `.docs/08-journal.md` ; migration `0037` rejouable et
appliquée sur base neuve du banc E2E.
