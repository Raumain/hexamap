import type { ReactNode } from 'react';

/**
 * Contrat d'art — « Les planches nocturnes du Patrimoine »
 *
 * Chaque monument du Patrimoine possède son illustration SVG originale, rendue
 * dans le repère `0 0 200 280` (`viewBox` du wrapper `MonumentEngraving`),
 * en pleine page (`preserveAspectRatio="xMidYMid slice"`). Les planches
 * Monument sont des affiches nocturnes colorées, à l'opposé du carton vélin
 * clair des planches géographiques.
 *
 * Règles pour les illustrations :
 * - Un composant de scène rend un fragment React de primitives SVG (`rect`,
 *   `path`, `circle`, `polygon`, `g`, `defs`…), **sans `<svg>` englobant** :
 *   le wrapper le fournit. Il n'accepte aucune prop.
 * - Aucun `<text>` : le plancher de 10 px s'applique au texte HTML ; le nom,
 *   le lieu, la description, le crédit et l'écusson sont rendus par la carte.
 * - Aucune couleur littérale (`#…`, `rgb(…)`, nom CSS) : uniquement les jetons
 *   du `@theme` via `var(--color-…)` (`cabinet-sunk`, `indigo`, `verdigris`,
 *   `oxide`, `brass`, `brass-pale`, `foil-deep`, `vellum`, etc.).
 * - Aucun aléatoire, aucun appel réseau, aucun état : le rendu est déterministe.
 * - Les `id` de `linearGradient` / `radialGradient` / `pattern` sont dérivés
 *   de `useId()` nettoyé des `:` (plusieurs planches coexistent dans une grille).
 * - Zone basse (≈ y 185–280) : elle reçoit un voile dégradé sombre et le texte
 *   clair de la carte. Garder l'illustration lisible estompée sous le voile ;
 *   éviter d'y placer un détail essentiel ou des traits fins contrastés.
 * - Les internes `<svg>` sont hors budget DOM (≤ 18 nœuds non-SVG) : la richesse
 *   du dessin se joue là, sans contrainte de nœuds. Utiliser 2 à 4 couleurs de
 *   la palette nocturne (fond profond + accents laiton, verdigris, oxyde).
 */
export type MonumentArtScene = () => ReactNode;
