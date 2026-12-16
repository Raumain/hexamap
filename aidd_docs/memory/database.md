# Database

Le magasin de données : son type, les entités principales et les conventions. Le modèle macro, pas le schéma complet.

## Setup

- PostgreSQL ; accès par Kysely via le driver `postgres` (`kysely-postgres-js`), client créé dans `packages/db/src/index.ts` (`createDb`) à partir de `DATABASE_URL`.
- Contrat de données absolu : `.docs/02-database.md` §4 (et §5 pour les référentiels). Aucune table ni colonne ne s'invente : toute évolution commence par ce document, puis une migration.
- Types : `packages/db/src/schema.ts` est le miroir typé du SQL documenté ; `packages/db/src/types.generated.ts` est produit par `kysely-codegen` et ne s'édite pas à la main.
- Migrations versionnées dans `packages/db/migrations/`, enregistrées dans `packages/db/src/migrator.ts` ; les migrations appliquées sont immuables.

## Main entities

Les racines d'agrégat et les regroupements de domaine ; le détail des colonnes et clés vit dans le schéma et `.docs/02-database.md`.

```mermaid
flowchart LR
    Joueur[Joueur et compte] --> Charges[Carnet de charges et grand-livre]
    Joueur --> Cartes[Cartes possédées]
    Joueur --> Progression[Succès, quêtes, bienvenue, souhaits, parrainage]
    Joueur --> Social[Amis, blocages, notifications, push]
    Joueur --> Invite[Découverte invité]
    Cartes --> Tableaux[Tableaux]
    Cartes --> Marche[Annonces du marché]
    Cartes --> Troc[Offres de troc]
    Referentiel[Référentiels géographiques] --> Cartes
    Tableaux --> Palmares[Palmarès, thèmes et badges]
    Joueur --> Palmares
```

## Conventions

- Tables de jeu en `snake_case` ; tables Better Auth générées par Better Auth en `camelCase`, non écrites à la main.
- Clés étrangères utilisateur en `text` vers `"user"("id")` ; `bigserial` typé `Generated<string>` côté Kysely.
- Migrations idempotentes autant que possible et sûres sur base vide ; `bun run db:migrate` en développement, `db:prepare` applique les migrations une seule fois et sérialement sur la base de test, sous verrou consultatif PostgreSQL dans le migrateur.
- Référentiels Open Data remplis par un import batch idempotent (`scripts/import`), jamais par l'API au runtime ; le contrat d'intégrité vit dans `packages/db/src/reference-integrity.ts`.
- Après migration, mettre à jour le statut de la table dans `.docs/02-database.md` ; après changement de schéma, régénérer les types avec `bun run db:types`.
