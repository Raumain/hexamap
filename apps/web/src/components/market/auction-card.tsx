import { nextMinimumBid } from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { type FormEvent, useEffect, useId, useState } from 'react';
import {
  AUCTION_STATUS_LABELS,
  AUCTIONS,
  auctionBidCountLabel,
  auctionBidInvalidLabel,
  priceLabel,
} from '../../content/market';
import { categoryLabelOf } from '../../content/tickets';
import {
  type AuctionView,
  auctionDetailQueryOptions,
  auctionErrorMessage,
} from '../../lib/auctions';
import { outlineButtonClass, primaryButtonClass } from '../ui/button-classes';
import { Card } from '../ui/Card';
import { PlayerName } from '../ui/player-name';
import { RarityBadge } from '../ui/rarity-badge';

const scoreFormatter = new Intl.NumberFormat('fr-FR');
const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

const fieldClass =
  'h-11 w-full rounded-sheet border border-veil bg-cabinet-sunk px-3 text-base text-vellum focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass';

/** Formate un temps restant en `HH:MM:SS` (avec jours au-delà de 24 h). */
function formatAuctionCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const clock = [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':');
  return days > 0 ? `${days} j ${clock}` : clock;
}

function useRemainingMs(endsAt: string, active: boolean): number {
  const target = new Date(endsAt).getTime();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const handle = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(handle);
  }, [active]);

  return Math.max(0, target - now);
}

const STATUS_CHIP_STYLES: Record<AuctionView['status'], string> = {
  OPEN: 'border-verdigris/50 text-verdigris-text',
  SOLD: 'border-brass/50 text-brass',
  CANCELLED: 'border-veil text-vellum/55',
  EXPIRED: 'border-veil text-vellum/55',
};

export function StatusChip({ status }: { status: AuctionView['status'] }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-sheet border px-2 py-0.5 font-mono text-[11px] uppercase tracking-[0.16em] ${STATUS_CHIP_STYLES[status]}`}
    >
      {AUCTION_STATUS_LABELS[status]}
    </span>
  );
}

function AuctionHeader({ auction, headingId }: { auction: AuctionView; headingId: string }) {
  return (
    <div className="flex min-w-0 gap-4">
      <Card
        type={auction.card.category}
        rarity={auction.card.rarity}
        name={auction.card.nom || auction.card.refCode}
        score={auction.card.score}
        refCode={auction.card.refCode}
        variant="compact"
        className="w-[108px] shrink-0 sm:w-[132px]"
      />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2
            id={headingId}
            className="min-w-0 break-words font-display text-base leading-tight text-vellum"
          >
            {auction.card.nom || auction.card.refCode}
          </h2>
          <StatusChip status={auction.status} />
        </div>
        <p className="mt-1 break-words font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
          {categoryLabelOf(auction.card.category)} · {auction.card.refCode}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <RarityBadge rarity={auction.card.rarity} />
          {auction.isSeller ? (
            <span className="inline-flex items-center rounded-full border border-brass/50 px-2 py-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-brass">
              {AUCTIONS.yourAuctionLabel}
            </span>
          ) : null}
        </div>
        <p className="mt-2 font-mono text-[11px] tabular-nums text-vellum/60">
          {AUCTIONS.scoreLabel} · {scoreFormatter.format(auction.card.score)}
        </p>
        <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1 font-mono text-[11px] text-vellum/60">
          <span>{AUCTIONS.sellerLabel} ·</span>
          <PlayerName pseudo={auction.seller.pseudo ?? AUCTIONS.sellerAnonymous} title={null} />
        </p>
      </div>
    </div>
  );
}

interface AuctionPriceBlockProps {
  auction: AuctionView;
  isOpen: boolean;
  expired: boolean;
  remainingMs: number;
}

function AuctionPriceBlock({ auction, isOpen, expired, remainingMs }: AuctionPriceBlockProps) {
  const displayedPrice = auction.currentPrice ?? auction.startPrice;
  const priceRoleLabel =
    auction.currentPrice === null ? AUCTIONS.startPriceLabel : AUCTIONS.currentPriceLabel;
  const myBidState = auction.isWinning ? AUCTIONS.winningLabel : AUCTIONS.outbidLabel;

  return (
    <div className="mt-4 flex flex-wrap items-end justify-between gap-x-3 gap-y-2 border-t border-veil pt-3">
      <div className="min-w-0">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
          {priceRoleLabel}
        </p>
        <p className="flex items-baseline gap-1.5">
          <span className="font-display text-lg tabular-nums text-brass">
            {scoreFormatter.format(displayedPrice)}
          </span>
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
            écus
          </span>
        </p>
        <p className="mt-1 font-mono text-[11px] tabular-nums text-vellum/60">
          {auctionBidCountLabel(auction.bidCount)}
          {auction.currentBidderPseudo
            ? ` · ${AUCTIONS.currentBidderLabel} ${auction.currentBidderPseudo}`
            : ''}
        </p>
      </div>

      <div className="min-w-0 text-right">
        {isOpen ? (
          <p className="font-mono text-[11px] tabular-nums text-vellum/70">
            {expired ? (
              AUCTIONS.endingLabel
            ) : (
              <>
                {AUCTIONS.endsInLabel}{' '}
                <time dateTime={auction.endsAt}>{formatAuctionCountdown(remainingMs)}</time>
              </>
            )}
          </p>
        ) : (
          <p className="font-mono text-[11px] text-vellum/55">{AUCTIONS.endedLabel}</p>
        )}
        {auction.myBid !== null ? (
          <p className="mt-1 font-mono text-[11px] tabular-nums text-brass">
            {AUCTIONS.yourBidLabel} · {priceLabel(auction.myBid)} · {myBidState}
          </p>
        ) : null}
      </div>
    </div>
  );
}

interface AuctionBidFormProps {
  formId: string;
  inputId: string;
  errorId: string;
  minimum: number;
  amount: string;
  errorMessage: string | null;
  bidPending: boolean;
  onAmountChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

function AuctionBidForm({
  formId,
  inputId,
  errorId,
  minimum,
  amount,
  errorMessage,
  bidPending,
  onAmountChange,
  onSubmit,
}: AuctionBidFormProps) {
  return (
    <form id={formId} onSubmit={onSubmit} noValidate className="mt-3 space-y-2">
      <div className="space-y-1.5">
        <label
          htmlFor={inputId}
          className="block font-mono text-xs uppercase tracking-[0.18em] text-vellum/60"
        >
          {AUCTIONS.bidAmountLabel}
        </label>
        <p className="font-mono text-[11px] tabular-nums text-vellum/60">
          {AUCTIONS.minimumBidLabel} · {priceLabel(minimum)}
        </p>
        <input
          id={inputId}
          type="number"
          min={minimum}
          max={1_000_000}
          step={1}
          inputMode="numeric"
          placeholder={AUCTIONS.bidAmountPlaceholder}
          value={amount}
          aria-invalid={errorMessage ? true : undefined}
          aria-errormessage={errorMessage ? errorId : undefined}
          aria-describedby={errorMessage ? errorId : undefined}
          onChange={(event) => onAmountChange(event.target.value)}
          className={`${fieldClass} ${errorMessage ? 'border-danger' : ''}`}
        />
      </div>
      {errorMessage ? (
        <p id={errorId} role="alert" className="text-sm text-danger">
          {errorMessage}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={bidPending}
        aria-busy={bidPending || undefined}
        className={primaryButtonClass}
      >
        {bidPending ? AUCTIONS.bidding : AUCTIONS.bidSubmit}
      </button>
    </form>
  );
}

function AuctionHistory({ auctionId, historyId }: { auctionId: string; historyId: string }) {
  const detailQuery = useQuery({
    ...auctionDetailQueryOptions(auctionId),
    enabled: true,
  });

  return (
    <div id={historyId} className="mt-3 border-t border-veil pt-3">
      <h3 className="font-mono text-[11px] uppercase tracking-[0.18em] text-vellum/60">
        {AUCTIONS.historyTitle}
      </h3>
      {detailQuery.isPending ? (
        <p className="mt-2 text-sm text-vellum/70">{AUCTIONS.historyLoading}</p>
      ) : null}
      {detailQuery.isError ? (
        <div className="mt-2 space-y-2">
          <p role="alert" className="text-sm text-danger">
            {auctionErrorMessage(detailQuery.error)}
          </p>
          <button
            type="button"
            onClick={() => void detailQuery.refetch()}
            className={outlineButtonClass}
          >
            {AUCTIONS.retry}
          </button>
        </div>
      ) : null}
      {detailQuery.isSuccess && detailQuery.data.bids.length === 0 ? (
        <p className="mt-2 text-sm text-vellum/70">{AUCTIONS.historyEmpty}</p>
      ) : null}
      {detailQuery.isSuccess && detailQuery.data.bids.length > 0 ? (
        <ul className="mt-2 space-y-1">
          {detailQuery.data.bids.map((bid) => (
            <li
              key={bid.id}
              className="flex flex-wrap items-baseline justify-between gap-x-2 font-mono text-[11px] text-vellum/70"
            >
              <span className="min-w-0 break-words">
                {bid.bidderPseudo ?? AUCTIONS.sellerAnonymous}
                {bid.isViewer ? ` (${AUCTIONS.historyViewer})` : ''}
              </span>
              <span className="tabular-nums text-brass">{priceLabel(bid.amount)}</span>
              <span className="tabular-nums text-vellum/55">
                {dateFormatter.format(new Date(bid.createdAt))}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

interface AuctionCardProps {
  auction: AuctionView;
  bidPending?: boolean;
  bidError?: unknown;
  onBid?: (amount: number) => void;
}

export function AuctionCard({
  auction,
  bidPending = false,
  bidError = null,
  onBid,
}: AuctionCardProps) {
  const headingId = useId();
  const formId = useId();
  const inputId = useId();
  const errorId = useId();
  const historyId = useId();

  const isOpen = auction.status === 'OPEN';
  const remainingMs = useRemainingMs(auction.endsAt, isOpen);
  const expired = isOpen && remainingMs <= 0;
  const minimum = nextMinimumBid(auction.startPrice, auction.currentPrice, auction.minIncrement);
  const canBid = onBid !== undefined && !auction.isSeller && isOpen && !expired;

  const [formOpen, setFormOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  function openForm(): void {
    setAmount(String(minimum));
    setLocalError(null);
    setFormOpen(true);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const parsed = amount.trim() === '' ? Number.NaN : Number(amount);
    if (!Number.isInteger(parsed) || parsed < minimum || parsed > 1_000_000) {
      setLocalError(auctionBidInvalidLabel(minimum));
      return;
    }
    setLocalError(null);
    onBid?.(parsed);
  }

  const errorMessage = localError ?? (bidError ? auctionErrorMessage(bidError) : null);

  return (
    <li
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col rounded-sheet border border-veil bg-cabinet-raised p-4 transition-colors duration-150 hover:border-brass/40"
    >
      <AuctionHeader auction={auction} headingId={headingId} />
      <AuctionPriceBlock
        auction={auction}
        isOpen={isOpen}
        expired={expired}
        remainingMs={remainingMs}
      />

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-veil pt-3">
        {canBid ? (
          <button
            type="button"
            onClick={() => (formOpen ? setFormOpen(false) : openForm())}
            aria-expanded={formOpen}
            aria-controls={formId}
            className={formOpen ? outlineButtonClass : primaryButtonClass}
          >
            {formOpen ? AUCTIONS.bidClose : AUCTIONS.bidSubmit}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setShowHistory((current) => !current)}
          aria-expanded={showHistory}
          aria-controls={historyId}
          className={outlineButtonClass}
        >
          {AUCTIONS.historyToggle} ({auction.bidCount})
        </button>
      </div>

      {canBid && formOpen ? (
        <AuctionBidForm
          formId={formId}
          inputId={inputId}
          errorId={errorId}
          minimum={minimum}
          amount={amount}
          errorMessage={errorMessage}
          bidPending={bidPending}
          onAmountChange={setAmount}
          onSubmit={onSubmit}
        />
      ) : null}

      {bidError && !localError && !formOpen ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {auctionErrorMessage(bidError)}
        </p>
      ) : null}

      {showHistory ? <AuctionHistory auctionId={auction.id} historyId={historyId} /> : null}
    </li>
  );
}
