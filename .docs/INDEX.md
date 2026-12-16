# INDEX — où chercher quoi

> **Généré par `bun run docs:index`.** Ne pas éditer à la main : `ci:check` échoue si ce
> fichier diverge du dépôt. Il est injecté à chaque session ; `01` et `02` ne le sont pas.

## Si je touche… → je lis

| Je touche | Je lis |
| :--- | :--- |
| une migration, une table, une colonne, un index | `.docs/02-database.md` §4, §5 |
| un invariant de données, une contrainte | `.docs/02-database.md` §7.1 |
| le tirage, la rareté, un score, une formule | `.docs/01-architecture.md` §2.2 à §2.5 ; `packages/shared/src/scoring.ts` |
| le tableau, l’alignement, le multiplicateur | `.docs/01-architecture.md` §2.5 ; `packages/shared/src/tableau.ts` |
| le ticket, le grattage, les charges, le Canvas | `.docs/01-architecture.md` §2.6, §4.6 |
| l’économie, les écus, les médailles, le Palmarès, le parrainage | `.docs/01-architecture.md` §2.8, §2.11 |
| une route API, un schéma Elysia, un code d’erreur | `.docs/01-architecture.md` §4.2 |
| l’authentification, la session, les origines de confiance | `.docs/01-architecture.md` §4.4 |
| le front, TanStack, Eden, l’état serveur | `.docs/01-architecture.md` §4.5 |
| le design system, les jetons, les planches, le budget DOM | `DESIGN_SYSTEM.md` ; `.docs/01-architecture.md` §4.9 |
| le manifeste, le service worker, les icônes, la poussée | `.docs/01-architecture.md` §4.10 ; `packages/shared/src/push.ts` |
| le partage, une image, un canvas | `.docs/01-architecture.md` §4.11 ; `packages/shared/src/atlas-share.ts` |
| le SEO, le sitemap, les métadonnées, les pages géographiques | `.docs/01-architecture.md` §4.12 ; `packages/shared/src/seo-meta.ts` |
| Docker, les réseaux, les ports, la production, le SPA servi | `.docs/01-architecture.md` §6, §6.1 |
| l’import Open Data, la projection, `path_d`, `view_box` | `.docs/01-architecture.md` §4.7 ; `.docs/02-database.md` §5 |
| les tests, la gate, la base de test, les migrations sérialisées | `.docs/01-architecture.md` §4.8 |
| L’Atelier, la fonte d’un doublon | `.docs/11-atelier.md` ; `.docs/01-architecture.md` §2.10 |
| la feuille de route, une phase, un jalon | `.docs/07-roadmap-v2.md` |
| un bug historique, une décision passée, une mesure ancienne | `rg <motif> .docs/08-journal.md` |

## Coût des sections (pour choisir une lecture, pas un fichier entier)

### `.docs/01-architecture.md` — 142,4 Ko

| Section | Taille |
| :--- | ---: |
| 1. Vision | 0,5 Ko |
| 2. Règles du jeu (GDD condensé et normatif) | 53,5 Ko |
| 3. Stack technique | 0,6 Ko |
| 4. Règles d'architecture | 73,6 Ko |
| 5. Arborescence | 0,6 Ko |
| 6. Commandes (toujours via Docker) | 13,2 Ko |
| 7. Où écrire quoi | 0,5 Ko |

### `.docs/02-database.md` — 145,0 Ko

| Section | Taille |
| :--- | ---: |
| 1. Règles | 1,4 Ko |
| 2. Statut des tables | 6,0 Ko |
| 3. Schéma Better Auth (généré) | 2,5 Ko |
| 4. Schéma applicatif | 112,3 Ko |
| 5. Schéma des référentiels (import Open Data) | 10,3 Ko |
| 6. Types Kysely | 0,9 Ko |
| 7. Invariants et requêtes de référence | 10,9 Ko |
| 8. Checklist de migration | 0,8 Ko |

### `.docs/07-roadmap-v2.md` — 41,0 Ko

| Section | Taille |
| :--- | ---: |
| 1. Décisions de cadrage | 1,6 Ko |
| 2. État des lieux vérifié (2026-11-22) | 3,0 Ko |
| 3. Les deux jalons | 0,8 Ko |
| 4. Les phases | 29,3 Ko |
| 5. Contrat de données à venir | 0,9 Ko |
| 6. Décisions restant à trancher | 0,8 Ko |
| 7. Hors périmètre v2 | 1,0 Ko |
| 8. Définition de terminé v2 | 0,7 Ko |
| 9. Journal | 2,8 Ko |

### `.docs/11-atelier.md` — 23,5 Ko

| Section | Taille |
| :--- | ---: |
| 1. Décision | 1,5 Ko |
| 2. La règle | 1,3 Ko |
| 3. La formule de score | 2,5 Ko |
| 4. La convention assumée : trois lectures du score | 1,1 Ko |
| 5. Les copies consommées | 4,2 Ko |
| 6. L'API | 2,2 Ko |
| 7. La salle | 2,1 Ko |
| 8. Le sceau de fonte | 3,7 Ko |
| 9. Économie et risques acceptés | 2,7 Ko |
| 10. Ce qui n'est pas retenu | 1,7 Ko |
| 11. Ce qui reste à surveiller | 0,5 Ko |

### `DESIGN_SYSTEM.md` — 100,1 Ko

| Section | Taille |
| :--- | ---: |
| 1. Le parti pris | 1,9 Ko |
| 2. Les salles | 1,7 Ko |
| 3. Matière et lumière | 1,9 Ko |
| 4. Jetons | 3,9 Ko |
| 5. Typographie | 1,4 Ko |
| 6. Grille et rythme | 0,5 Ko |
| 7. Les planches (cartes) | 18,5 Ko |
| 8. Écrans | 53,4 Ko |
| 9. Navigation | 5,7 Ko |
| 10. Mouvement | 5,3 Ko |
| 11. Voix | 0,6 Ko |
| 12. Accessibilité | 1,8 Ko |
| 13. Performance | 0,6 Ko |
| 14. Interdits | 0,8 Ko |
| 15. Carte d'implémentation | 1,2 Ko |
| 16. Vérification | 0,7 Ko |

## Règles de lecture

- Tu ne lis jamais `01` ni `02` en entier : tu lis la section nommée ci-dessus.
- Aucun déclencheur ne correspond ? Tu lis `AGENTS.md`, puis tu ajoutes la ligne manquante.
- Une réponse utile vit dans le code ou une spec ; la prose ne fait que l’expliquer.
