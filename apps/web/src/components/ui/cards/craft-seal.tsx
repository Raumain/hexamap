import type { CSSProperties } from 'react';

interface CraftSealProps {
  /** Diamètre explicite ; omis, le sceau suit la largeur de la planche. */
  size?: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * Le sceau de fusion (DESIGN_SYSTEM.md §7.6) — une pastille de cire d'oxyde et son
 * hexagone de vélin. Distinct du sceau de rareté : deux marques, deux composants,
 * deux rôles. Un seul nœud : l'hexagone est un `::before` (`.craft-seal` de
 * `styles.css`), la planche Rue est déjà à 18 et ne supporte rien de plus.
 */
export function CraftSeal({ size, className = '', style }: CraftSealProps) {
  return (
    <span
      role="img"
      aria-label="Fusionnée à l’Atelier"
      className={`craft-seal relative inline-flex shrink-0 items-center justify-center rounded-full ${className}`}
      style={{
        width: size ?? 'clamp(13px, 6.4cqi, 18px)',
        height: size ?? 'clamp(13px, 6.4cqi, 18px)',
        ...style,
      }}
    />
  );
}
