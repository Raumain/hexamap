---
name: audit
description: Codebase audit report template
argument-hint: N/A
---

# Codebase Audit: codebase entier (accent apps/web/src, design system Tailwind 4)

Audit UI statique du frontend React/Tailwind : contrastes laiton sur vélin, états asynchrones manquants, modale sans piège de focus, accessibilité ARIA et dérive de jetons.

- **Date**: 2026_12_22
- **Scope**: codebase entier (accent apps/web/src et son design system Tailwind dans styles.css)
- **Health**: good
- **Findings**: 0 critical, 5 major, 6 minor

Health: `good` = no critical findings; `fair` = critical findings exist but are isolated and addressable; `poor` = systemic or widespread critical findings.

## Findings

One row per issue. Every row MUST cite a concrete `file:line`. Sort by severity (critical first). Read-only: an audit reports, it never edits code.

Severity (shared rubric across every audit pillar, so a full audit ranks consistently):
- 🔴 critical - exploitable security hole, data loss, or broken correctness. Fix now.
- 🟡 major - real debt or risk that will bite later. Fix soon.
- 🟢 minor - nit or cleanup. Fix when convenient.

Effort: `S` (under 1h), `M` (under 1d), `L` (over 1d).
Category (the audit pillar, one of): `code-quality`, `architecture`, `security`, `dependencies`, `performance`, `tests`, `ui`.

| Sev | Category | Location | Issue | Suggested fix | Effort |
| --- | -------- | -------- | ----- | ------------- | ------ |
| 🟡 | ui | `apps/web/src/routes/market.index.tsx:394` | Le panneau Annonces retourne l'état vide avant de rendre `MarketFiltersBar` (`:412`) : dès qu'un filtre catégorie/rareté ne renvoie aucun résultat, les sélecteurs disparaissent et l'utilisateur ne peut plus les réinitialiser sans recharger la page (filtres en état local `useState`, non portés par l'URL). | Rendre la barre de filtres et de pagination avant le branchement `items.length === 0`, ou conserver les filtres dans l'état vide et ajouter une action « Réinitialiser les filtres ». | S |
| 🟡 | ui | `apps/web/src/components/push/push-optin.tsx:205` | Les requêtes `pushConfigQueryOptions()` (`:205`) et `pushPreferencesQueryOptions()` (`:206`) n'ont aucun branchement `isError` : en cas d'échec, `config.data` reste `undefined`, `etatDeLaSonne` renvoie `'loading'` (`:49`) et la section « La Sonnette » affiche indéfiniment « Chargement… » sans message ni bouton Réessayer. L'erreur des heures calmes est également ignorée silencieusement. | Ajouter un état d'erreur explicite (`FormError` + bouton `refetch`) pour `config` et `preferences` avant de dériver `PushState`, et couvrir l'état d'erreur dans `AvisDEtat`. | S |
| 🟡 | ui | `apps/web/src/routes/patrimoine.tsx:243` | `MonumentDialog` (rôle `dialog` à `:272`) ne piège pas le focus Tab et ne le restitue pas au déclencheur à la fermeture : l'effet `:246-254` ne gère qu'Échap et le focus initial. Contrairement à `Sheet` (`components/ui/sheet.tsx:258-302`, pile de dialogues, piège Tab, restitution du focus), le clavier peut sortir dans la page d'arrière-plan et le focus retombe sur `body`. | Réutiliser `Sheet` (motion `rise-mobile`/`fade`) ou reprendre `getFocusableElements`/`planTabMove` et mémoriser le focus précédent avant de le restituer. | S |
| 🟡 | ui | `apps/web/src/components/button.tsx:15` | Le variant `secondary` du bouton pose `text-brass` sur les surfaces claires `.vellum` (ex. bouton « Réessayer » de la connexion, `routes/login.tsx:121` dans la carte `.vellum` `:89`) : `#c6a15b` sur `#efe7d7` donne 1,97:1, sous le seuil texte 4,5:1 de WCAG 1.4.3. Les remaps `.vellum .text-*` de `styles.css:1787-1797` couvrent danger/oxide-text/verdigris-text mais pas `text-brass`. | Ajouter une règle `.vellum .text-brass { color: var(--color-brass-deep); }` et `.vellum .border-brass...` adaptée, ou faire porter au variant `secondary` un jeton lisible sur vélin dans le contexte clair. | S |
| 🟡 | ui | `apps/web/src/components/sound-toggle.tsx:23` | Le bouton son actif utilise `border-brass text-brass` alors qu'il est monté dans l'en-tête vélin du ticket (`routes/tickets.$ticketId.tsx:176-177`, `SoundToggle` à `:402`) : icône et bordure `#c6a15b` sur `#efe7d7` = 1,97:1, en échec du contraste non-textuel 3:1 (WCAG 1.4.11) ; l'anneau de focus `ring-brass` avec `ring-offset-vellum` (`sound-toggle.tsx:21`) est aussi sous 3:1. | Sur vélin, utiliser des classes profondes (`text-brass-deep`, `border-brass-deep`) ou un fond sombre pour le contrôle, et un focus visible contrasté (anneau `brass-deep`/`ink`). | S |
| 🟢 | ui | `apps/web/src/components/sound-toggle.tsx:16` | Bouton bascule avec `aria-pressed` mais dont le nom accessible change avec l'état (`aria-label={enabled ? labelOff : labelOn}`, libellés « Activer… »/« Couper… ») : un lecteur d'écran annonce un nom d'action contradictoire avec l'état appuyé. Même motif sur la bascule Nuit/Jour (`components/ui/monument-mode-toggle.tsx:82-83`). | Garder un nom constant décrivant le réglage (ex. « Retours sonores », « Affichage jour/nuit ») et laisser `aria-pressed` porter l'état ; changer le libellé visible ou l'annonce plutôt que le nom accessible. | S |
| 🟢 | ui | `apps/web/src/components/release-notes/release-notes-dialog.tsx:105` | Deux modales écrites à la main ne verrouillent pas le défilement du corps, contrairement à `Sheet` (`components/ui/sheet.tsx:291-294`, verrou compté via `acquireBodyScrollLock`) : `ReleaseNotesDialog` (`:105`) et `WelcomeGiftDialog` (`components/welcome-gift-dialog.tsx:137`) laissent la page d'arrière-plan défiler derrière le voile. | Appeler `acquireBodyScrollLock()` dans un `useEffect` de ces deux modales, ou les migrer vers `Sheet`. | S |
| 🟢 | ui | `apps/web/src/routes/dictionnaire.index.tsx:179` | Plusieurs champs de recherche/select retirent l'outline de focus global au profit d'un simple changement de bordure de 1 px : `dictionnaire.index.tsx:179` et `dictionnaire_.$category.$refCode.tsx:323` (`focus:outline-none focus:border-brass`), `friends.tsx:193` (`focus-visible:outline-none focus-visible:border-brass/60`), `push-optin.tsx:22` (`focus:outline-none`). L'indicateur de focus devient faible/incohérent avec les autres champs (`focus-visible:ring-2`). | Remplacer ces classes par un anneau `focus-visible:ring-2 focus-visible:ring-brass/60` (ou `focus-visible:outline-2`) homogène avec `TextField` et `collection.tsx:302`. | S |
| 🟢 | ui | `apps/web/src/components/button.tsx:26` | Dérive de jeton de rayon : 165 occurrences de `rounded-[2px]` réparties sur 63 fichiers TSX alors que le jeton `--radius-sheet: 2px` existe (`styles.css:91`) et que `rounded-sheet` est déjà utilisé 183 fois. Toute évolution du rayon de feuille demanderait une chasse manuelle dans tout le frontend. | Remplacer `rounded-[2px]` par `rounded-sheet` (ex. `button.tsx:26`, `routes/login.tsx:106`) et le cas échéant ajouter une règle de lint/grep en CI. | M |
| 🟢 | ui | `apps/web/src/components/layout/sidebar.tsx:199` | Valeurs de couleur en dur hors des jetons : ombre `shadow-[0_0_0_2px_rgba(198,161,91,0.18)]` dans `sidebar.tsx:199` (littéral de `--color-brass`), dégradé du fond de pièce en hexadécimal `#17231d`/`#0c1210`/`#070c0a` (`styles.css:223`) et dégradé `.vellum` `#f7f0e1`/`#ece3d0`/`#e2d6bd` (`styles.css:315`). Modifier les jetons `--color-cabinet`/`--color-vellum` ne met pas à jour ces surfaces. | Exprimer ces valeurs avec `color-mix(in oklab, var(--color-…) …)` ou introduire des jetons dédiés (`--color-cabinet-glow`, `--color-vellum-hi`, `--color-brass-ring`). | S |
| 🟢 | ui | `apps/web/src/components/layout/notification-bell.tsx:15` | La requête du compteur non lu n'a pas d'état d'erreur : `unreadQuery.data?.unread ?? 0` (`:19`) affiche silencieusement 0 et un libellé normal si la requête échoue, masquant l'échec à l'utilisateur. Même silence sur la requête de profil du rail (`sidebar.tsx:55-58`), qui fait disparaître le titre sans retour. | Exposer un état d'erreur discret (point/attribut `aria-label` « notifications indisponibles », ou entrée de la cloche vers un état d'erreur) et documenter que ces échecs sont volontairement dégradés. | S |

## Top actions

Highest impact first. Each action names the finding rows it resolves and, when a fix is wanted, the act-skill to hand off to (refactor, test, impeccable - the audit itself never edits code).

1. Corriger les contrastes laiton sur les surfaces vélin (`button.tsx:15` / `login.tsx:121`, `sound-toggle.tsx:23` / `tickets.$ticketId.tsx:176`) en étendant les remaps `.vellum` des jetons et en testant les états actifs/focus — hand off `impeccable`.
2. Réparer les impasses d'état asynchrone : garder les filtres visibles quand le Comptoir renvoie zéro annonce (`market.index.tsx:394`) et afficher une erreur avec Réessayer pour la configuration/push (`push-optin.tsx:205`) — hand off `impeccable`.
3. Compléter l'accessibilité clavier/ARIA : piège et restitution de focus du dialogue Monument (`patrimoine.tsx:243`), noms stables des bascules `aria-pressed` (`sound-toggle.tsx:16`, `monument-mode-toggle.tsx:82`), verrou de défilement des modales et indicateurs de focus des champs de recherche — hand off `impeccable`.

## Coverage

Proves each pillar was examined. A pillar with no findings is still scanned and listed here. A pillar that could not be examined (missing tool or runtime) is listed under Skipped with the reason - never silently dropped.

- **Scanned**: ui (statique : routes `apps/web/src/routes`, composants `components/*`, design system `styles.css`, états loading/error/empty, hiérarchie des titres et actions, jetons, responsive, accessibilité ARIA/clavier/contrastes calculés WCAG)
- **Skipped**: ui runtime accessibility pass — no url provided, runtime a11y pass skipped, static inspection only; aucun build/test/lint exécuté (audit read-only)
