# Forms

Comment les formulaires sont construits et validés dans l'interface.

## Approach

- TanStack Form (`useForm`) pour les formulaires de saisie, notamment `apps/web/src/routes/login.tsx` et `register.tsx` ; la soumission appelle le client Better Auth ou une mutation TanStack Query.
- Pas de bibliothèque de validation client dédiée : la validation serveur fait foi (schemas TypeBox de l'API et messages français) ; le client affiche l'erreur reçue ou un message français générique.
- Les champs partagent `components/text-field.tsx` (label, marqueur obligatoire, état d'erreur) et `components/form-error.tsx` (bandeau `role="alert"`).

## Conventions

- Erreur de champ : `aria-invalid`, `aria-errormessage` et `aria-describedby` pointent vers le paragraphe d'erreur rendu par `TextField`.
- Erreur de formulaire : message français affiché via `FormError` ; l'état est remis à zéro au début d'une nouvelle soumission.
- Après succès : invalider les requêtes concernées (`invalidateQueries` sur la session) puis naviguer vers la salle suivante ; pour l'inscription et la connexion depuis la Découverte, la réclamation des cartes invité est isolée et n'empêche jamais la session.
- Le paramètre de recherche est validé par `validateSearch` des routes TanStack Router, avec `parseSearch`/`stringifySearch` partagés dans `apps/web/src/lib/search-params.ts`.
- Aucun texte visible en anglais, aucune dépendance i18n ; les libellés réutilisables sont centralisés dans `apps/web/src/content/`.
