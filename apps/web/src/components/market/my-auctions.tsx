import { useQuery } from '@tanstack/react-query';
import {
  AUCTIONS,
  AUCTIONS_MINE,
  auctionBidCountLabel,
  CURRENCY,
  priceLabel,
} from '../../content/market';
import { categoryLabelOf } from '../../content/tickets';
import {
  type AuctionView,
  auctionErrorMessage,
  myAuctionsQueryOptions,
  useCancelAuctionMutation,
} from '../../lib/auctions';
import { outlineButtonClass } from '../ui/button-classes';
import { RarityBadge } from '../ui/rarity-badge';
import { StatusChip as AuctionStatusChip } from './auction-card';

const scoreFormatter = new Intl.NumberFormat('fr-FR');
const dateFormatter = new Intl.DateTimeFormat('fr-FR');

interface AuctionMineItemProps {
  auction: AuctionView;
  cancelPending?: boolean;
  onCancel?: () => void;
}

function AuctionMineItem({ auction, cancelPending = false, onCancel }: AuctionMineItemProps) {
  const price = auction.currentPrice ?? auction.startPrice;
  const priceRole =
    auction.currentPrice === null ? AUCTIONS_MINE.startPriceLabel : AUCTIONS_MINE.currentPriceLabel;
  const canCancel = onCancel !== undefined && auction.status === 'OPEN' && auction.bidCount === 0;
  return (
    <li className="flex min-w-0 flex-col rounded-sheet border border-veil bg-cabinet-raised p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="min-w-0 break-words font-display text-base leading-tight text-vellum">
            {auction.card.nom || auction.card.refCode}
          </h4>
          <p className="mt-1 break-words font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
            {categoryLabelOf(auction.card.category)} · {auction.card.refCode}
          </p>
          <div className="mt-2">
            <RarityBadge rarity={auction.card.rarity} />
          </div>
        </div>
        <AuctionStatusChip status={auction.status} />
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3 border-t border-veil pt-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
            {priceRole}
          </p>
          <p className="flex items-baseline gap-1.5">
            <span className="font-display text-lg tabular-nums text-brass">
              {scoreFormatter.format(price)}
            </span>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
              {CURRENCY.unit}
            </span>
          </p>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-vellum/60">
            {auctionBidCountLabel(auction.bidCount)} · {AUCTIONS_MINE.endLabel}{' '}
            {dateFormatter.format(new Date(auction.endsAt))}
          </p>
          {auction.myBid !== null ? (
            <p className="mt-1 font-mono text-[11px] tabular-nums text-brass">
              {AUCTIONS.yourBidLabel} · {priceLabel(auction.myBid)}
            </p>
          ) : null}
        </div>

        {canCancel ? (
          <button
            type="button"
            onClick={onCancel}
            disabled={cancelPending}
            aria-busy={cancelPending || undefined}
            className={outlineButtonClass}
          >
            {cancelPending ? AUCTIONS_MINE.cancelling : AUCTIONS_MINE.cancel}
          </button>
        ) : null}
      </div>
    </li>
  );
}

export function MyAuctions() {
  const myAuctionsQuery = useQuery(myAuctionsQueryOptions);
  const cancelMutation = useCancelAuctionMutation();

  if (myAuctionsQuery.isPending) {
    return <p className="text-sm text-vellum/70">{AUCTIONS_MINE.loading}</p>;
  }

  if (myAuctionsQuery.isError) {
    return (
      <div className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-6">
        <div role="alert" className="text-sm text-danger">
          {auctionErrorMessage(myAuctionsQuery.error)}
        </div>
        <button
          type="button"
          onClick={() => void myAuctionsQuery.refetch()}
          className={outlineButtonClass}
        >
          {AUCTIONS_MINE.retry}
        </button>
      </div>
    );
  }

  const data = myAuctionsQuery.data;

  if (!data.enabled) {
    return (
      <section className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-5 md:p-7">
        <h2 className="font-display text-lg font-semibold text-vellum">
          {AUCTIONS_MINE.sectionTitle}
        </h2>
        <p className="text-sm text-vellum/70">{AUCTIONS_MINE.disabled}</p>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-lg font-semibold text-vellum">
          {AUCTIONS_MINE.sectionTitle}
        </h2>
        <p className="font-mono text-[11px] tabular-nums text-vellum/60">
          {AUCTIONS_MINE.balanceLabel} · {priceLabel(data.balance)}
        </p>
      </div>

      {cancelMutation.error ? (
        <div role="alert" className="text-sm text-danger">
          {auctionErrorMessage(cancelMutation.error)}
        </div>
      ) : null}

      <div className="space-y-3">
        <h3 className="font-display text-base font-semibold text-vellum">
          {AUCTIONS_MINE.sellingTitle}
        </h3>
        {data.selling.length === 0 ? (
          <p className="text-sm text-vellum/70">{AUCTIONS_MINE.emptySelling}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.selling.map((auction) => (
              <AuctionMineItem
                key={auction.id}
                auction={auction}
                cancelPending={cancelMutation.isPending && cancelMutation.variables === auction.id}
                onCancel={() => {
                  cancelMutation.reset();
                  cancelMutation.mutate(auction.id);
                }}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-3">
        <h3 className="font-display text-base font-semibold text-vellum">
          {AUCTIONS_MINE.biddingTitle}
        </h3>
        {data.bidding.length === 0 ? (
          <p className="text-sm text-vellum/70">{AUCTIONS_MINE.emptyBidding}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.bidding.map((auction) => (
              <AuctionMineItem key={auction.id} auction={auction} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
