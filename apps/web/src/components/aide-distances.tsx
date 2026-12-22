import { useId, useState } from 'react';
import { TICKET } from '../content/tickets';

const DISTANCE_EXAMPLE_ROWS = [
  [4, 3, 2, 3],
  [3, 2, 1, 2],
  [2, 1, 0, 1],
  [3, 2, 1, 2],
] as const;

const DISTANCE_EXAMPLE_CELLS = DISTANCE_EXAMPLE_ROWS.flatMap((row, rowIndex) =>
  row.map((distance, colIndex) => ({ id: `${rowIndex}-${colIndex}`, distance })),
);

/** L'aide de déduction reste repliée par défaut pour laisser la grille visible sur mobile. */
export function AideDistances() {
  const [ouverte, setOuverte] = useState(false);
  const panneauId = useId();

  return (
    <aside aria-label={TICKET.distanceHelpAriaLabel} className="mb-3">
      <button
        type="button"
        aria-expanded={ouverte}
        aria-controls={panneauId}
        onClick={() => setOuverte((valeur) => !valeur)}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-sheet border border-brass/30 bg-brass/[0.06] px-3 py-2 text-left text-ink-soft transition-colors duration-150 hover:border-brass/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-vellum"
      >
        <span className="font-mono text-[11px] uppercase tracking-[0.16em]">
          {TICKET.distanceHelpTitle}
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`h-4 w-4 shrink-0 transition-transform duration-150 ${ouverte ? 'rotate-180' : ''}`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div
        id={panneauId}
        hidden={!ouverte}
        className="mt-2 rounded-sheet border border-brass/30 bg-brass/[0.06] p-3"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 text-sm leading-snug text-ink-soft">{TICKET.distanceHelpBody}</p>
          <figure
            aria-label={TICKET.distanceHelpExampleLabel}
            className="flex shrink-0 flex-col items-center gap-1 self-start sm:self-center"
          >
            <div aria-hidden="true" className="grid grid-cols-4 gap-1">
              {DISTANCE_EXAMPLE_CELLS.map((cell) => (
                <span
                  key={cell.id}
                  className={[
                    'flex h-6 w-6 items-center justify-center rounded-sheet border font-mono text-[11px]',
                    cell.distance === 0
                      ? 'border-brass bg-brass font-semibold text-cabinet'
                      : 'border-ink/15 bg-ink/[0.03] text-ink-soft',
                  ].join(' ')}
                >
                  {cell.distance}
                </span>
              ))}
            </div>
            <figcaption className="font-mono text-[11px] text-ink-soft">
              {TICKET.distanceHelpExampleCaption}
            </figcaption>
          </figure>
        </div>
      </div>
    </aside>
  );
}
