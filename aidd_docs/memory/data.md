# Données

## Sources

- `geo.api.gouv.fr` : régions, départements, communes.
- BAN CSV `adresse.data.gouv.fr` : odonymes.
- IGN Géoplateforme WFS `data.geopf.fr` : géométries atlas.
- Wikidata/Commons : blasons SVG ; Wikipédia/Wikidata : chroniques.

## Chaîne de traitement

```mermaid
flowchart LR
    Sources["Sources Open Data"] --> Import["CLI @hexamap/import · scripts/import/src/*"]
    Import --> Norm["Normalisation · codes postaux (principal), communes/PLM, odonymes"]
    Import --> Atlas["Projection atlas"]
    Import --> Svg["Nettoyage SVG"]
    Norm --> DB[("PostgreSQL · référentiel")]
    Atlas --> DB
    Svg --> Blasons[("Volume blasons")]
```

- Commandes : `bun run --cwd scripts/import import`, `import:lite`, `blasons`, `chroniques`, `repair:svgs`.
- Statut d'import : `/data/import-status/status.json`.

## Reproductibilité

- Seed e2e dédié : `bun run --cwd scripts/import e2e:seed` ; `repair:svgs` répare les SVG existants.
- Import exécuté via Docker `dev` (base interne) ; pas de versionnage de données ni de modèles ML.
