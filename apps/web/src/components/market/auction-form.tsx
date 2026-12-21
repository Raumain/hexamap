import { type ReactNode, useState } from 'react';
import { AUCTIONS_MINE } from '../../content/market';
import {
  auctionErrorMessage,
  type CreateAuctionInput,
  useCreateAuctionMutation,
} from '../../lib/auctions';
import { primaryButtonClass } from '../ui/button-classes';
import { marketFieldClass } from './market-form-classes';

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
 * Champs et mutation de création d'enchère, utilisés par la fiche carte. Le
 * sélecteur d'exemplaire reste à l'appelant ; les règles de durée, de montant
 * et l'avertissement de tableau sont ici, une seule fois.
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
  const createMutation = useCreateAuctionMutation();

  const draft = readAuctionDraft(startPrice, minIncrement, durationHours);
  const payload = draftPayload(selected, draft);

  function handleCreated(): void {
    setStartPrice('');
    setMinIncrement('');
    setDurationHours('');
    onCreated();
  }

  function submitAuction(): void {
    if (payload === null) return;
    createMutation.mutate(payload, { onSuccess: handleCreated });
  }

  return (
    <section className="space-y-5 rounded-sheet border border-veil bg-cabinet-raised p-5 md:p-7">
      <h2 className="font-display text-lg font-semibold text-vellum">{title}</h2>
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
  );
}
