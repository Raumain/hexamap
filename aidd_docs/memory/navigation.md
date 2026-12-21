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
    Shell --> Comptoir["Le Comptoir · /market · annonces, enchères et mes ventes"]
    Shell --> Guichet["Le Guichet · /guichet"]
    Shell --> Quetes["Quêtes · /quetes"]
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

- Les Cercles (`/cercles`) sont masqués de la coquille quand `CIRCLES_ENABLED=false` (valeur par défaut) ; l'écran et l'API/domaine sont conservés.
- La route web `/defis` a été retirée (vague E) ; l'API des défis/duels reste servie.
- Pages publiques hors coquille : `/decouverte`, `/login`, `/register`, pages géo (`/regions`, `/departements_.$code`, `/regions_.$code`), dictionnaire (`/dictionnaire`), fiches (`/card/$cardId`, `/tickets/$ticketId`, `/players/$playerId`), légales (`/confidentialite`, `/mentions-legales`).
