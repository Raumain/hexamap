import type { CSSProperties } from 'react';

interface MonumentSealProps {
  /** Diamètre explicite ; omis, l'écusson suit la planche. */
  size?: number;
  className?: string;
}

/**
 * L'écusson « M » d'un monument du Patrimoine (DESIGN_SYSTEM.md §7.8).
 *
 * Un monument est une collection pure : ni rareté, ni score, donc aucun palier.
 * L'écusson est fixe, dans le verdigris du cabinet (`--color-verdigris`), et
 * suit le même contrat accessible que le sceau de rareté : `role="img"` et un
 * `aria-label` explicite. Toutes les couleurs viennent des jetons `@theme`.
 */
export function MonumentSeal({ size = 20, className = '' }: MonumentSealProps) {
  const style: CSSProperties & Record<'--seal-metal', string> = {
    width: size,
    height: size,
    backgroundColor: 'var(--color-verdigris)',
    color: 'var(--color-vellum)',
    '--seal-metal': 'var(--color-verdigris)',
  };

  return (
    <span
      role="img"
      aria-label="Monument"
      className={`monument-seal relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={style}
    >
      <span
        aria-hidden="true"
        className="font-display leading-none"
        style={{
          fontSize: Math.max(10, Math.round(size * 0.5)),
          fontWeight: 600,
        }}
      >
        M
      </span>
    </span>
  );
}
