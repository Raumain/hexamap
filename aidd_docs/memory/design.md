# Design

## Système

- Tailwind avec tokens exclusivement dans `@theme` de `apps/web/src/styles.css` (pas de `tailwind.config`) ; thème sombre « cabinet de curiosités » (cabinet/veil, vellum, ink, brass, oxide, verdigris, indigo, foil).
- Classes composants custom (`.vellum`, `.brass-rule`, `.exhibit`, `.plate-edge`, `.rarity-seal`, `.monument-seal`), container queries, utilitaires cartes et monuments ; pas de `cva` ni `clsx` ; helper `components/ui/button-classes.ts`.
- Polices : Fraunces (display), Instrument Sans (sans), JetBrains Mono (mono), auto-hébergées sous `/fonts`.

## Jetons de design

- Couleurs dans `@theme` (`styles.css`), dont six métaux de rareté (`--color-metal-*`) ; `packages/shared/src/rarity.ts` = source unique des libellés et couleurs de rareté.
- Rayons sheet/panel/pill, ombres, easing `--ease-cabinet` ; palette « jour ».

## Composants

- Primitives dans `apps/web/src/components/ui/` (Card, Sheet, sceaux rareté/monument, badges, overlay portal, not-found).
- Champs partagés : `text-field.tsx`, `form-error.tsx`, `button.tsx`.
- Composants par salle dans `components/{market,tableau,trade,shop,secrets,patrimoine,account,legal,push,release-notes,layout}/`.

## Accessibilité

- Outline `:focus-visible` global ; `prefers-reduced-motion` respecté (révélations uniquement transform/opacity).
- `aria-invalid` / `aria-errormessage` / `aria-describedby` sur les champs, `role="alert"` pour les erreurs, `aria-live="polite"`, `aria-busy`, `aria-label` sur les boutons icônes.
- E2E `design-system.spec.ts` verrouille fond, polices, budget DOM des planches, sceaux pseudo-éléments, absence de `backdrop-filter` / `filter` dans la collection, tiroir desktop hors `main`.
