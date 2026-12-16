# Architecture

La forme technique macro : la pile, l'assemblage des pièces et les décisions qui les expliquent. Pointer vers le code, ne pas le recopier.

## Stack

- Monorepo Bun workspaces en TypeScript ; l'API utilise Bun + Elysia + TypeBox, le front React + Vite + TanStack Router/Query/Form/Table, le style Tailwind CSS CSS-first.
- Client API typé par Eden Treaty (`@elysia/eden`) côté web ; conteneurs Docker et Docker Compose pour tous les environnements et toutes les commandes.

## How it fits together

Le flux macro entre les grandes zones. Une boîte par zone, haut niveau uniquement.

```mermaid
flowchart LR
    Joueur([Navigateur]) -->|Eden, HTTP pour la même origine| Web[SPA React]
    Web -->|/api/v1| API[API Elysia]
    API -->|Kysely| DB[(PostgreSQL)]
    API -->|sert le SPA en production| Web
    Import[Pipeline d'import Open Data] -->|batch| DB
    API -.->|paiement, push| Tiers[Stripe et Web Push]
    Web -.->|mesure| Umami[Umami]
```

## Key decisions

- **Serveur autoritaire.** Tirage, Pépite, récompenses, combos, charges, monnaie, tableaux et palmarès sont décidés côté serveur ; le client n'affiche que le résultat reçu.
- **Spec-first.** `packages/spec` est la vérité exécutable issue du GDD ; une PR d'implémentation ne modifie pas une spec pour la faire passer.
- **Français uniquement.** Aucune dépendance i18n ; les textes visibles sont en français.
- **Une même origine en production.** L'API sert le SPA construit ; en développement, Vite relaie `/api` vers l'API Docker. Le client Eden vise `window.location.origin`.
- **Tout dans Docker.** `bun`, `npm`, `tsc`, `vite` et les builds ne tournent jamais sur l'hôte ; `bun run gate` se relance elle-même dans le service `dev`.
- **Aucun appel externe au runtime pour l'Open Data.** Les API publiques ne sont appelées que par le pipeline d'import en batch ; les données persistent dans PostgreSQL.
- **Découverte sans compte sur une vraie session anonyme.** Better Auth crée un utilisateur `isAnonymous`, limité à un quota de tickets d'essai ; ses cartes sont transférées puis l'invité est supprimé.
- **Génération des fichiers dérivés.** `routeTree.gen.ts`, `types.generated.ts`, le schéma Better Auth et le client OpenAPI sont générés ; ils ne s'éditent pas à la main.

## Gotchas

- Ne jamais lire `.docs/01-architecture.md` ni `.docs/02-database.md` en entier : passer par `.docs/INDEX.md`, qui nomme la section à lire.
- Le budget du contexte injecté (`AGENTS.md` + instructions + `03-active-task.md`) est vérifié par `ci:check` et par la gate : un dépassement est un échec.
- Le Canvas de grattage est piloté par un contrôleur impératif (`ref`, `rAF`, Pointer Events) ; l'état React est interdit dans `components/scratch-cell.tsx`.
- La gate est binaire (exit 0 = accepté). Interdits pour la faire passer : `biome-ignore`, `@ts-ignore`, `@ts-expect-error`, `as any`, seuil abaissé, code supprimé pour taire un avertissement.
- `packages/spec` est la cible du code, pas l'inverse ; une spec non implémentée reste la cible même marquée `skip`.
- Le service de développement monte `./node_modules` de l'hôte : `bun install` s'exécute dans l'arbre principal.
