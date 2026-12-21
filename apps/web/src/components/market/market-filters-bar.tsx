import type { Category, Rarity } from '@hexamap/shared';
import { CATEGORY, RARITY, RARITY_LABELS } from '@hexamap/shared';
import { MARKET } from '../../content/market';
import { CATEGORY_LABELS } from '../../content/tickets';

const marketFilterSelectClass =
  'min-h-11 rounded-[2px] border border-veil bg-cabinet-sunk px-3 text-base text-vellum focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass';

export const outlineButtonClass =
  'inline-flex min-h-11 items-center justify-center rounded-[2px] border border-brass/50 px-3 font-mono text-xs uppercase tracking-[0.14em] text-brass transition-colors duration-150 hover:border-brass hover:text-brass-pale disabled:cursor-not-allowed disabled:opacity-40';

interface FilterSelectProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
}

export function FilterSelect({ id, label, value, onChange, options }: FilterSelectProps) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="font-mono text-xs uppercase tracking-[0.18em] text-vellum/60">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={marketFilterSelectClass}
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

const CATEGORY_OPTIONS = CATEGORY.map((item) => ({ value: item, label: CATEGORY_LABELS[item] }));
const RARITY_OPTIONS = RARITY.map((item) => ({ value: item, label: RARITY_LABELS[item] }));

export interface MarketFiltersBarProps {
  /** Préfixe des identifiants des sélecteurs (ex. `auction-`). */
  idPrefix?: string;
  category: Category | '';
  rarity: Rarity | '';
  onCategoryChange: (value: Category | '') => void;
  onRarityChange: (value: Rarity | '') => void;
  countLabel: string;
  /** Contenu optionnel entre Précédent et Suivant (ex. plage de pagination). */
  pageLabel?: string;
  canPrevious: boolean;
  canNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

/** Barre de filtres et de pagination partagée par les panneaux Annonces et Enchères. */
export function MarketFiltersBar({
  idPrefix = '',
  category,
  rarity,
  onCategoryChange,
  onRarityChange,
  countLabel,
  pageLabel,
  canPrevious,
  canNext,
  onPrevious,
  onNext,
}: MarketFiltersBarProps) {
  return (
    <div
      data-testid="market-filters-bar"
      className="flex flex-wrap items-end justify-between gap-4 border-y border-veil py-3"
    >
      <div className="flex flex-wrap items-end gap-4">
        <FilterSelect
          id={`${idPrefix}category`}
          label={MARKET.categoryLabel}
          value={category}
          onChange={(value) => {
            onCategoryChange(CATEGORY.find((item) => item === value) ?? '');
          }}
          options={CATEGORY_OPTIONS}
        />
        <FilterSelect
          id={`${idPrefix}rarity`}
          label={MARKET.rarityLabel}
          value={rarity}
          onChange={(value) => {
            onRarityChange(RARITY.find((item) => item === value) ?? '');
          }}
          options={RARITY_OPTIONS}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <p className="font-mono text-[11px] text-vellum/60">{countLabel}</p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canPrevious}
            onClick={onPrevious}
            className={outlineButtonClass}
          >
            {MARKET.previous}
          </button>
          {pageLabel ? (
            <span className="font-mono text-[11px] tabular-nums text-vellum/60">{pageLabel}</span>
          ) : null}
          <button type="button" disabled={!canNext} onClick={onNext} className={outlineButtonClass}>
            {MARKET.next}
          </button>
        </div>
      </div>
    </div>
  );
}
