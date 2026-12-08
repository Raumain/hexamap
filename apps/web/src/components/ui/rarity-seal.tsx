import type { Rarity } from '@hexamap/shared';
import type { CSSProperties } from 'react';
import { RARITY_THEME } from '../../lib/rarity-theme';

interface RaritySealProps {
  rarity: Rarity;
  /** Diamètre explicite ; omis, le sceau suit la largeur de la planche. */
  size?: number;
  className?: string;
}

/**
 * Le sceau de cire d'un palier (DESIGN_SYSTEM.md §7.4).
 * Unique composant de rareté de l'application : aucun badge concurrent.
 * Sans `size`, il se dimensionne sur la planche via les unités de conteneur.
 */
export function RaritySeal({ rarity, size, className = '' }: RaritySealProps) {
  const theme = RARITY_THEME[rarity];
  const ink = theme.sealInk === 'ink' ? 'var(--color-ink)' : 'var(--color-vellum)';

  const box =
    size === undefined
      ? { width: 'clamp(15px, 7.5cqi, 22px)', height: 'clamp(15px, 7.5cqi, 22px)' }
      : { width: size, height: size };

  // `--seal-metal` alimente le liseré de cire du pseudo-élément : une propriété
  // personnalisée n'entre pas dans `CSSProperties`, d'où l'intersection typée.
  // L'ombre du sceau (biseau intérieur et portée) vit dans `styles.css`, sous
  // `.rarity-seal` : aucune couleur littérale ne doit subsister dans ce fichier.
  const style: CSSProperties & Record<'--seal-metal', string> = {
    ...box,
    backgroundColor: theme.metal,
    color: ink,
    '--seal-metal': theme.metal,
  };

  return (
    <span
      role="img"
      aria-label={`Rareté : ${theme.label}`}
      className={`rarity-seal relative inline-flex shrink-0 items-center justify-center rounded-full ${className}`}
      style={style}
    >
      <span
        aria-hidden="true"
        className="font-display leading-none"
        style={{
          fontSize: size === undefined ? 'clamp(8px, 3.8cqi, 11px)' : Math.round(size * 0.5),
          fontWeight: 600,
        }}
      >
        {theme.initial}
      </span>
    </span>
  );
}
