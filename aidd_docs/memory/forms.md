# Formulaires

## Approche

- `@tanstack/react-form` pour les formulaires riches (ex. `routes/register.tsx`).
- Beaucoup de formulaires restent natifs : balise `form` avec `onSubmit`, `noValidate`, validation manuelle et `isPending` / `aria-busy` pour l'asynchrone ; pas de zod, react-hook-form ni formik côté web.
- Validation serveur autoritaire (TypeBox + validateurs `@hexamap/shared`, ex. `validatePseudo`).

## Conventions

- Champs partagés `text-field.tsx` (id par `useId`, label, marqueur obligatoire sr-only, `aria-invalid`, `aria-errormessage`, `aria-describedby` vers l'erreur, tons paper/dark) et `form-error.tsx` (`role="alert"`).
- Erreurs annoncées aux lecteurs d'écran ; désactiver ou occuper l'UI pendant la soumission ; messages d'erreur en français.
