# Navigation

Comment l'utilisateur se déplace dans l'application : routage et structure des pages.

## Routing

- Client TanStack Router en mode fichier : les routes vivent dans `apps/web/src/routes/`, l'arbre généré `apps/web/src/routeTree.gen.ts` ne s'édite jamais à la main.
- La route racine `__root.tsx` monte `AppShell`, le titre SEO et le composant `NotFound` français ; les transitions de salle sont opt-in par View Transitions.
- Routes publiques : la vitrine `/`, `/decouverte`, `/login`, `/register`, les pages géographiques SEO et légales, les archives du Palmarès.
- La coquille et les routes du cabinet lisent `useSessionState()` (`loading`, `anonymous`, `authenticated` avec `isGuest`, `unavailable`) ; un invité qui ouvre une salle classique est redirigé vers `/decouverte`, tandis que la vitrine `/` lui reste accessible.
- `/decouverte` est rendue hors du rail et de la barre d'onglets ; elle ouvre automatiquement une session anonyme et le premier ticket d'essai.
- Le serveur ferme les routes métier par défaut : le groupe protégé exige une session, et un invité reçoit `403 GUEST_REGISTRATION_REQUIRED` hors de ses routes autorisées (tickets, découverte, lecture des cartes).
- `useSessionState` ne traite une requête en échec comme une déconnexion que lorsqu'elle aboutit sans utilisateur ; l'état `unavailable` affiche un panneau de réessai.

## Structure

La carte macro des salles, sections principales seulement.

```mermaid
flowchart LR
    Accueil["Vitrine /"] --> Decouverte["Découverte /decouverte"]
    Accueil --> Seuil["Le Seuil /login et /register"]
    Accueil --> Geo["Pages géographiques et archives"]
    Seuil --> Cabinet
    Decouverte --> Seuil
    subgraph Cabinet["Cabinet"]
        Releve["Le Relevé /"]
        Cadastre["Le Cadastre /collection"]
        Planche["La Planche /tableau"]
        Atlas["L'Atlas /atlas"]
        Secondaires["Comptoir, Guichet, Quêtes, Souhaits, Amis, Palmarès"]
        Compte["Mon compte /compte"]
    end
```
