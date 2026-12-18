import { RARITY, RARITY_LABELS } from '@hexamap/shared';
import { useEffect, useRef, useState } from 'react';
import { COLLECTION, COLLECTION_FILTERS } from '../../content/collection';
import { categoryLabelOf } from '../../content/tickets';
import {
  COLLECTION_CATEGORIES,
  type CollectionFilters,
  EMPTY_COLLECTION_FILTERS,
} from '../../lib/collection-search';

export type CollectionFiltersChange = (
  next: CollectionFilters,
  options: { replace: boolean },
) => void;

export interface CollectionFiltersPanelProps {
  filters: CollectionFilters;
  onChange: CollectionFiltersChange;
  /** Ouvre le panneau par défaut sur bureau ; la valeur par défaut est ouverte partout. */
  isDesktop?: boolean;
  /** Identifiant du champ de recherche, unique dans la page. */
  searchId?: string;
}

const inputClass =
  'h-11 rounded-[2px] border border-veil bg-cabinet-sunk px-3 text-[13px] text-vellum placeholder:text-vellum/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass';

const outlineButtonClass =
  'inline-flex min-h-11 items-center justify-center rounded-[2px] border border-brass/50 px-4 font-mono text-[10px] uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:border-brass hover:text-brass-pale disabled:cursor-not-allowed disabled:opacity-40';

const legendClass = 'font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/60';

const fieldsetClass = 'm-0 border-0 p-0';

const chipClass =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[2px] border px-3 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors duration-150';

// L'ordre exposé reste celui du domaine (`CATEGORY` / `RARITY`), pas celui des clics.
function toggled<T>(values: readonly T[], value: T, domain: readonly T[]): T[] {
  const next = values.includes(value)
    ? values.filter((entry) => entry !== value)
    : [...values, value];
  return domain.filter((entry) => next.includes(entry));
}

function chipStateClass(active: boolean): string {
  return active
    ? 'border-brass bg-brass/10 text-brass'
    : 'border-veil text-vellum/65 hover:border-brass/50 hover:text-vellum';
}

export function CollectionFiltersPanel({
  filters,
  onChange,
  isDesktop = true,
  searchId = 'collection-filter-search',
}: CollectionFiltersPanelProps) {
  const inputId = searchId;
  const [pending, setPending] = useState(filters.q);
  // Ce que nous avons nous-mêmes écrit dans l'URL : réaligner la saisie sur tout `q`
  // validé écraserait une frappe tapée pendant la fenêtre entre le minuteur et
  // l'atterrissage de la navigation. Seule une valeur venue d'ailleurs (retour arrière)
  // réécrit donc le champ.
  const lastEmitted = useRef(filters.q);

  // Le retour arrière réécrit l'URL sous la saisie : la saisie s'y réaligne, sauf si
  // l'URL porte précisément le `q` que nous venons d'émettre.
  useEffect(() => {
    if (filters.q !== lastEmitted.current) {
      lastEmitted.current = filters.q;
      setPending(filters.q);
    }
  }, [filters.q]);

  // Anti-ré-bond : la frappe ne remplace l'URL qu'après 250 ms, et sans historique.
  useEffect(() => {
    if (pending === filters.q) return;
    const timer = window.setTimeout(() => {
      lastEmitted.current = pending;
      onChange({ ...filters, q: pending }, { replace: true });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [pending, filters, onChange]);

  const reset = () => {
    setPending('');
    lastEmitted.current = '';
    onChange(EMPTY_COLLECTION_FILTERS, { replace: false });
  };

  return (
    <div className="space-y-3">
      <details open={isDesktop} className="rounded-sheet border border-veil bg-cabinet-raised">
        <summary className="min-h-11 cursor-pointer px-4 py-3 font-mono text-[10px] uppercase tracking-[0.18em] text-brass md:px-5">
          {COLLECTION_FILTERS.summary}
        </summary>
        <div className="space-y-5 px-4 pb-4 md:px-5 md:pb-5">
          <fieldset className={fieldsetClass}>
            <legend className={legendClass}>{COLLECTION_FILTERS.categorie}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={filters.categorie.length === 0}
                onClick={() => onChange({ ...filters, categorie: [] }, { replace: false })}
                className={`${chipClass} ${chipStateClass(filters.categorie.length === 0)}`}
              >
                {COLLECTION.allValues}
              </button>
              {COLLECTION_CATEGORIES.map((categorie) => {
                const active = filters.categorie.includes(categorie);
                return (
                  <button
                    key={categorie}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onChange(
                        {
                          ...filters,
                          categorie: toggled(filters.categorie, categorie, COLLECTION_CATEGORIES),
                        },
                        { replace: false },
                      )
                    }
                    className={`${chipClass} ${chipStateClass(active)}`}
                  >
                    {categoryLabelOf(categorie)}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className={fieldsetClass}>
            <legend className={legendClass}>{COLLECTION_FILTERS.rarete}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {RARITY.map((rarete) => {
                const active = filters.rarete.includes(rarete);
                return (
                  // biome-ignore lint/a11y/useSemanticElements: le palier de rareté est un bouton bascule, pas une case de formulaire — le contrat expose `aria-checked` sur `<button role="checkbox">`.
                  <button
                    key={rarete}
                    type="button"
                    role="checkbox"
                    aria-checked={active}
                    onClick={() =>
                      onChange(
                        { ...filters, rarete: toggled(filters.rarete, rarete, RARITY) },
                        { replace: false },
                      )
                    }
                    className={`${chipClass} ${chipStateClass(active)}`}
                  >
                    <span aria-hidden="true">{active ? '☑' : '☐'}</span>
                    {RARITY_LABELS[rarete]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className={fieldsetClass}>
            <legend className={legendClass}>{COLLECTION_FILTERS.recherche}</legend>
            <label htmlFor={inputId} className="sr-only">
              {COLLECTION_FILTERS.recherche}
            </label>
            <input
              id={inputId}
              type="search"
              value={pending}
              placeholder={COLLECTION_FILTERS.recherchePlaceholder}
              onChange={(event) => setPending(event.target.value)}
              className={`${inputClass} mt-2 w-full md:max-w-sm`}
            />
          </fieldset>

          <div className="flex justify-end border-t border-veil pt-4">
            <button type="button" onClick={reset} className={outlineButtonClass}>
              {COLLECTION_FILTERS.reset}
            </button>
          </div>
        </div>
      </details>
    </div>
  );
}
