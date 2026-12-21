import { requiresTableauWarning } from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useMemo, useState } from 'react';
import { AUCTIONS_MINE, MARKET_MINE } from '../../content/market';
import { categoryLabelOf } from '../../content/tickets';
import {
  auctionErrorMessage,
  type CreateAuctionInput,
  useCreateAuctionMutation,
} from '../../lib/auctions';
import {
  type CollectionCard,
  collectionErrorMessage,
  collectionQueryOptions,
} from '../../lib/collection';
import { outlineButtonClass, primaryButtonClass } from '../ui/button-classes';
import { RarityBadge } from '../ui/rarity-badge';
import {
  TableauWarningDialog,
  TableauWarningNote,
  tableauWarningCards,
} from '../ui/tableau-warning-dialog';
import { marketFieldClass } from './market-form-classes';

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
        className={`${marketFieldClass} ${error ? 'border-danger' : ''}`}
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

interface AuctionDraft {
  startParsed: number | null;
  minParsed: number | null;
  durationParsed: number | null;
  startError: string | null;
  minError: string | null;
  durationError: string | null;
  amountsValid: boolean;
}

function readAuctionDraft(
  startPrice: string,
  minIncrement: string,
  durationHours: string,
): AuctionDraft {
  const startParsed = parseIntegerInput(startPrice);
  const minParsed = parseIntegerInput(minIncrement);
  const durationParsed = parseIntegerInput(durationHours);
  const startValid = startParsed !== null && startParsed >= 1 && startParsed <= 1_000_000;
  const minValid = minParsed !== null && minParsed >= 1 && minParsed <= 1_000_000;
  const durationValid = durationParsed !== null && durationParsed >= 1 && durationParsed <= 48;
  return {
    startParsed,
    minParsed,
    durationParsed,
    startError: startPrice !== '' && !startValid ? AUCTIONS_MINE.amountInvalid : null,
    minError: minIncrement !== '' && !minValid ? AUCTIONS_MINE.amountInvalid : null,
    durationError: durationHours !== '' && !durationValid ? AUCTIONS_MINE.durationInvalid : null,
    amountsValid: startValid && minValid && durationValid,
  };
}

interface AuctionCreationCard {
  id: string;
  nom: string;
  usedInTableaux?: boolean;
}

function draftPayload(
  selected: AuctionCreationCard | null,
  draft: AuctionDraft,
): CreateAuctionInput | null {
  if (selected === null || !draft.amountsValid) return null;
  if (draft.startParsed === null || draft.minParsed === null || draft.durationParsed === null) {
    return null;
  }
  return {
    userCardId: selected.id,
    startPrice: draft.startParsed,
    minIncrement: draft.minParsed,
    durationHours: draft.durationParsed,
  };
}

interface AuctionCreationFormProps {
  title: string;
  selected: AuctionCreationCard | null;
  selector: ReactNode;
  onCreated: () => void;
}

/**
 * Champs et mutation de création d'enchère, partagés par l'onglet du Comptoir
 * et la fiche carte. Le sélecteur d'exemplaire reste à l'appelant ; les règles
 * de durée, de montant et l'avertissement de tableau sont ici, une seule fois.
 */
export function AuctionCreationForm({
  title,
  selected,
  selector,
  onCreated,
}: AuctionCreationFormProps) {
  const [startPrice, setStartPrice] = useState('');
  const [minIncrement, setMinIncrement] = useState('');
  const [durationHours, setDurationHours] = useState('');
  const [warningOpen, setWarningOpen] = useState(false);
  const createMutation = useCreateAuctionMutation();

  const draft = readAuctionDraft(startPrice, minIncrement, durationHours);
  const payload = draftPayload(selected, draft);

  function handleCreated(): void {
    setWarningOpen(false);
    setStartPrice('');
    setMinIncrement('');
    setDurationHours('');
    onCreated();
  }

  function send(payloadToSend: CreateAuctionInput): void {
    createMutation.mutate(payloadToSend, { onSuccess: handleCreated });
  }

  function submitAuction(): void {
    if (payload === null || selected === null) return;
    if (requiresTableauWarning([selected])) {
      createMutation.reset();
      setWarningOpen(true);
      return;
    }
    send(payload);
  }

  function confirmAuction(): void {
    if (payload === null) return;
    send(payload);
  }

  function onWarningOpenChange(nextOpen: boolean): void {
    if (nextOpen || createMutation.isPending) return;
    setWarningOpen(false);
    createMutation.reset();
  }

  const warningCards =
    selected === null
      ? []
      : tableauWarningCards([
          {
            id: selected.id,
            nom: selected.nom || selected.id,
            usedInTableaux: selected.usedInTableaux,
          },
        ]);

  return (
    <>
      <section className="space-y-5 rounded-sheet border border-veil bg-cabinet-raised p-5 md:p-7">
        <h2 className="font-display text-2xl font-semibold text-vellum">{title}</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submitAuction();
          }}
          noValidate
          className="space-y-4"
        >
          {selector}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <AuctionNumberField
              id="auction-start-price"
              label={AUCTIONS_MINE.startPriceLabel}
              placeholder={AUCTIONS_MINE.startPricePlaceholder}
              value={startPrice}
              min={1}
              max={1_000_000}
              error={draft.startError}
              onChange={setStartPrice}
            />
            <AuctionNumberField
              id="auction-min-increment"
              label={AUCTIONS_MINE.minIncrementLabel}
              placeholder={AUCTIONS_MINE.minIncrementPlaceholder}
              value={minIncrement}
              min={1}
              max={1_000_000}
              error={draft.minError}
              onChange={setMinIncrement}
            />
            <AuctionNumberField
              id="auction-duration-hours"
              label={AUCTIONS_MINE.durationLabel}
              placeholder={AUCTIONS_MINE.durationPlaceholder}
              value={durationHours}
              min={1}
              max={48}
              error={draft.durationError}
              onChange={setDurationHours}
            />
          </div>
          {createMutation.error ? (
            <div role="alert" className="text-sm text-danger">
              {auctionErrorMessage(createMutation.error)}
            </div>
          ) : null}
          <button
            type="submit"
            disabled={payload === null || createMutation.isPending}
            aria-busy={createMutation.isPending || undefined}
            className={primaryButtonClass}
          >
            {createMutation.isPending ? AUCTIONS_MINE.creating : AUCTIONS_MINE.createSubmit}
          </button>
        </form>
      </section>
      <TableauWarningDialog
        open={warningOpen}
        title={MARKET_MINE.tableauWarningTitle}
        description={MARKET_MINE.tableauWarningDescription}
        cards={warningCards}
        cardsLabel={MARKET_MINE.tableauWarningCardsLabel}
        confirmLabel={AUCTIONS_MINE.tableauWarningConfirm}
        pendingLabel={AUCTIONS_MINE.tableauWarningPending}
        cancelLabel={MARKET_MINE.tableauWarningCancel}
        pending={createMutation.isPending}
        error={createMutation.error ? auctionErrorMessage(createMutation.error) : null}
        onConfirm={confirmAuction}
        onOpenChange={onWarningOpenChange}
      />
    </>
  );
}

export function CreateAuctionForm() {
  const collectionQuery = useQuery(collectionQueryOptions);
  const [cardId, setCardId] = useState('');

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

  const chosen = eligible.find((card) => card.id === cardId) ?? null;

  return (
    <AuctionCreationForm
      title={AUCTIONS_MINE.createTitle}
      selected={chosen}
      onCreated={() => setCardId('')}
      selector={
        <>
          <EligibleCardPicker eligible={eligible} cardId={cardId} onSelect={setCardId} />
          <TableauWarningNote
            show={chosen?.usedInTableaux === true}
            message={MARKET_MINE.tableauWarningInline}
          />
        </>
      }
    />
  );
}
