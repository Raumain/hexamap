import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CURRENCY, LISTING_STATUS_LABELS, MARKET_MINE } from '../../content/market';
import { categoryLabelOf } from '../../content/tickets';
import { collectionQueryKey } from '../../lib/collection';
import {
  cancelListing,
  type MarketListing,
  marketErrorMessage,
  marketListingsQueryKey,
  myListingsQueryKey,
  myListingsQueryOptions,
} from '../../lib/market';
import { collectionStatsQueryKey } from '../../lib/tickets';
import { outlineButtonClass } from '../ui/button-classes';
import { Card } from '../ui/Card';
import { CardLink, cardLinkLabel } from '../ui/card-link';
import { RarityBadge } from '../ui/rarity-badge';

const scoreFormatter = new Intl.NumberFormat('fr-FR');
const dateFormatter = new Intl.DateTimeFormat('fr-FR');

const STATUS_CHIP_STYLES: Record<MarketListing['status'], string> = {
  OPEN: 'border-verdigris/50 text-verdigris-text',
  SOLD: 'border-brass/50 text-brass',
  CANCELLED: 'border-veil text-vellum/55',
};

export function MyListings() {
  const queryClient = useQueryClient();
  const myListingsQuery = useQuery(myListingsQueryOptions);

  const cancelMutation = useMutation({
    mutationFn: cancelListing,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: myListingsQueryKey });
      void queryClient.invalidateQueries({ queryKey: marketListingsQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionStatsQueryKey });
    },
  });

  if (myListingsQuery.isPending) {
    return <p className="text-sm text-vellum/70">{MARKET_MINE.loading}</p>;
  }

  if (myListingsQuery.isError) {
    return (
      <div className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-6">
        <div role="alert" className="text-sm text-danger">
          {marketErrorMessage(myListingsQuery.error)}
        </div>
        <button
          type="button"
          onClick={() => void myListingsQuery.refetch()}
          className={outlineButtonClass}
        >
          {MARKET_MINE.retry}
        </button>
      </div>
    );
  }

  const items = myListingsQuery.data?.items ?? [];

  if (items.length === 0) {
    return (
      <div className="border-y border-veil px-4 py-16 text-center">
        <p className="font-display text-base italic text-vellum/60">{MARKET_MINE.emptyTitle}</p>
        <p className="mt-2 font-display text-sm italic text-vellum/60">
          {MARKET_MINE.emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <h2 className="font-display text-lg font-semibold text-vellum">
        {MARKET_MINE.listingsTitle}
      </h2>

      {cancelMutation.error ? (
        <div role="alert" className="text-sm text-danger">
          {marketErrorMessage(cancelMutation.error)}
        </div>
      ) : null}

      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((listing) => (
          <MyListingCard
            key={listing.id}
            listing={listing}
            cancelPending={cancelMutation.isPending && cancelMutation.variables === listing.id}
            onCancel={() => cancelMutation.mutate(listing.id)}
          />
        ))}
      </ul>
    </section>
  );
}

interface MyListingCardProps {
  listing: MarketListing;
  cancelPending: boolean;
  onCancel: () => void;
}

function MyListingCard({ listing, cancelPending, onCancel }: MyListingCardProps) {
  return (
    <li className="group flex flex-col rounded-sheet border border-veil bg-cabinet-raised p-4 transition-colors duration-150 hover:border-brass/40">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 gap-4">
          <CardLink
            cardId={listing.card.id}
            label={cardLinkLabel(listing.card.nom)}
            className="w-[132px] shrink-0"
          >
            <Card
              type={listing.card.category}
              rarity={listing.card.rarity}
              name={listing.card.nom}
              score={listing.card.score}
              refCode={listing.card.refCode}
              blasonUrl={listing.card.blasonUrl}
              blasonCredit={listing.card.blasonCredit}
              variant="compact"
              badge={listing.card.badge}
              className="w-[132px] shrink-0"
            />
          </CardLink>

          <div className="min-w-0 flex-1">
            <h3 className="font-display text-base leading-tight text-vellum">{listing.card.nom}</h3>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
              {categoryLabelOf(listing.card.category)} · {listing.card.refCode}
            </p>
            <div className="mt-2">
              <RarityBadge rarity={listing.card.rarity} />
            </div>
            <p className="mt-2 font-mono text-[11px] tabular-nums text-vellum/60">
              {MARKET_MINE.scoreLabel} · {scoreFormatter.format(listing.card.score)}
            </p>
          </div>
        </div>

        <StatusChip status={listing.status} />
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-veil pt-3">
        <div className="flex items-baseline gap-2">
          <span className="font-display text-lg tabular-nums text-brass">
            {scoreFormatter.format(listing.price)}
          </span>
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
            {CURRENCY.unit}
          </span>
          <span className="font-mono text-[11px] tabular-nums text-vellum/55">
            {dateFormatter.format(new Date(listing.createdAt))}
          </span>
        </div>

        {listing.status === 'OPEN' ? (
          <button
            type="button"
            onClick={onCancel}
            disabled={cancelPending}
            aria-busy={cancelPending || undefined}
            className={outlineButtonClass}
          >
            {MARKET_MINE.cancel}
          </button>
        ) : null}
      </div>
    </li>
  );
}

function StatusChip({ status }: { status: MarketListing['status'] }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-[2px] border px-2 py-0.5 font-mono text-[11px] uppercase tracking-[0.16em] ${STATUS_CHIP_STYLES[status]}`}
    >
      {LISTING_STATUS_LABELS[status]}
    </span>
  );
}
