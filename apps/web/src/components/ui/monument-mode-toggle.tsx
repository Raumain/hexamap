import { PATRIMOINE } from '../../content/patrimoine';
import { type MonumentMode, useMonumentMode } from '../../lib/monument-mode';

interface MonumentModeToggleProps {
  code?: string | null;
  unlocked: boolean;
  variant: 'inline' | 'overlay';
  className?: string;
}

function SunIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5 8.5 8.5 0 1 0 20.5 14.5Z" />
    </svg>
  );
}

const segmentBase =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-[1px] border px-3 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass disabled:cursor-not-allowed disabled:opacity-50';

function segmentClass(active: boolean): string {
  return `${segmentBase} ${
    active
      ? 'border-brass/60 bg-brass/15 text-brass-pale'
      : 'border-transparent text-vellum/65 hover:text-vellum'
  }`;
}

/**
 * Bascule Nuit/Jour d'une planche Monument (DESIGN_SYSTEM.md §7.8, §8.22).
 *
 * - `inline` : contrôle segmenté « Affichage » du dialogue `/patrimoine` et de
 *   la fiche `/card/:id` ; désactivé avec la phrase de déverrouillage pour un
 *   monument non possédé.
 * - `overlay` : bouton rond de la grille `/patrimoine`, rendu en frère du
 *   bouton de la carte ; absent pour un monument non possédé.
 *
 * Les libellés viennent de `content/patrimoine.ts` ; aucun texte en dur.
 */
export function MonumentModeToggle({
  code,
  unlocked,
  variant,
  className = '',
}: MonumentModeToggleProps) {
  const { mode, setMode } = useMonumentMode(code, unlocked);

  if (variant === 'overlay') {
    if (!unlocked) return null;
    const next: MonumentMode = mode === 'day' ? 'night' : 'day';
    return (
      <button
        type="button"
        data-monument-toggle="overlay"
        aria-label={mode === 'day' ? PATRIMOINE.mode.toNight : PATRIMOINE.mode.toDay}
        aria-pressed={mode === 'day'}
        onClick={(event) => {
          event.stopPropagation();
          setMode(next);
        }}
        className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-brass/50 bg-cabinet/80 text-brass-pale shadow-brass transition-colors duration-150 hover:border-brass hover:bg-cabinet hover:text-vellum focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass ${className}`}
      >
        {mode === 'day' ? <MoonIcon /> : <SunIcon />}
      </button>
    );
  }

  return (
    <fieldset className={`m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0 ${className}`}>
      <legend className="p-0 font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
        {PATRIMOINE.mode.groupLabel}
      </legend>
      <div className="inline-flex w-fit items-center gap-1 rounded-[2px] border border-veil bg-cabinet-sunk/70 p-1">
        <button
          type="button"
          data-monument-toggle="night"
          aria-pressed={mode === 'night'}
          disabled={!unlocked}
          onClick={() => setMode('night')}
          className={segmentClass(mode === 'night')}
        >
          <MoonIcon />
          <span>{PATRIMOINE.mode.night}</span>
        </button>
        <button
          type="button"
          data-monument-toggle="day"
          aria-pressed={mode === 'day'}
          disabled={!unlocked}
          onClick={() => setMode('day')}
          className={segmentClass(mode === 'day')}
        >
          <SunIcon />
          <span>{PATRIMOINE.mode.day}</span>
        </button>
      </div>
      {unlocked ? null : (
        <p className="text-[12px] leading-relaxed text-vellum/65">{PATRIMOINE.mode.lockedHint}</p>
      )}
    </fieldset>
  );
}
