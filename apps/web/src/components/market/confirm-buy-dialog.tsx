import { type RefObject, useEffect, useId, useRef } from 'react';
import { MARKET, pointsLabel, priceLabel } from '../../content/market';
import { categoryLabelOf } from '../../content/tickets';
import type { MarketListing } from '../../lib/market';
import { outlineButtonClass, primaryButtonClass } from '../ui/button-classes';
import { RarityBadge } from '../ui/rarity-badge';
import { Sheet } from '../ui/sheet';

interface ConfirmBuyDialogProps {
  open: boolean;
  listing: MarketListing | null;
  pending: boolean;
  error: string | null;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
}

/**
 * Confirmation d'achat du Comptoir.
 *
 * Le bouton « Acquérir » d'une annonce n'achète plus : il ouvre cette feuille.
 * Le focus initial va sur « Annuler », jamais sur l'achat, pour qu'un Entrée
 * réflexe ne débite pas le solde. Le focus revient au déclencheur à la fermeture
 * (la ref de la route, ou l'élément actif capturé à l'ouverture pour un appui
 * tactile qui ne focalise pas le bouton).
 */
export function ConfirmBuyDialog({
  open,
  listing,
  pending,
  error,
  triggerRef,
  onConfirm,
  onOpenChange,
}: ConfirmBuyDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const trigger = triggerRef?.current ?? active;

    cancelRef.current?.focus();

    return () => {
      if (trigger?.isConnected) {
        trigger.focus();
      }
    };
  }, [open, triggerRef]);

  if (!open || !listing) {
    return null;
  }

  const { card } = listing;

  return (
    <Sheet
      motion="rise-mobile"
      labelledBy={titleId}
      describedBy={descriptionId}
      onClose={() => onOpenChange(false)}
      containerClassName="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
      panelClassName="relative z-50 w-full max-w-md rounded-sheet border border-brass/30 bg-cabinet-raised p-5 shadow-lifted"
      header={() => (
        <h2 id={titleId} className="font-display text-lg text-vellum">
          {MARKET.buyConfirmTitle}
        </h2>
      )}
    >
      <div className="mt-4 border-y border-veil py-3">
        <p className="font-display text-base leading-tight text-vellum">{card.nom}</p>
        <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
          {categoryLabelOf(card.category)} · {card.refCode}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <RarityBadge rarity={card.rarity} />
          <span className="font-mono text-[11px] tabular-nums text-vellum/60">
            {MARKET.scoreLabel} · {pointsLabel(card.score)}
          </span>
        </div>
      </div>

      <dl className="mt-4 flex items-baseline justify-between gap-3">
        <dt className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
          {MARKET.priceLabel}
        </dt>
        <dd className="font-display text-lg tabular-nums text-brass">
          {priceLabel(listing.price)}
        </dd>
      </dl>

      <p id={descriptionId} className="mt-4 text-sm leading-relaxed text-vellum/70">
        {MARKET.buyConfirmWarning}
      </p>

      {error ? (
        <div role="alert" className="mt-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          ref={cancelRef}
          type="button"
          onClick={() => onOpenChange(false)}
          disabled={pending}
          className={outlineButtonClass}
        >
          {MARKET.buyConfirmCancel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={pending}
          aria-busy={pending || undefined}
          className={primaryButtonClass}
        >
          {pending ? MARKET.buying : MARKET.buyConfirmConfirm}
        </button>
      </div>
    </Sheet>
  );
}
