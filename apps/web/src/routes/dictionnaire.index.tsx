import { DICTIONARY_CATEGORIES, type DictionaryCategory } from '@hexamap/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate, notFound, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { RarityBadge } from '../components/ui/rarity-badge';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import {
  communesLabel,
  DICTIONNAIRE,
  entitiesLabel,
  formatNumber,
  pageLabel,
  populationLabel,
} from '../content/dictionnaire';
import {
  type DictionaryEntity,
  dictionaryErrorMessage,
  dictionarySearchQueryOptions,
} from '../lib/dictionary';
import { useSessionState } from '../lib/session';

const PAGE_SIZE = 25;

const CARD = 'rounded-sheet border border-veil bg-cabinet-raised px-4 py-5';
const CELL_HEAD = 'pb-2 font-mono text-[11px] uppercase tracking-[0.12em] text-vellum/65';
const CELL = 'border-t border-veil/50 py-2 align-middle';
const CELL_END = `${CELL} text-right font-mono text-[12px] tabular-nums text-brass-pale`;
const CELL_TEXT = `${CELL} text-right font-mono text-[12px] text-vellum/70`;

interface DictionnaireSearch {
  category: DictionaryCategory;
  q: string;
  offset: number;
}

function isCategory(value: unknown): value is DictionaryCategory {
  return typeof value === 'string' && (DICTIONARY_CATEGORIES as readonly string[]).includes(value);
}

function parseSearch(search: Record<string, unknown>): DictionnaireSearch {
  const category = isCategory(search.category) ? search.category : 'RUE';
  const q = typeof search.q === 'string' ? search.q : '';
  const raw = typeof search.offset === 'number' ? search.offset : Number(search.offset);
  const offset = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
  return { category, q, offset };
}

export const Route = createFileRoute('/dictionnaire/')({
  // Page de développement uniquement : hors du serveur Vite, la route n'existe pas.
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  validateSearch: (search: Record<string, unknown>) => parseSearch(search),
  component: DictionnairePage,
});

function DictionnairePage() {
  const session = useSessionState();
  const search = Route.useSearch();

  if (session.status === 'loading') {
    return <p className="text-sm text-vellum/70">{DICTIONNAIRE.loading}</p>;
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
        <p className="salon-eyebrow">{DICTIONNAIRE.eyebrow}</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
          {DICTIONNAIRE.title}
        </h1>
        <div className="brass-rule mt-5 w-24" />
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-vellum/70">
          {DICTIONNAIRE.subtitle}
        </p>
        <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.16em] text-brass">
          {DICTIONNAIRE.devNotice}
        </p>
      </header>
      <div className="mt-8">
        <DictionnaireBody search={search} />
      </div>
    </section>
  );
}

function DictionnaireBody({ search }: { search: DictionnaireSearch }) {
  const navigate = useNavigate();
  const results = useQuery({
    ...dictionarySearchQueryOptions({
      category: search.category,
      q: search.q,
      limit: PAGE_SIZE,
      offset: search.offset,
    }),
    placeholderData: keepPreviousData,
  });

  const [pending, setPending] = useState(search.q);
  // Ce que nous avons nous-mêmes écrit dans l'URL : réaligner la saisie sur tout `q`
  // validé écraserait une frappe tapée pendant la fenêtre entre le minuteur et
  // l'atterrissage de la navigation.
  const lastEmitted = useRef(search.q);

  useEffect(() => {
    if (search.q !== lastEmitted.current) {
      lastEmitted.current = search.q;
      setPending(search.q);
    }
  }, [search.q]);

  // Anti-ré-bond : la frappe ne remplace l'URL qu'après 250 ms, et sans historique.
  useEffect(() => {
    if (pending === search.q) return;
    const timer = window.setTimeout(() => {
      lastEmitted.current = pending;
      navigate({
        to: '/dictionnaire',
        search: { category: search.category, q: pending, offset: 0 },
        replace: true,
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [pending, search.category, search.q, navigate]);

  const items = results.data?.items ?? [];
  const total = results.data?.total ?? 0;

  return (
    <div className="space-y-5">
      <nav aria-label={DICTIONNAIRE.tabsAriaLabel} className="flex flex-wrap gap-2">
        {DICTIONARY_CATEGORIES.map((category) => {
          const active = category === search.category;
          return (
            <button
              key={category}
              type="button"
              aria-pressed={active}
              onClick={() =>
                navigate({
                  to: '/dictionnaire',
                  search: { category, q: search.q, offset: 0 },
                })
              }
              className={`inline-flex min-h-11 items-center justify-center rounded-sheet border px-3 py-2 font-mono text-xs uppercase tracking-[0.14em] transition-colors ${
                active
                  ? 'border-brass bg-brass/10 text-brass'
                  : 'border-veil text-vellum/65 hover:border-brass/50 hover:text-vellum'
              }`}
            >
              {DICTIONNAIRE.categories[category]}
            </button>
          );
        })}
      </nav>

      <div>
        <label
          htmlFor="dictionnaire-recherche"
          className="font-mono text-xs uppercase tracking-[0.16em] text-brass"
        >
          {DICTIONNAIRE.searchLabel}
        </label>
        <input
          id="dictionnaire-recherche"
          type="search"
          value={pending}
          placeholder={DICTIONNAIRE.searchPlaceholder[search.category]}
          aria-label={DICTIONNAIRE.searchAriaLabel}
          onChange={(event) => setPending(event.target.value)}
          className="mt-2 w-full rounded-sheet border border-veil bg-cabinet px-3 py-2 text-base text-vellum placeholder:text-vellum/65 focus:border-brass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass/60"
        />
      </div>

      {results.isPending ? (
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
          {DICTIONNAIRE.loading}
        </p>
      ) : results.isError ? (
        <div
          role="alert"
          className="space-y-3 rounded-sheet border border-oxide/40 bg-cabinet-raised p-5"
        >
          <p className="font-display text-lg text-vellum">{DICTIONNAIRE.errorTitle}</p>
          <p className="text-sm text-vellum/70">{dictionaryErrorMessage(results.error)}</p>
          <button
            type="button"
            onClick={() => void results.refetch()}
            className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-brass"
          >
            {DICTIONNAIRE.retry}
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-sheet border border-veil bg-cabinet-raised p-5">
          <p className="font-display text-lg text-vellum">{DICTIONNAIRE.empty}</p>
          <p className="mt-1 text-sm text-vellum/65">{DICTIONNAIRE.emptyHint}</p>
        </div>
      ) : (
        <article className={CARD}>
          <table
            className="w-full border-collapse text-left"
            aria-label={DICTIONNAIRE.listAriaLabel}
          >
            <thead>
              <tr>
                <th scope="col" className={CELL_HEAD}>
                  {DICTIONNAIRE.columns.entite}
                </th>
                <th scope="col" className={CELL_HEAD}>
                  {DICTIONNAIRE.columns.rarete}
                </th>
                <th scope="col" className={`${CELL_HEAD} text-right`}>
                  {DICTIONNAIRE.columns.score}
                </th>
                <th scope="col" className={`${CELL_HEAD} text-right`}>
                  {DICTIONNAIRE.columns.contexte}
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((entity) => (
                <EntityRow key={`${entity.category}:${entity.refCode}`} entity={entity} />
              ))}
            </tbody>
          </table>

          <nav
            aria-label={DICTIONNAIRE.pagination.ariaLabel}
            className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-veil/50 pt-3"
          >
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
              {entitiesLabel(total)} · {pageLabel(search.offset, PAGE_SIZE, total)}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={search.offset === 0}
                onClick={() =>
                  navigate({
                    to: '/dictionnaire',
                    search: {
                      category: search.category,
                      q: search.q,
                      offset: Math.max(0, search.offset - PAGE_SIZE),
                    },
                  })
                }
                className="inline-flex min-h-11 items-center rounded-sheet border border-veil px-3 py-2 font-mono text-xs uppercase tracking-[0.14em] text-vellum/70 disabled:opacity-40"
              >
                {DICTIONNAIRE.pagination.previous}
              </button>
              <button
                type="button"
                disabled={search.offset + PAGE_SIZE >= total}
                onClick={() =>
                  navigate({
                    to: '/dictionnaire',
                    search: {
                      category: search.category,
                      q: search.q,
                      offset: search.offset + PAGE_SIZE,
                    },
                  })
                }
                className="inline-flex min-h-11 items-center rounded-sheet border border-veil px-3 py-2 font-mono text-xs uppercase tracking-[0.14em] text-vellum/70 disabled:opacity-40"
              >
                {DICTIONNAIRE.pagination.next}
              </button>
            </div>
          </nav>
        </article>
      )}
    </div>
  );
}

function entityContext(entity: DictionaryEntity): string {
  const parts: string[] = [];
  if (entity.population !== null) parts.push(populationLabel(entity.population));
  if (entity.departementNom !== null) parts.push(entity.departementNom);
  if (entity.category === 'REGION') parts.push(DICTIONNAIRE.categorySingular.REGION);
  else if (entity.regionNom !== null) parts.push(entity.regionNom);
  if (entity.nbCommunes !== null) parts.push(communesLabel(entity.nbCommunes));
  return parts.length === 0 ? DICTIONNAIRE.rarity.noFusion : parts.join(' · ');
}

function EntityRow({ entity }: { entity: DictionaryEntity }) {
  return (
    <tr>
      <td className={`${CELL} pr-4`}>
        <Link
          to="/dictionnaire/$category/$refCode"
          params={{ category: entity.category, refCode: entity.refCode }}
          className="font-display text-[15px] text-vellum hover:text-brass"
        >
          {entity.nom}
        </Link>
        <p className="mt-0.5 font-mono text-[11px] uppercase tracking-[0.12em] text-vellum/65">
          {DICTIONNAIRE.categorySingular[entity.category]} · {entity.refCode}
        </p>
      </td>
      <td className={CELL}>
        {entity.rarete === null ? (
          <span className="font-mono text-[12px] text-vellum/65">
            {DICTIONNAIRE.rarity.noFusion}
          </span>
        ) : (
          <RarityBadge rarity={entity.rarete} />
        )}
      </td>
      <td className={CELL_END}>
        {entity.scoreBase === null ? DICTIONNAIRE.rarity.noFusion : formatNumber(entity.scoreBase)}
      </td>
      <td className={CELL_TEXT}>{entityContext(entity)}</td>
    </tr>
  );
}
