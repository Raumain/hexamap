---
objective: "Documenter les licences tierces LGPL-3.0/MPL-2.0/CC-BY-4.0 et embarquer les notices dans l'image de production sans modifier la liaison dynamique de libvips."
status: pending
---

# Plan: Documenter les licences tierces LGPL/MPL/CC-BY

Source: issue GitHub #216 — https://github.com/Raumain/hexamap/issues/216

## Phases

| #   | Phase                                   | File                         | Depends on |
| --- | --------------------------------------- | ---------------------------- | ---------- |
| 1   | Notices tierces et image de production | [`phase-1.md`](./phase-1.md) | none       |

## External sources

| URL | What it settled |
| --- | --------------- |
| https://www.gnu.org/licenses/lgpl-3.0.txt | Texte officiel de la licence LGPL-3.0 à annexer aux notices. |
| https://www.gnu.org/licenses/gpl-3.0.txt | Texte officiel de la licence GPL-3.0 incorporée par la LGPL-3.0. |

## Impact

| Category | Verdict and evidence | Handled in |
| --- | --- | --- |
| runtime | Le stade `prod` copie les mêmes binaires `@img` (dont `@img/sharp-libvips-linux-x64` chargé dynamiquement par `sharp`) et ajoute la copie de `THIRD_PARTY_LICENSES.md` dans `/app` ; construction complète de l'image non exécutée dans cette session, le Dockerfile sera contrôlé par une spec ciblée. | phase 1 |
| regression | Aucun test existant ne couvre les notices ni leur copie dans l'image ; une spec Bun ciblée vérifiera le fichier, ses mentions obligatoires et le `COPY` du stade `prod`. | phase 1 |
| architecture | Aucun changement d'architecture : image unique, `sharp` reste résolu avec les binaires natifs `@img` copiés depuis `build`. | phase 1 |
| documentation | Création de `THIRD_PARTY_LICENSES.md` (notices, attribution, conformité et textes de licence) et mention du fichier embarqué dans `aidd_docs/memory/deployment.md`. | phase 1 |

## Rules

| Rule | Why it applies |
| --- | --- |
| Code, commentaires, libellés et documentation en français ; Biome 2 espaces, largeur 100, single quotes, point-virgules, trailing commas ; pas de `any` ni `@ts-ignore` (`AGENTS.md` §4). | Convention du dépôt pour le nouveau fichier de spec. |
| `Dockerfile` cible `prod` copie explicitement chaque artefact avec `--chown=bun:bun` (`Dockerfile:78-86`). | Le fichier de notices doit suivre le même schéma de copie. |
| Tests Bun dans `packages/spec/src/*.spec.ts`, sans base nécessaire pour un contrôle de fichiers (`aidd_docs/memory/testing.md`). | La spec de non-régression ne doit pas dépendre de PostgreSQL. |
| Ne pas lancer `bun run gate`, `bun run ci:check` ni `packages/spec/perf` ; vérifications via le conteneur Compose `hexamap` (`AGENTS.md` §7, consigne de mission). | Éviter la contention Docker/DB entre sessions d'audit parallèles. |
| Commits atomiques en Conventional Commits français sur la branche dédiée (`aidd_docs/memory/vcs.md`). | Discipline de livraison de l'audit. |

## Decisions

| Decision | Why |
| --- | --- |
| Produire un seul fichier auto-portant `THIRD_PARTY_LICENSES.md` contenant les notices, les attributions et les textes complets des licences concernées, copié tel quel dans `/app`. | Répond à l'exigence de notice et de copie de licence dans l'image sans multiplier les artefacts ou les étapes `COPY`. |
| Décrire les versions et dépendances embarquées à partir de `bun.lock` et des métadonnées du paquet `@img/sharp-libvips-linux-x64` (`package.json`, `README.md`, `versions.json`). | Évite d'affirmer la présence de variantes de plateforme absentes de l'image et documente exactement libvips 8.18.8 et les bibliothèques LGPL/MPL qu'il embarque. |
| Vérifier par une spec ciblée plutôt que par un build d'image complet. | La correction est documentaire et de packaging ; la spec rend la présence et le `COPY` vérifiables sans lancer la gate ni un build long. |
