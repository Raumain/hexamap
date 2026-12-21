import type { Category, Rarity } from '@hexamap/shared';
import { CATEGORY, RARITY, RARITY_LABELS } from '@hexamap/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate } from '@tanstack/react-router';
import { type KeyboardEvent, useCallback, useRef, useState } from 'react';
import { AuctionCard } from '../components/market/auction-card';
import { CreateAuctionForm } from '../components/market/auction-form';
import { ConfirmBuyDialog } from '../components/market/confirm-buy-dialog';
import { MyAuctions } from '../components/market/my-auctions';
import { MyListings, SellForm } from '../components/market/sell-form';
import { SecretRevealModal } from '../components/secrets/secret-reveal-modal';
import { Card } from '../components/ui/Card';
import { CardLink, cardLinkLabel } from '../components/ui/card-link';
import { PlayerName } from '../components/ui/player-name';
import { RarityBadge } from '../components/ui/rarity-badge';
import { RoomHeader } from '../components/ui/room-rules';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import {
  AUCTIONS,
  auctionsCountLabel,
  CURRENCY,
  listingsCountLabel,
  MARKET,
} from '../content/market';
import { CATEGORY_LABELS, categoryLabelOf } from '../content/tickets';
import { WISHLIST_ROOM } from '../content/wishlist';
import { accountProfileQueryKey } from '../lib/account';
import {
  type AuctionFilters,
  auctionErrorMessage,
  auctionsListQueryOptions,
  usePlaceBidMutation,
} from '../lib/auctions';
import { collectionQueryKey } from '../lib/collection';
import type { MarketFilters, MarketListing } from '../lib/market';
import {
  buyListing,
  marketErrorMessage,
  marketListingsQueryKey,
  marketListingsQueryOptions,
  myListingsQueryKey,
} from '../lib/market';
import { secretsQueryKey, type UnlockedSecret } from '../lib/secrets';
import { sessionQueryKey, useSessionState } from '../lib/session';
import { tableauxListQueryKey } from '../lib/tableaux';
import { collectionStatsQueryKey } from '../lib/tickets';
import { isWished, wishlistQueryOptions } from '../lib/wishlist';

const scoreFormatter = new Intl.NumberFormat('fr-FR');

const selectClass =
  'min-h-11 rounded-[2px] border border-veil bg-cabinet-sunk px-3 text-base text-vellum focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass';

const outlineButtonClass =
  'inline-flex min-h-11 items-center justify-center rounded-[2px] border border-brass/50 px-3 font-mono text-xs uppercase tracking-[0.14em] text-brass transition-colors duration-150 hover:border-brass hover:text-brass-pale disabled:cursor-not-allowed disabled:opacity-40';

const buyButtonClass =
  'inline-flex min-h-11 touch-manipulation items-center justify-center rounded-[2px] border border-brass bg-brass px-4 font-mono text-xs uppercase tracking-[0.16em] text-cabinet transition-colors duration-150 hover:bg-brass-pale disabled:cursor-not-allowed disabled:opacity-60';

const MARKET_TABS = ['listings', 'auctions', 'mine'] as const;
type MarketTab = (typeof MARKET_TABS)[number];

type MarketSearch = { tab?: MarketTab };

export const Route = createFileRoute('/market/')({
  validateSearch: (search: Record<string, unknown>): MarketSearch => {
    const tab = search.tab;
    if (tab === 'listings' || tab === 'auctions' || tab === 'mine') return { tab };
    return {};
  },
  component: MarketPage,
});

function MarketPage() {
  const session = useSessionState();

  if (session.status === 'loading') {
    return <p className="text-sm text-vellum/70">{MARKET.loadingSession}</p>;
  }

  if (session.status === 'unavailable') {
    return <SessionUnavailable onRetry={session.retry} />;
  }

  if (session.status === 'anonymous') {
    return <Navigate to="/login" />;
  }

  return (
    <section>
      <RoomHeader
        room="market"
        eyebrow="SALLE IV · LE COMPTOIR"
        title={MARKET.title}
        subtitle={MARKET.subtitle}
      >
        <Link
          to="/market"
          search={{ tab: 'mine' }}
          className="mt-5 inline-flex min-h-11 items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:text-brass-pale"
        >
          {MARKET.manageMine}
          <span aria-hidden="true">→</span>
        </Link>
      </RoomHeader>
      <div className="mt-8">
        <MarketBody userId={session.user.id} />
      </div>
    </section>
  );
}

const tabBaseClass =
  'inline-flex min-h-11 items-center rounded-[2px] px-4 font-mono text-xs uppercase tracking-[0.16em] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass';

function tabStateClass(active: boolean): string {
  return active ? 'bg-brass text-cabinet' : 'text-vellum/65 hover:text-brass';
}

function marketTabLabel(tab: MarketTab): string {
  switch (tab) {
    case 'listings':
      return AUCTIONS.tabListings;
    case 'auctions':
      return AUCTIONS.tabAuctions;
    case 'mine':
      return AUCTIONS.tabMine;
  }
}

function nextTabFor(key: string, current: MarketTab): MarketTab | null {
  const index = MARKET_TABS.indexOf(current);
  switch (key) {
    case 'ArrowRight':
      return MARKET_TABS[(index + 1) % MARKET_TABS.length] ?? current;
    case 'ArrowLeft':
      return MARKET_TABS[(index - 1 + MARKET_TABS.length) % MARKET_TABS.length] ?? current;
    case 'Home':
      return 'listings';
    case 'End':
      return 'mine';
    default:
      return null;
  }
}

export function MarketBody({ userId }: { userId: string }) {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const tab: MarketTab = search.tab ?? 'listings';
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function selectTab(next: MarketTab): void {
    void navigate({
      to: '/market',
      search: next === 'listings' ? {} : { tab: next },
      replace: true,
    });
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    const next = nextTabFor(event.key, tab);
    if (!next) return;
    event.preventDefault();
    selectTab(next);
    const index = MARKET_TABS.indexOf(next);
    tabRefs.current[index]?.focus();
  }

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label={AUCTIONS.tabsLabel}
        className="flex flex-wrap gap-2 border-b border-veil pb-3"
      >
        {MARKET_TABS.map((entry, index) => {
          const active = tab === entry;
          return (
            <button
              key={entry}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              id={`market-tab-${entry}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`market-panel-${entry}`}
              tabIndex={active ? 0 : -1}
              onClick={() => selectTab(entry)}
              onKeyDown={onTabKeyDown}
              className={`${tabBaseClass} ${tabStateClass(active)}`}
            >
              {marketTabLabel(entry)}
            </button>
          );
        })}
      </div>

      {tab === 'listings' ? (
        <div role="tabpanel" id="market-panel-listings" aria-labelledby="market-tab-listings">
          <ListingsPanel userId={userId} />
        </div>
      ) : tab === 'auctions' ? (
        <div role="tabpanel" id="market-panel-auctions" aria-labelledby="market-tab-auctions">
          <AuctionsPanel />
        </div>
      ) : (
        <div role="tabpanel" id="market-panel-mine" aria-labelledby="market-tab-mine">
          <div className="space-y-10">
            <SellForm />
            <MyListings />
            <CreateAuctionForm />
            <MyAuctions />
          </div>
        </div>
      )}
    </div>
  );
}

function AuctionsPanel() {
  const [category, setCategory] = useState<Category | ''>('');
  const [rarity, setRarity] = useState<Rarity | ''>('');
  const [offset, setOffset] = useState(0);
  const limit = 20;

  const filters: AuctionFilters = {
    category: category === '' ? undefined : category,
    rarity: rarity === '' ? undefined : rarity,
    limit,
    offset,
  };

  const auctionsQuery = useQuery(auctionsListQueryOptions(filters));
  const bidMutation = usePlaceBidMutation();

  if (auctionsQuery.isPending) {
    return <p className="text-sm text-vellum/70">{AUCTIONS.loading}</p>;
  }

  if (auctionsQuery.isError) {
    return (
      <div className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-6">
        <div role="alert" className="text-sm text-danger">
          {auctionErrorMessage(auctionsQuery.error)}
        </div>
        <button
          type="button"
          onClick={() => void auctionsQuery.refetch()}
          className={outlineButtonClass}
        >
          {AUCTIONS.retry}
        </button>
      </div>
    );
  }

  if (!auctionsQuery.data.enabled) {
    return (
      <div className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-6 text-center">
        <p className="font-display text-lg italic text-vellum/70">{AUCTIONS.disabledTitle}</p>
        <p className="text-sm text-vellum/60">{AUCTIONS.disabledDescription}</p>
      </div>
    );
  }

  const auctions = auctionsQuery.data.auctions;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-y border-veil py-3">
        <div className="flex flex-wrap items-end gap-4">
          <FilterSelect
            id="auction-category"
            label={`${AUCTIONS.tabAuctions} · ${MARKET.categoryLabel}`}
            value={category}
            onChange={(value) => {
              setCategory(CATEGORY.find((item) => item === value) ?? '');
              setOffset(0);
            }}
            options={CATEGORY.map((item) => ({ value: item, label: CATEGORY_LABELS[item] }))}
          />
          <FilterSelect
            id="auction-rarity"
            label={MARKET.rarityLabel}
            value={rarity}
            onChange={(value) => {
              setRarity(RARITY.find((item) => item === value) ?? '');
              setOffset(0);
            }}
            options={RARITY.map((item) => ({ value: item, label: RARITY_LABELS[item] }))}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <p className="font-mono text-[11px] text-vellum/60">
            {auctionsCountLabel(auctions.length, auctions.length >= limit)}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => setOffset((current) => Math.max(0, current - limit))}
              className={outlineButtonClass}
            >
              {MARKET.previous}
            </button>
            <button
              type="button"
              disabled={auctions.length < limit}
              onClick={() => setOffset((current) => current + limit)}
              className={outlineButtonClass}
            >
              {MARKET.next}
            </button>
          </div>
        </div>
      </div>

      {auctions.length === 0 ? (
        <div className="border-y border-veil px-4 py-16 text-center">
          <p className="font-display text-lg italic text-vellum/60">{AUCTIONS.emptyTitle}</p>
          <p className="mt-2 font-display text-base italic text-vellum/60">
            {AUCTIONS.emptyDescription}
          </p>
          <Link
            to="/market"
            search={{ tab: 'mine' }}
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-[2px] border border-brass/50 px-4 font-mono text-xs uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:border-brass hover:text-brass-pale"
          >
            {AUCTIONS.manageMine}
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3">
          {auctions.map((auction) => (
            <AuctionCard
              key={auction.id}
              auction={auction}
              bidPending={bidMutation.isPending && bidMutation.variables?.id === auction.id}
              bidError={
                bidMutation.error && bidMutation.variables?.id === auction.id
                  ? bidMutation.error
                  : null
              }
              onBid={(amount) => {
                bidMutation.reset();
                bidMutation.mutate({ id: auction.id, amount });
              }}
            />
          ))}
        </ul>
      )}

      <Link
        to="/market"
        search={{ tab: 'mine' }}
        className="inline-flex min-h-11 items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:text-brass-pale"
      >
        {AUCTIONS.manageMine}
        <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}

function ListingsPanel({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const [category, setCategory] = useState<Category | ''>('');
  const [rarity, setRarity] = useState<Rarity | ''>('');
  const [offset, setOffset] = useState(0);
  const [buyTarget, setBuyTarget] = useState<MarketListing | null>(null);
  const [revealedSecrets, setRevealedSecrets] = useState<UnlockedSecret[]>([]);
  const buyTriggerRef = useRef<HTMLButtonElement | null>(null);
  const limit = 20;

  const filters: MarketFilters = {
    category: category === '' ? undefined : category,
    rarity: rarity === '' ? undefined : rarity,
    limit,
    offset,
  };

  const listingsQuery = useQuery(marketListingsQueryOptions(filters));
  const wishlistQuery = useQuery(wishlistQueryOptions());

  const buyMutation = useMutation({
    mutationFn: buyListing,
    onSuccess: (data) => {
      setBuyTarget(null);
      // Un achat peut compléter le Cadastre : la réponse porte alors les
      // secrets acquis, révélés comme après une planche.
      if (data.unlocked.length > 0) {
        setRevealedSecrets(data.unlocked);
      }
      void queryClient.invalidateQueries({ queryKey: marketListingsQueryKey });
      void queryClient.invalidateQueries({ queryKey: myListingsQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionStatsQueryKey });
      void queryClient.invalidateQueries({ queryKey: tableauxListQueryKey });
      void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
      // Un déblocage change la liste des secrets et le titre disponible.
      void queryClient.invalidateQueries({ queryKey: secretsQueryKey });
      void queryClient.invalidateQueries({ queryKey: accountProfileQueryKey });
    },
  });

  const handleBuyOpenChange = useCallback((next: boolean) => {
    if (!next) {
      setBuyTarget(null);
    }
  }, []);

  if (listingsQuery.isPending) {
    return <p className="text-sm text-vellum/70">{MARKET.loading}</p>;
  }

  if (listingsQuery.isError) {
    return (
      <div className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-6">
        <div role="alert" className="text-sm text-danger">
          {marketErrorMessage(listingsQuery.error)}
        </div>
        <button
          type="button"
          onClick={() => void listingsQuery.refetch()}
          className={outlineButtonClass}
        >
          {MARKET.retry}
        </button>
      </div>
    );
  }

  const items = listingsQuery.data?.items ?? [];
  const total = listingsQuery.data?.total ?? 0;

  if (items.length === 0) {
    return (
      <div className="border-y border-veil px-4 py-16 text-center">
        <p className="font-display text-lg italic text-vellum/60">{MARKET.emptyTitle}</p>
        <p className="mt-2 font-display text-base italic text-vellum/60">
          {MARKET.emptyDescription}
        </p>
        <Link
          to="/market"
          search={{ tab: 'mine' }}
          className="mt-6 inline-flex min-h-11 items-center justify-center rounded-[2px] border border-brass/50 px-4 font-mono text-xs uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:border-brass hover:text-brass-pale"
        >
          {MARKET.manageMine}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-y border-veil py-3">
        <div className="flex flex-wrap items-end gap-4">
          <FilterSelect
            id="category"
            label={MARKET.categoryLabel}
            value={category}
            onChange={(value) => {
              setCategory(CATEGORY.find((item) => item === value) ?? '');
              setOffset(0);
            }}
            options={CATEGORY.map((item) => ({ value: item, label: CATEGORY_LABELS[item] }))}
          />
          <FilterSelect
            id="rarity"
            label={MARKET.rarityLabel}
            value={rarity}
            onChange={(value) => {
              setRarity(RARITY.find((item) => item === value) ?? '');
              setOffset(0);
            }}
            options={RARITY.map((item) => ({ value: item, label: RARITY_LABELS[item] }))}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <p className="font-mono text-[11px] text-vellum/60">
            {listingsCountLabel(items.length, total)}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => setOffset((current) => Math.max(0, current - limit))}
              className={outlineButtonClass}
            >
              {MARKET.previous}
            </button>
            <span className="font-mono text-[11px] tabular-nums text-vellum/60">
              {offset + 1}–{Math.min(offset + limit, total)} / {total}
            </span>
            <button
              type="button"
              disabled={offset + limit >= total}
              onClick={() => setOffset((current) => current + limit)}
              className={outlineButtonClass}
            >
              {MARKET.next}
            </button>
          </div>
        </div>
      </div>

      {buyMutation.error && buyTarget === null ? (
        <div role="alert" className="text-sm text-danger">
          {marketErrorMessage(buyMutation.error)}
        </div>
      ) : null}

      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {items.map((listing) => (
          <ListingCard
            key={listing.id}
            listing={listing}
            isOwn={listing.seller.id === userId}
            wished={isWished(
              wishlistQuery.data?.items,
              listing.card.category,
              listing.card.refCode,
            )}
            buyPending={buyMutation.isPending && buyMutation.variables === listing.id}
            onBuy={(trigger) => {
              buyMutation.reset();
              buyTriggerRef.current = trigger;
              setBuyTarget(listing);
            }}
          />
        ))}
      </ul>

      <ConfirmBuyDialog
        open={buyTarget !== null}
        listing={buyTarget}
        pending={buyMutation.isPending}
        error={buyMutation.error ? marketErrorMessage(buyMutation.error) : null}
        triggerRef={buyTriggerRef}
        onConfirm={() => {
          if (buyTarget !== null) {
            buyMutation.mutate(buyTarget.id);
          }
        }}
        onOpenChange={handleBuyOpenChange}
      />

      {revealedSecrets.length > 0 ? (
        <SecretRevealModal secrets={revealedSecrets} onClose={() => setRevealedSecrets([])} />
      ) : null}
    </div>
  );
}

interface FilterSelectProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
}

function FilterSelect({ id, label, value, onChange, options }: FilterSelectProps) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="font-mono text-xs uppercase tracking-[0.18em] text-vellum/60">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={selectClass}
      >
        <option value="">{MARKET.allValues}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface ListingCardProps {
  listing: MarketListing;
  isOwn: boolean;
  wished: boolean;
  buyPending: boolean;
  onBuy: (trigger: HTMLButtonElement) => void;
}

function ListingCard({ listing, isOwn, wished, buyPending, onBuy }: ListingCardProps) {
  return (
    <li className="group flex flex-col rounded-sheet border border-veil bg-cabinet-raised p-4 transition-colors duration-150 hover:border-brass/40">
      <div className="flex gap-4">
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
          <h2 className="font-display text-lg leading-tight text-vellum">{listing.card.nom}</h2>
          <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
            {categoryLabelOf(listing.card.category)} · {listing.card.refCode}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <RarityBadge rarity={listing.card.rarity} />
            {wished ? (
              <span className="inline-flex items-center rounded-full border border-brass/50 px-2 py-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-brass">
                {WISHLIST_ROOM.marketBadge}
              </span>
            ) : null}
          </div>
          <p className="mt-2 font-mono text-[11px] tabular-nums text-vellum/60">
            {MARKET.scoreLabel} · {scoreFormatter.format(listing.card.score)}
          </p>
          <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1 font-mono text-[11px] text-vellum/60">
            <span>{MARKET.sellerLabel} ·</span>
            <PlayerName
              pseudo={listing.seller.pseudo ?? MARKET.sellerAnonymous}
              title={listing.seller.title}
            />
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-x-3 gap-y-2 border-t border-veil pt-3">
        <p className="flex items-baseline gap-1.5">
          <span className="font-display text-2xl tabular-nums text-brass">
            {scoreFormatter.format(listing.price)}
          </span>
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
            {CURRENCY.unit}
          </span>
        </p>

        {isOwn ? (
          <div className="flex flex-col items-end gap-1 text-right">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
              {MARKET.ownListing}
            </span>
            <Link
              to="/market"
              search={{ tab: 'mine' }}
              className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.14em] text-brass transition-colors duration-150 hover:text-brass-pale"
            >
              {MARKET.manageMine}
            </Link>
          </div>
        ) : (
          <button
            type="button"
            onClick={(event) => onBuy(event.currentTarget)}
            disabled={buyPending}
            aria-busy={buyPending || undefined}
            aria-label={`${MARKET.buy} ${listing.card.nom}`}
            className={buyButtonClass}
          >
            {buyPending ? MARKET.buying : MARKET.buy}
          </button>
        )}
      </div>
    </li>
  );
}
