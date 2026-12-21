/**
 * Classes partagées par les surfaces de L'Atlas : boutons, tables et liens.
 * Les mêmes jetons que le reste du cabinet, sans couleur littérale.
 */
export const retryButtonClass =
  'inline-flex min-h-11 items-center justify-center rounded-[2px] border border-brass/50 px-4 font-mono text-xs uppercase tracking-[0.14em] text-brass transition-colors duration-150 hover:border-brass hover:text-brass-pale';

/** Boutons de contrôle posés sur la carte : compacts pour tenir sur une ligne. */
export const mapControlButtonClass =
  'inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-[2px] border border-brass/50 px-1.5 font-sans text-xs font-medium text-brass transition-colors duration-150 hover:border-brass hover:text-brass-pale';

export const rowHeadClass = 'break-words py-2 pl-3 pr-2 text-left font-normal';
export const cellClass = 'break-words py-2 pr-2';
export const numericCellClass =
  'whitespace-nowrap py-2 pr-3 text-right font-mono tabular-nums text-vellum/70';
export const headClass = 'py-2 pl-3 pr-2 text-left font-normal text-vellum/60';
export const numericHeadClass = 'whitespace-nowrap py-2 pr-3 text-right font-normal text-vellum/60';
export const linkClass = 'text-brass underline decoration-brass/40 underline-offset-2';
export const entityButtonClass = 'text-left underline decoration-brass/40 underline-offset-2';
