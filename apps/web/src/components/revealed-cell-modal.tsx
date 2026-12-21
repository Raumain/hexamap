import { type Category, revealAnimationClass } from '@hexamap/shared';
import { useId, useState } from 'react';
import { editionLabel } from '../content/rarete';
import { PANEL_CONTENT, type PanelKind, TICKET } from '../content/tickets';
import type { CardShareCard } from '../lib/card-share';
import { useRevealReducedMotion } from '../lib/reveal-feedback';
import type { TicketCell } from '../lib/tickets';
import { CardShareButton } from './card-share-button';
import { Card } from './ui/Card';
import { Sheet } from './ui/sheet';

type CardKind = 'CARD' | 'TREASURE' | 'TWIN';

interface RevealedCellModalProps {
  cell: TicketCell;
  onClose: () => void;
}

type CardPayload = NonNullable<TicketCell['card']>;

function isCardKind(kind: TicketCell['kind']): kind is CardKind {
  return kind === 'CARD' || kind === 'TREASURE' || kind === 'TWIN';
}

function isPanelKind(kind: TicketCell['kind']): kind is PanelKind {
  return kind === 'STATION' || kind === 'BELVEDERE' || kind === 'RENOVATION';
}

function shareableCategory(category: string): Category | null {
  if (
    category === 'REGION' ||
    category === 'DEPARTEMENT' ||
    category === 'COMMUNE' ||
    category === 'RUE'
  ) {
    return category;
  }
  return null;
}

function shareCardPayload(card: CardPayload, name: string): CardShareCard | null {
  const category = shareableCategory(card.category);
  if (category === null) return null;
  return {
    nom: name,
    category,
    refCode: card.refCode,
    rarity: card.rarity,
    score: card.score,
    blasonUrl: card.blasonUrl,
    ownerPseudo: null,
  };
}

function modalName(cell: TicketCell): string {
  if (isPanelKind(cell.kind)) return PANEL_CONTENT[cell.kind].label;
  if (isCardKind(cell.kind) && cell.card) {
    return cell.card.nom || cell.nom || TICKET.cellDialogCardFallback;
  }
  return cell.nom || TICKET.cellDialogCardFallback;
}

function PanelBody({ kind }: { kind: PanelKind }) {
  return (
    <>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="mt-5 h-6 w-6 text-brass"
      >
        <path d={PANEL_CONTENT[kind].icon} />
      </svg>
      <p className="mt-4 text-sm leading-relaxed text-vellum/80">
        {PANEL_CONTENT[kind].description}
      </p>
    </>
  );
}

function CardBody({
  card,
  name,
  animationClass,
}: {
  card: CardPayload;
  name: string;
  animationClass: string;
}) {
  const edition =
    card.category === 'REGION' || card.category === 'DEPARTEMENT'
      ? editionLabel(card.rarity)
      : null;
  return (
    <>
      <Card
        variant="detailed"
        type={card.category}
        rarity={card.rarity}
        name={name}
        score={card.score}
        refCode={card.refCode}
        blasonUrl={card.blasonUrl}
        blasonCredit={card.blasonCredit}
        className={`mx-auto mt-5 w-full max-w-[268px] ${animationClass}`.trim()}
      />
      {edition ? (
        <p className="mt-3 text-center font-mono text-xs uppercase tracking-[0.16em] text-brass">
          {edition}
        </p>
      ) : null}
      {card.blasonCredit ? (
        <p className="mt-3 break-words font-mono text-[11px] leading-relaxed text-vellum/60">
          {card.blasonCredit}
        </p>
      ) : null}
    </>
  );
}

function ModalActions({
  onClose,
  shareCard,
  shareNotice,
  onShareStatus,
}: {
  onClose: () => void;
  shareCard: CardShareCard | null;
  shareNotice: string;
  onShareStatus: (message: string) => void;
}) {
  return (
    <>
      <p role="status" aria-live="polite" className="mt-3 min-h-[1.25rem] text-xs text-brass">
        {shareNotice}
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
        {shareCard ? <CardShareButton card={shareCard} onStatus={onShareStatus} /> : null}
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-11 items-center justify-center rounded-sm border border-brass/40 px-4 py-2 font-mono text-xs uppercase tracking-[0.2em] text-vellum/80 transition-colors duration-150 hover:border-brass hover:text-vellum"
        >
          {TICKET.cellDialogClose}
        </button>
      </div>
    </>
  );
}

/**
 * Le détail d'une case déjà révélée. Purement local : tout ce qu'il affiche
 * était déjà dans la réponse du ticket, aucune requête n'est émise.
 */
export function RevealedCellModal({ cell, onClose }: RevealedCellModalProps) {
  const titleId = useId();
  const reducedMotion = useRevealReducedMotion();
  const [shareNotice, setShareNotice] = useState('');
  const { kind, card } = cell;
  const name = modalName(cell);
  const animationClass = revealAnimationClass(
    isCardKind(kind) && card ? card.rarity : null,
    reducedMotion,
  );
  const shareCard = isCardKind(kind) && card ? shareCardPayload(card, name) : null;

  return (
    <Sheet
      motion="fade"
      labelledBy={titleId}
      onClose={onClose}
      containerClassName="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-6"
      veilClassName="bg-cabinet/85"
      panelClassName="w-full max-w-sm"
      header={() => (
        <>
          <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-brass">
            {TICKET.cellDialogEyebrow}
          </p>
          <h2 id={titleId} className="mt-3 font-display text-xl text-vellum">
            {name}
          </h2>
        </>
      )}
    >
      {isPanelKind(kind) ? (
        <PanelBody kind={kind} />
      ) : isCardKind(kind) && card ? (
        <CardBody card={card} name={name} animationClass={animationClass} />
      ) : null}

      <ModalActions
        onClose={onClose}
        shareCard={shareCard}
        shareNotice={shareNotice}
        onShareStatus={setShareNotice}
      />
    </Sheet>
  );
}
