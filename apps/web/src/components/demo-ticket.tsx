import {
  DEMO_REVEALABLE_INDICES,
  DEMO_TICKET_GRID,
  type DemoCell,
  demoRevealedCards,
  RARITY_LABELS,
  revealDemoCells,
} from '@hexamap/shared';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { DEMO_TICKET } from '../content/welcome';
import { primaryButtonClass } from './ui/button-classes';
import { Card } from './ui/Card';

const SCRATCH_CELL_CLASS =
  'flex aspect-square min-h-11 min-w-11 items-center justify-center rounded-[2px] border border-brass/50 bg-cabinet-sunk font-mono text-sm text-brass transition-colors duration-150 hover:border-brass hover:bg-brass/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass';

const REVEALED_CELL_CLASS =
  'flex aspect-square min-h-11 min-w-11 flex-col items-center justify-center gap-1 rounded-[2px] border border-veil bg-cabinet-raised px-1 text-center disabled:cursor-default disabled:opacity-100';

const INERT_CELL_CLASS =
  'aspect-square min-h-11 min-w-11 rounded-[2px] border border-veil/50 bg-cabinet-sunk/30';

interface DemoTicketCellProps {
  cell: DemoCell;
  revealed: boolean;
  onReveal: (index: number) => void;
}

function DemoTicketCell({ cell, revealed, onReveal }: DemoTicketCellProps) {
  if (!cell.revealable) {
    return <div aria-hidden="true" className={INERT_CELL_CLASS} />;
  }

  if (!revealed) {
    return (
      <button
        type="button"
        onClick={() => onReveal(cell.index)}
        aria-label={DEMO_TICKET.cellLabel(cell.index)}
        className={SCRATCH_CELL_CLASS}
      >
        <span aria-hidden="true">◇</span>
      </button>
    );
  }

  if (cell.kind === 'STATION') {
    return (
      <button
        type="button"
        disabled
        aria-label={DEMO_TICKET.cellRevealedLabel(cell.index)}
        className={`${REVEALED_CELL_CLASS} text-brass`}
      >
        <span aria-hidden="true" className="font-mono text-[9px] uppercase tracking-[0.1em]">
          ⛽
        </span>
        <span className="font-mono text-[9px] leading-tight">{DEMO_TICKET.stationLabel}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled
      aria-label={DEMO_TICKET.cellRevealedLabel(cell.index)}
      className={`${REVEALED_CELL_CLASS} text-vellum`}
    >
      <span
        aria-hidden="true"
        className="font-mono text-[8px] uppercase tracking-[0.1em] text-brass/85"
      >
        {RARITY_LABELS[cell.card.rarity]}
      </span>
      <span aria-hidden="true" className="font-display text-[11px] leading-tight">
        {cell.card.name}
      </span>
    </button>
  );
}

/**
 * Le ticket d'essai public : une grille DOM de 4 × 4, déterministe et locale.
 * Aucun Canvas, aucune lecture serveur, aucun appel réseau.
 */
export function DemoTicket() {
  const [revealed, setRevealed] = useState<readonly number[]>([]);
  const [announcement, setAnnouncement] = useState('');

  const cards = demoRevealedCards(revealed);
  const stationRevealed = revealed.some((index) => {
    const cell = DEMO_TICKET_GRID[index];
    return cell?.revealable === true && cell.kind === 'STATION';
  });

  function handleReveal(index: number): void {
    const next = revealDemoCells(revealed, index);
    if (next === revealed) return;
    setRevealed(next);

    const cell = DEMO_TICKET_GRID[index];
    if (!cell?.revealable) return;
    setAnnouncement(
      next.length >= DEMO_REVEALABLE_INDICES.length
        ? DEMO_TICKET.completeAnnouncement
        : DEMO_TICKET.revealAnnouncement(cell),
    );
  }

  return (
    <section
      aria-labelledby="demo-ticket-title"
      className="gutter-safe mx-auto w-full max-w-6xl border-b border-veil/60 py-16 md:py-20"
    >
      <div className="grid gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-start">
        <div>
          <p className="salon-eyebrow">{DEMO_TICKET.eyebrow}</p>
          <h2
            id="demo-ticket-title"
            className="mt-3 font-display text-3xl font-semibold text-vellum md:text-4xl"
          >
            {DEMO_TICKET.title}
          </h2>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-vellum/65">
            {DEMO_TICKET.intro}
          </p>
          <p className="mt-3 max-w-xl font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-vellum/45">
            {DEMO_TICKET.networkNote}
          </p>
          <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.16em] text-brass/80">
            {DEMO_TICKET.progress(cards.length)}
          </p>
          <p aria-live="polite" className="mt-2 min-h-5 text-sm leading-relaxed text-brass">
            {announcement}
          </p>
          <div className="mt-6">
            <Link to="/decouverte" className={primaryButtonClass}>
              {DEMO_TICKET.cta}
            </Link>
          </div>
        </div>

        <div>
          <fieldset className="mx-auto m-0 max-w-md border-0 p-0">
            <legend className="sr-only">{DEMO_TICKET.gridLabel}</legend>
            <div className="grid grid-cols-4 gap-2">
              {DEMO_TICKET_GRID.map((cell) => (
                <DemoTicketCell
                  key={cell.index}
                  cell={cell}
                  revealed={revealed.includes(cell.index)}
                  onReveal={handleReveal}
                />
              ))}
            </div>
          </fieldset>

          <div className="mt-6">
            {cards.length === 0 ? (
              <p className="font-mono text-[11px] leading-relaxed text-vellum/55">
                {DEMO_TICKET.emptyHint}
              </p>
            ) : (
              <section aria-label={DEMO_TICKET.revealedCardsTitle}>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
                  {DEMO_TICKET.revealedCardsTitle}
                </p>
                <ul className="mt-3 grid gap-4 sm:grid-cols-3">
                  {cards.map((card) => (
                    <li key={card.refCode} className="flex flex-col gap-2">
                      <Card
                        type={card.category}
                        rarity={card.rarity}
                        name={card.name}
                        score={card.score}
                        refCode={card.refCode}
                        className="w-full"
                      />
                      <p className="font-mono text-[10px] leading-relaxed text-vellum/55">
                        {DEMO_TICKET.cardMeta(card)}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {stationRevealed ? (
            <p className="mt-4 font-mono text-[11px] leading-relaxed text-brass/85">
              {DEMO_TICKET.stationDetail}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
