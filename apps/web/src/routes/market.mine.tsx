import { requiresTableauWarning } from '@hexamap/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate } from '@tanstack/react-router';
import { type FormEvent, useMemo, useState } from 'react';
import { CardPicker } from '../components/card-picker';
import { StatusChip as AuctionStatusChip } from '../components/market/auction-card';
import { Card } from '../components/ui/Card';
import { CardLink, cardLinkLabel } from '../components/ui/card-link';
import { RarityBadge } from '../components/ui/rarity-badge';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import {
  TableauWarningDialog,
  TableauWarningNote,
  tableauWarningCards,
} from '../components/ui/tableau-warning-dialog';
import {
  AUCTIONS,
  AUCTIONS_MINE,
  auctionBidCountLabel,
  CURRENCY,
  LISTING_STATUS_LABELS,
  MARKET_MINE,
  priceLabel,
} from '../content/market';
import { categoryLabelOf } from '../content/tickets';
import {
  type AuctionView,
  auctionErrorMessage,
  myAuctionsQueryOptions,
  useCancelAuctionMutation,
  useCreateAuctionMutation,
} from '../lib/auctions';
import {
  type CollectionCard,
  collectionErrorMessage,
  collectionQueryKey,
  collectionQueryOptions,
} from '../lib/collection';
import type { MarketListing } from '../lib/market';
import {
  cancelListing,
  createListing,
  marketErrorMessage,
  marketListingsQueryKey,
  myListingsQueryKey,
  myListingsQueryOptions,
} from '../lib/market';
import { useSessionState } from '../lib/session';
import { collectionStatsQueryKey } from '../lib/tickets';

const scoreFormatter = new Intl.NumberFormat('fr-FR');
const dateFormatter = new Intl.DateTimeFormat('fr-FR');

const fieldClass =
  'min-h-11 w-full rounded-[2px] border border-veil bg-cabinet-sunk px-3 text-base text-vellum focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass';

const outlineButtonClass =
  'inline-flex min-h-11 items-center justify-center rounded-[2px] border border-brass/50 px-3 font-mono text-xs uppercase tracking-[0.14em] text-brass transition-colors duration-150 hover:border-brass hover:text-brass-pale disabled:cursor-not-allowed disabled:opacity-40';

const primaryButtonClass =
  'inline-flex min-h-11 items-center justify-center rounded-[2px] border border-brass bg-brass px-4 font-mono text-xs uppercase tracking-[0.16em] text-cabinet transition-colors duration-150 hover:bg-brass-pale disabled:cursor-not-allowed disabled:opacity-60';

const STATUS_CHIP_STYLES: Record<MarketListing['status'], string> = {
  OPEN: 'border-verdigris/50 text-verdigris-text',
  SOLD: 'border-brass/50 text-brass',
  CANCELLED: 'border-veil text-vellum/55',
};

export const Route = createFileRoute('/market/mine')({
  component: MarketMinePage,
});

function MarketMinePage() {
  const session = useSessionState();

  if (session.status === 'loading') {
    return <p className="text-sm text-vellum/70">{MARKET_MINE.loadingSession}</p>;
  }

  if (session.status === 'unavailable') {
    return <SessionUnavailable onRetry={session.retry} />;
  }

  if (session.status === 'anonymous') {
    return <Navigate to="/login" />;
  }

  return (
    <section>
      <header>
        <p className="salon-eyebrow">SALLE V · MES OFFRES</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
          {MARKET_MINE.title}
        </h1>
        <div className="brass-rule mt-5 w-24" />
        <p className="mt-4 text-[15px] leading-relaxed text-vellum/70">{MARKET_MINE.subtitle}</p>
      </header>

      <div className="mt-8 space-y-10">
        <SellForm />
        <MyListings />
        <CreateAuctionForm />
        <MyAuctions />
      </div>
    </section>
  );
}

type CardPickerCards = Parameters<typeof CardPicker>[0]['cards'];

interface SellPriceFieldProps {
  price: string;
  priceError: string | null;
  onPriceChange: (value: string) => void;
}

function SellPriceField({ price, priceError, onPriceChange }: SellPriceFieldProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor="sell-price"
        className="block font-mono text-xs uppercase tracking-[0.18em] text-vellum/60"
      >
        {MARKET_MINE.priceLabel}
      </label>
      <input
        id="sell-price"
        type="number"
        min={1}
        step={1}
        inputMode="numeric"
        placeholder={MARKET_MINE.pricePlaceholder}
        value={price}
        aria-invalid={priceError ? true : undefined}
        aria-errormessage={priceError ? 'sell-price-error' : undefined}
        aria-describedby={priceError ? 'sell-price-error' : undefined}
        onChange={(event) => onPriceChange(event.target.value)}
        className={`${fieldClass} ${priceError ? 'border-danger' : ''}`}
      />
      {priceError ? (
        <p id="sell-price-error" className="text-sm text-danger">
          {priceError}
        </p>
      ) : null}
    </div>
  );
}

interface SellFormErrorStateProps {
  error: unknown;
  onRetry: () => void;
}

function SellFormErrorState({ error, onRetry }: SellFormErrorStateProps) {
  return (
    <section className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-5 md:p-7">
      <h2 className="font-display text-2xl font-semibold text-vellum">{MARKET_MINE.sellTitle}</h2>
      <div role="alert" className="text-sm text-danger">
        {collectionErrorMessage(error)}
      </div>
      <button type="button" onClick={onRetry} className={outlineButtonClass}>
        {MARKET_MINE.retry}
      </button>
    </section>
  );
}

function SellFormEmptyState() {
  return (
    <section className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-5 md:p-7">
      <h2 className="font-display text-2xl font-semibold text-vellum">{MARKET_MINE.sellTitle}</h2>
      <p className="text-sm leading-relaxed text-vellum/70">
        {MARKET_MINE.noUnlockedCards}{' '}
        <Link
          to="/collection"
          className="inline-flex min-h-11 items-center text-brass transition-colors duration-150 hover:text-brass-pale"
        >
          {MARKET_MINE.seeCollection}
        </Link>
      </p>
    </section>
  );
}

function SellFormLoading() {
  return <p className="text-sm text-vellum/70">{MARKET_MINE.loading}</p>;
}

interface SellFormBodyProps {
  unlocked: CardPickerCards;
  cardId: string;
  price: string;
  priceError: string | null;
  formValid: boolean;
  parsedPrice: number;
  chosenInTableau: boolean;
  isPending: boolean;
  error: unknown;
  onCardChange: (cardId: string) => void;
  onPriceChange: (price: string) => void;
  onSubmit: (price: number) => void;
}

function SellFormBody({
  unlocked,
  cardId,
  price,
  priceError,
  formValid,
  parsedPrice,
  chosenInTableau,
  isPending,
  error,
  onCardChange,
  onPriceChange,
  onSubmit,
}: SellFormBodyProps) {
  return (
    <section className="space-y-5 rounded-sheet border border-veil bg-cabinet-raised p-5 md:p-7">
      <h2 className="font-display text-2xl font-semibold text-vellum">{MARKET_MINE.sellTitle}</h2>

      <div className="space-y-4">
        <CardPicker cards={unlocked} value={cardId} onChange={onCardChange} />

        <TableauWarningNote show={chosenInTableau} message={MARKET_MINE.tableauWarningInline} />

        <SellPriceField price={price} priceError={priceError} onPriceChange={onPriceChange} />

        {error ? (
          <div role="alert" className="text-sm text-danger">
            {marketErrorMessage(error)}
          </div>
        ) : null}

        <button
          type="button"
          disabled={!formValid || isPending}
          aria-busy={isPending || undefined}
          onClick={() => onSubmit(parsedPrice)}
          className={primaryButtonClass}
        >
          {MARKET_MINE.sellSubmit}
        </button>
      </div>
    </section>
  );
}

function SellForm() {
  const queryClient = useQueryClient();
  const collectionQuery = useQuery(collectionQueryOptions);
  const [cardId, setCardId] = useState('');
  const [price, setPrice] = useState('');
  const [warningOpen, setWarningOpen] = useState(false);

  // Les cartes verrouillées sont déjà en vente : le tiroir ne les propose pas.
  const collectionItems = collectionQuery.data?.items;
  const unlocked = useMemo(
    () => (collectionItems ?? []).filter((card) => !card.locked),
    [collectionItems],
  );
  // Une carte peut quitter la liste entre le choix et l'envoi (vente depuis un
  // autre onglet) : le bouton se ferme alors, plutôt que d'envoyer un `409`.
  const chosenCard = useMemo(
    () => unlocked.find((card) => card.id === cardId) ?? null,
    [unlocked, cardId],
  );

  const parsedPrice = price === '' ? Number.NaN : Number.parseInt(price, 10);
  const priceValid = Number.isInteger(parsedPrice) && parsedPrice >= 1 && parsedPrice <= 1_000_000;
  const priceError = price !== '' && !priceValid ? MARKET_MINE.priceInvalid : null;
  const formValid = chosenCard !== null && priceValid;

  const createMutation = useMutation({
    mutationFn: createListing,
    onSuccess: () => {
      setWarningOpen(false);
      setCardId('');
      setPrice('');
      void queryClient.invalidateQueries({ queryKey: myListingsQueryKey });
      void queryClient.invalidateQueries({ queryKey: marketListingsQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionStatsQueryKey });
    },
  });

  function submitListing(montant: number): void {
    if (!chosenCard) return;
    if (requiresTableauWarning([chosenCard])) {
      createMutation.reset();
      setWarningOpen(true);
      return;
    }
    createMutation.mutate({ userCardId: chosenCard.id, price: montant });
  }

  function confirmListing(): void {
    if (!chosenCard) return;
    createMutation.mutate({ userCardId: chosenCard.id, price: parsedPrice });
  }

  function onWarningOpenChange(nextOpen: boolean): void {
    if (nextOpen || createMutation.isPending) return;
    setWarningOpen(false);
    createMutation.reset();
  }

  if (collectionQuery.isPending) {
    return <SellFormLoading />;
  }

  if (collectionQuery.isError) {
    return (
      <SellFormErrorState
        error={collectionQuery.error}
        onRetry={() => void collectionQuery.refetch()}
      />
    );
  }

  if (unlocked.length === 0) {
    return <SellFormEmptyState />;
  }

  const warningCards = chosenCard ? tableauWarningCards([chosenCard]) : [];

  return (
    <>
      <SellFormBody
        unlocked={unlocked}
        cardId={cardId}
        price={price}
        priceError={priceError}
        formValid={formValid}
        parsedPrice={parsedPrice}
        chosenInTableau={chosenCard?.usedInTableaux === true}
        isPending={createMutation.isPending}
        error={createMutation.error}
        onCardChange={setCardId}
        onPriceChange={setPrice}
        onSubmit={submitListing}
      />
      <TableauWarningDialog
        open={warningOpen}
        title={MARKET_MINE.tableauWarningTitle}
        description={MARKET_MINE.tableauWarningDescription}
        cards={warningCards}
        cardsLabel={MARKET_MINE.tableauWarningCardsLabel}
        confirmLabel={MARKET_MINE.tableauWarningConfirm}
        pendingLabel={MARKET_MINE.tableauWarningPending}
        cancelLabel={MARKET_MINE.tableauWarningCancel}
        pending={createMutation.isPending}
        error={createMutation.error ? marketErrorMessage(createMutation.error) : null}
        onConfirm={confirmListing}
        onOpenChange={onWarningOpenChange}
      />
    </>
  );
}

function MyListings() {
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
        <p className="font-display text-lg italic text-vellum/60">{MARKET_MINE.emptyTitle}</p>
        <p className="mt-2 font-display text-base italic text-vellum/60">
          {MARKET_MINE.emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <h2 className="font-display text-2xl font-semibold text-vellum">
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
            <h3 className="font-display text-lg leading-tight text-vellum">{listing.card.nom}</h3>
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
          <span className="font-display text-2xl tabular-nums text-brass">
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

function auctionRefKey(card: { category: string; refCode: string }): string {
  return `${card.category}:${card.refCode}`;
}

function parseIntegerInput(raw: string): number | null {
  if (raw.trim() === '') return null;
  const parsed = Number(raw);
  return Number.isInteger(parsed) ? parsed : null;
}

interface AuctionNumberFieldProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  min: number;
  max: number;
  error: string | null;
  onChange: (value: string) => void;
}

function AuctionNumberField({
  id,
  label,
  placeholder,
  value,
  min,
  max,
  error,
  onChange,
}: AuctionNumberFieldProps) {
  const errorId = `${id}-error`;
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block font-mono text-xs uppercase tracking-[0.18em] text-vellum/60"
      >
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        step={1}
        inputMode="numeric"
        placeholder={placeholder}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-errormessage={error ? errorId : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={`${fieldClass} ${error ? 'border-danger' : ''}`}
      />
      {error ? (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface EligibleCardPickerProps {
  eligible: readonly CollectionCard[];
  cardId: string;
  onSelect: (cardId: string) => void;
}

function EligibleCardPicker({ eligible, cardId, onSelect }: EligibleCardPickerProps) {
  const chosen = eligible.find((card) => card.id === cardId) ?? null;
  return (
    <fieldset className="space-y-2">
      <legend className="font-mono text-xs uppercase tracking-[0.18em] text-vellum/60">
        {AUCTIONS_MINE.eligibleLegend}
      </legend>
      <p className="text-sm leading-relaxed text-vellum/70">{AUCTIONS_MINE.eligibleHint}</p>
      <p className="font-mono text-[11px] text-vellum/60">
        {AUCTIONS_MINE.eligibleCountLabel(eligible.length)}
      </p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {eligible.map((card) => {
          const active = card.id === cardId;
          return (
            <button
              key={card.id}
              type="button"
              aria-pressed={active}
              aria-label={`${card.nom} — ${categoryLabelOf(card.category)} ${card.refCode}`}
              onClick={() => onSelect(card.id)}
              className={`flex min-h-11 min-w-0 flex-col items-start gap-1 rounded-[2px] border px-3 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass ${
                active
                  ? 'border-brass bg-brass/15 text-brass-pale'
                  : 'border-veil text-vellum/75 hover:border-brass/40 hover:text-vellum'
              }`}
            >
              <span className="min-w-0 break-words font-display text-base leading-tight">
                {card.nom || card.refCode}
              </span>
              <span className="min-w-0 break-words font-mono text-[11px] uppercase tracking-[0.12em] text-vellum/55">
                {categoryLabelOf(card.category)} · {card.refCode}
              </span>
              {card.rarity === null ? null : <RarityBadge rarity={card.rarity} />}
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="text-sm text-vellum/70">
        {chosen
          ? `${AUCTIONS_MINE.eligibleSelectionChosen} : ${chosen.nom || chosen.refCode}`
          : AUCTIONS_MINE.eligibleSelectionNone}
      </p>
    </fieldset>
  );
}

interface CreateAuctionFormBodyProps {
  eligible: readonly CollectionCard[];
  cardId: string;
  startPrice: string;
  startPriceError: string | null;
  minIncrement: string;
  minIncrementError: string | null;
  durationHours: string;
  durationError: string | null;
  formValid: boolean;
  isPending: boolean;
  error: unknown;
  onCardChange: (cardId: string) => void;
  onStartPriceChange: (value: string) => void;
  onMinIncrementChange: (value: string) => void;
  onDurationChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

function CreateAuctionFormBody({
  eligible,
  cardId,
  startPrice,
  startPriceError,
  minIncrement,
  minIncrementError,
  durationHours,
  durationError,
  formValid,
  isPending,
  error,
  onCardChange,
  onStartPriceChange,
  onMinIncrementChange,
  onDurationChange,
  onSubmit,
}: CreateAuctionFormBodyProps) {
  return (
    <section className="space-y-5 rounded-sheet border border-veil bg-cabinet-raised p-5 md:p-7">
      <h2 className="font-display text-2xl font-semibold text-vellum">
        {AUCTIONS_MINE.createTitle}
      </h2>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <EligibleCardPicker eligible={eligible} cardId={cardId} onSelect={onCardChange} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <AuctionNumberField
            id="auction-start-price"
            label={AUCTIONS_MINE.startPriceLabel}
            placeholder={AUCTIONS_MINE.startPricePlaceholder}
            value={startPrice}
            min={1}
            max={1_000_000}
            error={startPriceError}
            onChange={onStartPriceChange}
          />
          <AuctionNumberField
            id="auction-min-increment"
            label={AUCTIONS_MINE.minIncrementLabel}
            placeholder={AUCTIONS_MINE.minIncrementPlaceholder}
            value={minIncrement}
            min={1}
            max={1_000_000}
            error={minIncrementError}
            onChange={onMinIncrementChange}
          />
          <AuctionNumberField
            id="auction-duration-hours"
            label={AUCTIONS_MINE.durationLabel}
            placeholder={AUCTIONS_MINE.durationPlaceholder}
            value={durationHours}
            min={1}
            max={48}
            error={durationError}
            onChange={onDurationChange}
          />
        </div>
        {error ? (
          <div role="alert" className="text-sm text-danger">
            {auctionErrorMessage(error)}
          </div>
        ) : null}
        <button
          type="submit"
          disabled={!formValid || isPending}
          aria-busy={isPending || undefined}
          className={primaryButtonClass}
        >
          {isPending ? AUCTIONS_MINE.creating : AUCTIONS_MINE.createSubmit}
        </button>
      </form>
    </section>
  );
}

function CreateAuctionForm() {
  const collectionQuery = useQuery(collectionQueryOptions);
  const [cardId, setCardId] = useState('');
  const [startPrice, setStartPrice] = useState('');
  const [minIncrement, setMinIncrement] = useState('');
  const [durationHours, setDurationHours] = useState('');
  const createMutation = useCreateAuctionMutation();

  const items = collectionQuery.data?.items;
  const refCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const card of items ?? []) {
      const key = auctionRefKey(card);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [items]);
  const eligible = useMemo(() => {
    const seen = new Set<string>();
    const list: CollectionCard[] = [];
    for (const card of items ?? []) {
      if (card.locked) continue;
      const key = auctionRefKey(card);
      if ((refCounts.get(key) ?? 0) < 2 || seen.has(key)) continue;
      seen.add(key);
      list.push(card);
    }
    return list;
  }, [items, refCounts]);

  const startParsed = parseIntegerInput(startPrice);
  const minParsed = parseIntegerInput(minIncrement);
  const durationParsed = parseIntegerInput(durationHours);
  const startValid = startParsed !== null && startParsed >= 1 && startParsed <= 1_000_000;
  const minValid = minParsed !== null && minParsed >= 1 && minParsed <= 1_000_000;
  const durationValid = durationParsed !== null && durationParsed >= 1 && durationParsed <= 48;
  const startError = startPrice !== '' && !startValid ? AUCTIONS_MINE.amountInvalid : null;
  const minError = minIncrement !== '' && !minValid ? AUCTIONS_MINE.amountInvalid : null;
  const durationError =
    durationHours !== '' && !durationValid ? AUCTIONS_MINE.durationInvalid : null;
  const chosen = eligible.find((card) => card.id === cardId) ?? null;
  const formValid =
    chosen !== null &&
    startValid &&
    minValid &&
    durationValid &&
    startParsed !== null &&
    minParsed !== null &&
    durationParsed !== null;

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!formValid || startParsed === null || minParsed === null || durationParsed === null) return;
    createMutation.mutate(
      {
        userCardId: cardId,
        startPrice: startParsed,
        minIncrement: minParsed,
        durationHours: durationParsed,
      },
      {
        onSuccess: () => {
          setCardId('');
          setStartPrice('');
          setMinIncrement('');
          setDurationHours('');
        },
      },
    );
  }

  if (collectionQuery.isPending) {
    return <p className="text-sm text-vellum/70">{MARKET_MINE.loading}</p>;
  }

  if (collectionQuery.isError) {
    return (
      <section className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-5 md:p-7">
        <h2 className="font-display text-2xl font-semibold text-vellum">
          {AUCTIONS_MINE.createTitle}
        </h2>
        <div role="alert" className="text-sm text-danger">
          {collectionErrorMessage(collectionQuery.error)}
        </div>
        <button
          type="button"
          onClick={() => void collectionQuery.refetch()}
          className={outlineButtonClass}
        >
          {AUCTIONS_MINE.retry}
        </button>
      </section>
    );
  }

  if (eligible.length === 0) {
    return (
      <section className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-5 md:p-7">
        <h2 className="font-display text-2xl font-semibold text-vellum">
          {AUCTIONS_MINE.createTitle}
        </h2>
        <p className="text-sm leading-relaxed text-vellum/70">{AUCTIONS_MINE.eligibleEmpty}</p>
      </section>
    );
  }

  return (
    <CreateAuctionFormBody
      eligible={eligible}
      cardId={cardId}
      startPrice={startPrice}
      startPriceError={startError}
      minIncrement={minIncrement}
      minIncrementError={minError}
      durationHours={durationHours}
      durationError={durationError}
      formValid={formValid}
      isPending={createMutation.isPending}
      error={createMutation.error}
      onCardChange={setCardId}
      onStartPriceChange={setStartPrice}
      onMinIncrementChange={setMinIncrement}
      onDurationChange={setDurationHours}
      onSubmit={onSubmit}
    />
  );
}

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
          <h4 className="min-w-0 break-words font-display text-lg leading-tight text-vellum">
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
            <span className="font-display text-2xl tabular-nums text-brass">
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

function MyAuctions() {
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
        <h2 className="font-display text-2xl font-semibold text-vellum">
          {AUCTIONS_MINE.sectionTitle}
        </h2>
        <p className="text-sm text-vellum/70">{AUCTIONS_MINE.disabled}</p>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold text-vellum">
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
        <h3 className="font-display text-xl font-semibold text-vellum">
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
        <h3 className="font-display text-xl font-semibold text-vellum">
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
