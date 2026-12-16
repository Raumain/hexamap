# Design

Le langage visuel : le design system, les jetons et les conventions d'interface. L'apparence, pas le code.

## System

- Parti pris unique « Le Cabinet de cartographie » : une pièce sombre, des planches sur vélin, du laiton et de la cire ; référence complète dans `DESIGN_SYSTEM.md`.
- Tailwind CSS en configuration CSS-first : un seul bloc `@theme` dans `apps/web/src/styles.css`, aucun `tailwind.config.ts`, aucune couleur littérale dans un composant.
- Trois familles auto-hébergées dans `apps/web/public/fonts/` (Fraunces, Instrument Sans, JetBrains Mono), sans CDN ni icônes importées ; gravures et vignettes en SVG/CSS procédural.

## Tokens

- Tous les jetons (couleurs de la pièce, du vélin, de l'encre, du laiton, des métaux de rareté, des médailles, polices, rayons, ombres, courbe de mouvement) vivent dans `@theme` de `apps/web/src/styles.css`.
- La rareté est un domaine partagé : paliers, libellés et métaux dans `packages/shared/src/rarity.ts` ; `apps/web/src/lib/rarity-theme.ts` n'ajoute que l'initiale, l'épaisseur et l'encre du sceau.
- Les thèmes de catégorie, de rareté et de Palmarès sont des modules de `apps/web/src/lib/`.

## Components

- Quatre planches (`region-card`, `departement-card`, `commune-card`, `rue-card`) partagent le châssis `components/ui/cards/card-shell.ts` ; `components/ui/Card.tsx` délègue par `type` ; budget DOM ≤ 18 nœuds non-SVG par planche, un cran de plus par badge ou marque de fonte.
- Un unique sceau de rareté (`components/ui/rarity-seal.tsx`) et un badge inline (`components/ui/rarity-badge.tsx`) ; aucun composant ne redessine un sceau ni ne réécrit un libellé.
- Les surfaces superposées (feuille des salles secondaires, tiroir, modales, partage) partagent la primitive `components/ui/sheet.tsx` : voile, entrée, sortie, Échap, clic sur le fond, glissement quand le panneau est collé au bord bas.
- La coquille est unique (`components/layout/app-shell.tsx`) : rail desktop à partir de `md:`, barre d'onglets mobile et feuille « Plus » ; le Canvas de grattage (`components/scratch-cell.tsx`) est impératif, sans état React.

## Accessibility

- Barre d'accessibilité : contraste minimum 4,5:1 pour le texte et 3:1 pour les glyphes et filets porteurs de sens ; la rareté est toujours nommée, jamais portée par la seule couleur.
- Focus visible partout (`outline` laiton, jamais `outline: none` sans remplacement) ; cible tactile ≥ 44 px.
- La grille de grattage est un `fieldset` avec `legend`, chaque case un `button` avec `aria-label` ; les changements de score et de multiplicateur sont en `aria-live="polite"`.
- Mouvement : `prefers-reduced-motion` neutralise les animations et le balayage ; les transitions de salle sont opt-in par View Transitions.
- Détail et interdits dans `DESIGN_SYSTEM.md` §12, §13 et §14.
