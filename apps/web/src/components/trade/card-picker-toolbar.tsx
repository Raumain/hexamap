import { CATEGORY, RARITY, RARITY_LABELS } from '@hexamap/shared';
import { useId, useState } from 'react';
import { CATEGORY_LABELS } from '../../content/tickets';
import { TROC } from '../../content/trade';
import {
  countActiveTradeFilters,
  TRADE_SORTS,
  type TradePickerState,
  type TradeSort,
} from '../../lib/trade-picker';

interface CardPickerToolbarProps {
  state: TradePickerState;
  onChange: (next: TradePickerState) => void;
  /** Cartes visibles après filtre. */
  shown: number;
  /** Total des cartes libres, avant filtre et avant le plafond du serveur. */
  total: number;
  /** Nom accessible du champ de recherche, propre à la liste. */
  label: string;
}

/**
 * Miroir du plafond serveur `FRIEND_TRADE_CARD_CAP` (`apps/api/src/services/trade.ts`).
 * La troncature est faite avant tout filtre client : un raffinement ne peut donc
 * pas faire remonter une carte au-delà de cette limite.
 */
const FRIEND_TRADE_CARD_CAP = 5000;

const labelClass = 'font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/60';
const fieldClass =
  'min-h-11 w-full rounded-[2px] border border-veil bg-cabinet-sunk px-3 text-[13px] text-vellum placeholder:text-vellum/40 focus-visible:ring-2 focus-visible:ring-brass focus-visible:outline-none';
const fieldsetClass = 'm-0 border-0 p-0';
const chipClass =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[2px] border px-3 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors duration-150';

function chipStateClass(active: boolean): string {
  return active
    ? 'border-brass bg-brass/10 text-brass'
    : 'border-veil text-vellum/65 hover:border-brass/50 hover:text-vellum';
}

/** L'ordre exposé reste celui du domaine (`CATEGORY` / `RARITY`), pas celui des clics. */
function toggled<T>(values: readonly T[], value: T, domain: readonly T[]): T[] {
  const next = values.includes(value)
    ? values.filter((entry) => entry !== value)
    : [...values, value];
  return domain.filter((entry) => next.includes(entry));
}

function isTradeSort(value: string): value is TradeSort {
  return TRADE_SORTS.some((option) => option.value === value);
}

/**
 * La barre du sélecteur de troc : recherche, tri et filtres, au-dessus des deux
 * listes du dialogue. Purement présentationnelle — l'état vit dans
 * `propose-trade.tsx`, une instance par camp.
 */
export function CardPickerToolbar({
  state,
  onChange,
  shown,
  total,
  label,
}: CardPickerToolbarProps) {
  const searchId = useId();
  const sortId = useId();
  const panelId = useId();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const activeCount = countActiveTradeFilters(state);

  return (
    <div className="max-h-[36vh] shrink-0 space-y-2 overflow-y-auto">
      <div className="flex flex-col gap-2 md:flex-row md:items-end">
        <div className="min-w-0 flex-1">
          <label htmlFor={searchId} className="sr-only">
            {label}
          </label>
          <input
            id={searchId}
            type="search"
            value={state.q}
            placeholder={TROC.picker.searchPlaceholder}
            onChange={(event) => onChange({ ...state, q: event.target.value })}
            onKeyDown={(event) => {
              // Le champ vit dans le <form> du dialogue : Entrée enverrait la
              // proposition. On l'avale, sauf pendant une composition IME.
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault();
              }
            }}
            className={fieldClass}
          />
        </div>
        <div className="md:w-56">
          <label htmlFor={sortId} className={labelClass}>
            {TROC.picker.sortLabel}
          </label>
          <select
            id={sortId}
            value={state.sort}
            onChange={(event) => {
              const value = event.target.value;
              if (isTradeSort(value)) onChange({ ...state, sort: value });
            }}
            className={`${fieldClass} mt-1`}
          >
            {TRADE_SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-controls={panelId}
          onClick={() => setFiltersOpen((open) => !open)}
          className={`${chipClass} ${chipStateClass(filtersOpen || activeCount > 0)}`}
        >
          {activeCount > 0 ? `${TROC.picker.filters} (${activeCount})` : TROC.picker.filters}
        </button>
        {activeCount > 0 ? (
          <button
            type="button"
            onClick={() => onChange({ q: '', categorie: [], rarete: [], sort: state.sort })}
            className="inline-flex min-h-11 items-center font-mono text-[10px] uppercase tracking-[0.14em] text-brass transition-colors duration-150 hover:text-brass-pale"
          >
            {TROC.picker.reset}
          </button>
        ) : null}
      </div>

      <div
        id={panelId}
        hidden={!filtersOpen}
        className="space-y-3 rounded-[2px] border border-veil bg-cabinet-sunk/30 p-3"
      >
        <fieldset className={fieldsetClass}>
          <legend className={labelClass}>{TROC.picker.categorie}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={state.categorie.length === 0}
              onClick={() => onChange({ ...state, categorie: [] })}
              className={`${chipClass} ${chipStateClass(state.categorie.length === 0)}`}
            >
              {TROC.picker.allValues}
            </button>
            {CATEGORY.map((categorie) => {
              const active = state.categorie.includes(categorie);
              return (
                <button
                  key={categorie}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onChange({
                      ...state,
                      categorie: toggled(state.categorie, categorie, CATEGORY),
                    })
                  }
                  className={`${chipClass} ${chipStateClass(active)}`}
                >
                  {CATEGORY_LABELS[categorie]}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className={fieldsetClass}>
          <legend className={labelClass}>{TROC.picker.rarete}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {RARITY.map((rarete) => {
              const active = state.rarete.includes(rarete);
              return (
                // biome-ignore lint/a11y/useSemanticElements: le palier de rareté est un bouton bascule, comme au Cadastre — `aria-checked` sur `<button role="checkbox">`.
                <button
                  key={rarete}
                  type="button"
                  role="checkbox"
                  aria-checked={active}
                  onClick={() =>
                    onChange({
                      ...state,
                      rarete: toggled(state.rarete, rarete, RARITY),
                    })
                  }
                  className={`${chipClass} ${chipStateClass(active)}`}
                >
                  {RARITY_LABELS[rarete]}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>

      <p aria-live="polite" className="font-mono text-[10px] text-vellum/60">
        {TROC.picker.count(shown, total)}
      </p>
      {total > FRIEND_TRADE_CARD_CAP ? (
        <p className="font-mono text-[10px] text-vellum/45">
          {TROC.picker.capped(FRIEND_TRADE_CARD_CAP)}
        </p>
      ) : null}
    </div>
  );
}
