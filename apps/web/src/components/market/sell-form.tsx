import { requiresTableauWarning } from '@hexamap/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { CURRENCY, LISTING_STATUS_LABELS, MARKET_MINE } from '../../content/market';
import { categoryLabelOf } from '../../content/tickets';
import {
  collectionErrorMessage,
  collectionQueryKey,
  collectionQueryOptions,
} from '../../lib/collection';
import {
  cancelListing,
  createListing,
  type MarketListing,
  marketErrorMessage,
  marketListingsQueryKey,
  myListingsQueryKey,
  myListingsQueryOptions,
} from '../../lib/market';
import { collectionStatsQueryKey } from '../../lib/tickets';
import { CardPicker } from '../card-picker';
import { outlineButtonClass, primaryButtonClass } from '../ui/button-classes';
import { Card } from '../ui/Card';
import { CardLink, cardLinkLabel } from '../ui/card-link';
import { RarityBadge } from '../ui/rarity-badge';
import {
  TableauWarningDialog,
  TableauWarningNote,
  tableauWarningCards,
} from '../ui/tableau-warning-dialog';
import { marketFieldClass } from './market-form-classes';

const scoreFormatter = new Intl.NumberFormat('fr-FR');
const dateFormatter = new Intl.DateTimeFormat('fr-FR');

const STATUS_CHIP_STYLES: Record<MarketListing['status'], string> = {
  OPEN: 'border-verdigris/50 text-verdigris-text',
  SOLD: 'border-brass/50 text-brass',
  CANCELLED: 'border-veil text-vellum/55',
};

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
        className={`${marketFieldClass} ${priceError ? 'border-danger' : ''}`}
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

export function SellForm() {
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
