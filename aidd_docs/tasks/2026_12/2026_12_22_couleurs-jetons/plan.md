---
objective: "Remplacer les couleurs en dur ciblées par des jetons du design system dérivés des jetons existants, sans changement visuel perceptible."
status: pending
---

# Plan: Remplacer les couleurs en dur par les jetons du design system

Source: issue GitHub #226 — https://github.com/Raumain/hexamap/issues/226

## Phases

| #   | Phase                        | File                         | Depends on |
| --- | ---------------------------- | ---------------------------- | ---------- |
| 1   | Jetons et surfaces ciblées   | [`phase-1.md`](./phase-1.md) | none       |

## External sources

| URL | What it settled |
| --- | --------------- |
| none | Aucune source externe consultée ; le dépôt et les mémoires suffisent. |

## Impact

| Category | Verdict and evidence | Handled in |
| --- | --- | --- |
| runtime | Équivalence approchée des arrêts de dégradé calculée hors navigateur (écart maximal de canal de 3 sur les jetons dérivés choisis) ; mesure des styles calculés en navigateur non vérifiée dans cette session. | phase 1 |
| regression | Aucun test ne référence les littéraux ciblés ; les assertions E2E de design-system ne vérifient pas ces dégradés. | phase 1 |
| architecture | Aucun changement d'architecture ; les jetons restent centralisés dans le bloc `@theme` de `apps/web/src/styles.css`. | phase 1 |
| documentation | Aucune documentation de conception à modifier ; `aidd_docs/memory/design.md` renvoie déjà à `@theme`. | none |

## Rules

| Rule   | Why it applies |
| ------ | -------------- |
| Tous les jetons de couleur résident dans `@theme` de `apps/web/src/styles.css` (`aidd_docs/memory/design.md:5`). | Les nouvelles valeurs doivent rester des jetons du design system. |
| Biome uniquement, libellés et commentaires en français, fichiers générés non édités (`AGENTS.md` §4). | Format et conventions du dépôt. |
| Branche dédiée `audit/issue-226-couleurs-en-dur-design-tokens`, commits conventionnels français (`AGENTS.md` §7). | Discipline de livraison de l'audit. |
| Pour un finding ciblé, ne pas toucher aux autres littéraux hors périmètre (`AGENTS.md` §7). | Le constat limite le périmètre à trois surfaces. |

## Decisions

| Decision | Why |
| -------- | --- |
| Dériver `--color-cabinet-glow` et `--color-vellum-hi` par `color-mix(in oklab, …)` des jetons existants plutôt que de figer de nouveaux hexadécimaux. | Modifier les jetons de base met alors à jour les surfaces dérivées, ce qui répond au constat. |
| Porter l'anneau laiton dans un jeton d'ombre `--shadow-brass-ring` utilisé par la classe `shadow-brass-ring`. | Cohérent avec `--shadow-brass` déjà consommé par Tailwind, et supprime la classe arbitraire `shadow-[…]`. |
