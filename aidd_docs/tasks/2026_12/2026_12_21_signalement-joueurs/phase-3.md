---
status: pending
---

# Instruction: Web — formulaire et entrée du bandeau latéral

## Architecture projection

```txt
.
├── ✅ apps/web/src/content/feedback.ts
├── ✅ apps/web/src/lib/feedback.ts
├── ✅ apps/web/src/components/feedback/feedback-dialog.tsx
├── ✏ apps/web/src/components/layout/sidebar.tsx
├── ✏ apps/web/src/components/layout/app-shell.tsx
└── ✅ packages/spec/src/feedback-form.dom.spec.ts
```

## Test Scope

| Scenario     | Action                  | Observable outcome   | Actor                           |
| ------------ | ----------------------- | -------------------- | ------------------------------- |
| Setup | Joueur authentifié, session et API mockées en succès `{ url, number }` | Bandeau latéral avec le bouton de signalement visible | browser |
| Happy path | Cliquer le bouton, choisir Bug, saisir un message précis, joindre un PNG, envoyer | Requête multipart avec type, message, contexte technique et capture ; confirmation avec lien vers le guichet ; dialogue refermé | browser |
| Edge case | Message vide ou plus court que 10 caractères, capture > 2 Mo ou MIME refusé | Message d'erreur local, aucune requête envoyée | browser |
| Edge case | L'API répond 429 ou 502 | Erreur lisible affichée, saisie conservée, bouton réactivé pour réessayer | browser |
| Edge case | Visiteur non connecté | Le bouton de signalement n'est pas rendu | browser |
| Edge case | Ouverture du formulaire | Le placeholder du texte invite à décrire précisément le problème ou la fonctionnalité ; l'avertissement de publication publique est visible avant l'envoi | browser |
| Teardown | Démonter les racines React et restaurer les globals happy-dom | État DOM initial | browser |

## Wireframe

```txt
┌──────────────────────────────────────────────┐
│ (1) Bandeau latéral haut : sceau · cloche · bouton Signaler │
├──────────────────────────────────────────────┤
│ (2) Dialogue de signalement                  │
│   (3) Choix : Bug · Suggestion               │
│   (4) Texte libre (textarea + placeholder)   │
│   (5) Capture d'écran (optionnelle)          │
│   (6) Avertissement : texte, capture et contexte techniques publics sur GitHub │
│   (7) Envoyer · Fermer                       │
└──────────────────────────────────────────────┘
```

1. Bandeau latéral : entrée de l'écran, bouton d'ouverture réservé aux joueurs connectés.
2. Dialogue : panneau modal par-dessus l'écran courant.
3. Choix : type du retour (bug ou suggestion).
4. Texte libre : description précise du problème ou de la fonctionnalité.
5. Capture : image optionnelle png/jpeg/webp de 2 Mo maximum.
6. Avertissement : rappel de publication publique avant envoi.
7. Actions : envoi désactivé pendant la requête, fermeture du dialogue.

## Tasks to do

### `1)` Libellés du formulaire

> Centraliser toute la copie française du formulaire.

1. Créer `apps/web/src/content/feedback.ts` : libellés du bouton d'ouverture et d'accessibilité, titre du dialogue, choix Bug/Suggestion, placeholders distincts par type (bug : « Décrivez précisément le problème : ce que vous faisiez, ce que vous attendiez et ce que vous avez observé. » ; suggestion : « Décrivez précisément la fonctionnalité souhaitée et ce qu'elle vous apporterait. »), libellé et contraintes de la capture optionnelle, avertissement de publication publique (texte, capture et contexte techniques visibles sur GitHub), messages d'erreur par code API, confirmation de succès avec lien vers `/guichet`.

### `2)` Mutation API du signalement

> Envoyer le formulaire en multipart et rafraîchir le guichet.

1. Créer `apps/web/src/lib/feedback.ts` sur le motif de `lib/notifications.ts` (client `api` de `lib/api.ts`, extraction d'erreur `{ data, error }`) : construire un `FormData` avec `type`, `message`, `page` (pathname courant sans query), `userAgent` (`navigator.userAgent`), `language` (`navigator.language`), `release` (`currentRelease().id` de `content/releases.ts`) et `screenshot` optionnel ; appeler `api.api.v1.feedback.post(formData)` ; au succès invalider les requêtes de notifications avec les clés exportées `notificationsQueryKey` et `unreadQueryKey` de `lib/notifications.ts` ; mapper les codes `FEEDBACK_UNAVAILABLE`, `FEEDBACK_RATE_LIMITED`, `FEEDBACK_GITHUB_FAILED` et les erreurs de validation vers les messages de `content/feedback.ts`.

### `3)` Dialogue et formulaire

> Un panneau modal accessible, validé localement, qui gère envoi, erreur et succès.

1. Créer `apps/web/src/components/feedback/feedback-dialog.tsx` sur le châssis `components/ui/sheet.tsx` (`onClose`, `labelledBy`, `motion`, `locked` pendant l'envoi) : choix bug/suggestion, textarea contrôlée avec placeholder, input fichier `accept="image/png,image/jpeg,image/webp"` avec validation locale du MIME et de la taille (2 Mo), avertissement de publication visible, bouton d'envoi désactivé pendant l'envoi ; erreur affichée sans perdre la saisie avec `aria-invalid`/`aria-describedby` ; au succès, afficher la confirmation avec un `Link` vers `/guichet` et un bouton fermer ; réinitialiser à la fermeture.

### `4)` Entrée dans le bandeau latéral

> Ouvrir le dialogue depuis le haut du bandeau latéral, pour les joueurs connectés.

1. Dans `apps/web/src/components/layout/sidebar.tsx` (bandeau latéral desktop, `hidden md:flex`), dans la zone haute à côté de `<NotificationBell />` : ajouter un bouton `press` avec libellé/icône accessible « Signaler », rendu uniquement si la session est authentifiée, qui ouvre `FeedbackDialog` via un état local ; classes cohérentes avec l'existant (`min-h-11`, `focus-visible:ring-2 focus-visible:ring-brass/60`, `text-vellum/55 hover:text-brass`). Pour les joueurs mobiles (sidebar masquée), exposer le même déclencheur dans le header mobile `md:hidden` de `apps/web/src/components/layout/app-shell.tsx` (l.45-88), partageant le dialogue.

### `5)` Specs DOM du formulaire

> Couvrir le rendu conditionnel, la validation, l'envoi et les erreurs.

1. Créer `packages/spec/src/feedback-form.dom.spec.ts` sur le motif happy-dom + mocks des specs DOM existantes, couvrant le Test Scope ; lancer les specs ciblées, `bun run typecheck` et Biome sur les fichiers touchés.

## Test acceptance criteria

| Task | Acceptance criteria              |
| ---- | -------------------------------- |
| 1 | Tous les textes du formulaire sont dans `content/feedback.ts`, en français, avec un placeholder incitatif par type et l'avertissement public. |
| 2 | La mutation envoie un `FormData` conforme, invalide les notifications au succès et traduit chaque code d'erreur API en message français. |
| 3 | Le dialogue s'ouvre, valide localement, envoie avec état occupé, affiche succès (lien guichet) ou erreur sans perdre la saisie. |
| 4 | Le déclencheur n'apparaît que pour un joueur connecté, dans le haut du bandeau latéral (et l'équivalent mobile du header). |
| 5 | La spec DOM du formulaire passe ainsi que les specs existantes du guichet. |
