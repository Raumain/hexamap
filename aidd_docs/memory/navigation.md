# Navigation

## Routage

- TanStack Router file-based, fichiers plats dans `apps/web/src/routes/*` (points pour les segments) ; `routeTree.gen.ts` généré par `tsr generate` (jamais éditer).
- `__root.tsx` monte `RouteSeoHead`, `AppShell`, `Outlet`, `NotFound`.
- Coquille : `components/layout/` (`app-shell.tsx`, `sidebar.tsx`, `bottom-tab-bar.tsx`, `more-sheet.tsx`, `notification-bell.tsx`, `nav-items.ts`) ; items et libellés dans `nav-items.ts`.
- Auth côté client : hooks de session Better Auth (`lib/session.ts`, `lib/auth.ts`), chaque écran lit la session ; pas de garde globale de route ; redirections d'alias (`home` → `/`, `assemblage` → `/atlas`).

## Structure

```mermaid
flowchart LR
    Shell["AppShell"] --> Releve["Le Relevé · /releve"]
    Shell --> Cadastre["Le Cadastre · /collection"]
    Shell --> Planche["La Planche · /tableau"]
    Shell --> Atlas["L'Atlas · /atlas"]
    Shell --> Comptoir["Le Comptoir · /market · annonces, enchères et mes ventes et enchères"]
    Shell --> Guichet["Le Guichet · /guichet"]
    Shell --> Quetes["Quêtes · /quetes"]
    Shell --> Defis["Défis · /defis"]
    Shell --> Cercles["Cercles · /cercles"]
    Shell --> Patrimoine["Patrimoine · /patrimoine"]
    Shell --> Souhaits["Souhaits · /souhaits"]
    Shell --> Atelier["Atelier · /atelier"]
    Shell --> Amis["Amis · /friends"]
    Shell --> Medailles["Médailles · /achievements"]
    Shell --> Palmares["Palmarès · /palmares"]
    Shell --> Boutique["Boutique · /boutique"]
    Shell --> Raretes["Raretés · /rarete"]
    Shell --> Compte["Mon compte · /compte"]
    Shell --> Regles["Règles · /regles"]
    Shell --> Planches["Les Planches · /tableaux"]
```

- Pages publiques hors coquille : `/decouverte`, `/login`, `/register`, pages géo (`/regions`, `/departements_.$code`, `/regions_.$code`), dictionnaire (`/dictionnaire`), fiches (`/card/$cardId`, `/tickets/$ticketId`, `/players/$playerId`), légales (`/confidentialite`, `/mentions-legales`).
