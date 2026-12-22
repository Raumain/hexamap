import { DICTIONARY_CATEGORIES, type DictionaryCategory, RARITY_LABELS } from '@hexamap/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate, notFound } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { RarityBadge } from '../components/ui/rarity-badge';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import {
  communesLabel,
  DICTIONNAIRE,
  formatNumber,
  pageLabel,
  populationLabel,
} from '../content/dictionnaire';
import {
  DEFAULT_DICTIONNAIRE_SEARCH,
  type DictionaryEntity,
  type DictionaryRarityRow,
  dictionaryEntityQueryOptions,
  dictionaryErrorMessage,
  dictionaryLinksQueryOptions,
} from '../lib/dictionary';
import { useSessionState } from '../lib/session';

const PAGE_SIZE = 25;

const CARD = 'rounded-sheet border border-veil bg-cabinet-raised px-4 py-5';
const HEADING = 'font-display text-lg font-semibold text-vellum';
const CELL_HEAD = 'pb-2 font-mono text-[11px] uppercase tracking-[0.12em] text-vellum/65';
const CELL = 'border-t border-veil/50 py-2 align-middle';
const CELL_END = `${CELL} text-right font-mono text-[12px] tabular-nums text-brass-pale`;
const CELL_TEXT = `${CELL} text-right font-mono text-[12px] text-vellum/70`;

function isCategory(value: string): value is DictionaryCategory {
  return (DICTIONARY_CATEGORIES as readonly string[]).includes(value);
}

export const Route = createFileRoute('/dictionnaire_/$category/$refCode')({
  // Page de développement uniquement ; hors Vite, la route n'existe pas.
  beforeLoad: ({ params }) => {
    if (!import.meta.env.DEV) throw notFound();
    if (!isCategory(params.category)) throw notFound();
    // L'identifiant d'une rue est le `bigserial` de `ref_odonymes` : tout le
    // reste doit être un 404, jamais une erreur de cast PostgreSQL.
    if (params.category === 'RUE' && !/^\d+$/.test(params.refCode)) throw notFound();
  },
  component: DictionnaireDetailPage,
});

function DictionnaireDetailPage() {
  const session = useSessionState();
  const { category, refCode } = Route.useParams();

  if (session.status === 'loading') {
    return <p className="text-sm text-vellum/70">{DICTIONNAIRE.loading}</p>;
  }

  if (session.status === 'unavailable') {
    return <SessionUnavailable onRetry={session.retry} />;
  }

  if (session.status === 'anonymous') {
    return <Navigate to="/login" />;
  }

  if (!isCategory(category)) {
    return <Navigate to="/dictionnaire" search={DEFAULT_DICTIONNAIRE_SEARCH} replace />;
  }

  return <DetailBody category={category} refCode={refCode} />;
}

function DetailBody({ category, refCode }: { category: DictionaryCategory; refCode: string }) {
  const detail = useQuery(dictionaryEntityQueryOptions({ category, refCode }));

  if (detail.isPending) {
    return (
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
        {DICTIONNAIRE.loadingDetail}
      </p>
    );
  }

  if (detail.isError) {
    return (
      <section className="space-y-4 rounded-sheet border border-oxide/40 bg-cabinet-raised p-6">
        <h1 className="font-display text-xl text-vellum">{DICTIONNAIRE.detailErrorTitle}</h1>
        <p className="text-sm text-vellum/70">{dictionaryErrorMessage(detail.error)}</p>
        <div className="flex flex-wrap gap-4">
          <button
            type="button"
            onClick={() => void detail.refetch()}
            className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-brass"
          >
            {DICTIONNAIRE.retry}
          </button>
          <Link
            to="/dictionnaire"
            search={DEFAULT_DICTIONNAIRE_SEARCH}
            className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-brass"
          >
            {DICTIONNAIRE.backToIndex}
          </Link>
        </div>
      </section>
    );
  }

  const { entity, rarityRows } = detail.data;

  return (
    <section className="space-y-8">
      <header className="space-y-3">
        <p className="salon-eyebrow">{DICTIONNAIRE.eyebrow}</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-vellum md:text-4xl">
          {entity.nom}
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-brass">
            {DICTIONNAIRE.categorySingular[entity.category]}
          </span>
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/65">
            {entity.refCode}
          </span>
        </div>
        <Breadcrumb entity={entity} />
        <div className="brass-rule mt-2 w-24" />
      </header>

      <article className={CARD}>
        <h2 className={HEADING}>{DICTIONNAIRE.rarity.baseHeading}</h2>
        <BaseRarity entity={entity} />
      </article>

      <article className={CARD}>
        <h2 className={HEADING}>{DICTIONNAIRE.rarity.heading}</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-vellum/70">
          {DICTIONNAIRE.rarity.note}
        </p>
        <table
          className="mt-3 w-full border-collapse text-left"
          aria-label={DICTIONNAIRE.rarity.heading}
        >
          <thead>
            <tr>
              <th scope="col" className={CELL_HEAD}>
                {DICTIONNAIRE.rarity.head.rarete}
              </th>
              <th scope="col" className={`${CELL_HEAD} text-right`}>
                {DICTIONNAIRE.rarity.head.score}
              </th>
              <th scope="col" className={CELL_HEAD}>
                {DICTIONNAIRE.rarity.head.origine}
              </th>
              <th scope="col" className={`${CELL_HEAD} text-right`}>
                {DICTIONNAIRE.rarity.head.fusion}
              </th>
            </tr>
          </thead>
          <tbody>
            {rarityRows.map((row) => (
              <RarityRow key={row.rarity} row={row} />
            ))}
          </tbody>
        </table>
      </article>

      <LinksSection key={`${category}:${refCode}`} category={category} refCode={refCode} />

      <Link
        to="/dictionnaire"
        search={DEFAULT_DICTIONNAIRE_SEARCH}
        className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-brass"
      >
        {DICTIONNAIRE.backToIndex}
      </Link>
    </section>
  );
}

function BaseRarity({ entity }: { entity: DictionaryEntity }) {
  const isRenovable = entity.category === 'COMMUNE' || entity.category === 'RUE';

  if (isRenovable && entity.rarete !== null) {
    return (
      <div className="mt-3 space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <RarityBadge rarity={entity.rarete} />
          <span className="font-mono text-[12px] tabular-nums text-brass-pale">
            {entity.scoreBase === null
              ? DICTIONNAIRE.rarity.noFusion
              : `${formatNumber(entity.scoreBase)} points`}
          </span>
        </div>
        <p className="text-[13px] text-vellum/70">
          {entity.population !== null ? `${populationLabel(entity.population)} · ` : ''}
          {entity.nbCommunes !== null ? communesLabel(entity.nbCommunes) : ''}
        </p>
        <p className="text-[13px] leading-relaxed text-vellum/60">
          {DICTIONNAIRE.rarity.renovationNotice}
        </p>
      </div>
    );
  }

  return (
    <div className="mt-3 space-y-2">
      <p className="text-[13px] leading-relaxed text-vellum/70">
        {entity.category === 'DEPARTEMENT'
          ? DICTIONNAIRE.rarity.drawnNoticeDepartement
          : DICTIONNAIRE.rarity.drawnNotice}
      </p>
      {entity.population !== null ? (
        <p className="font-mono text-[12px] tabular-nums text-brass-pale">
          {DICTIONNAIRE.labels.population} · {populationLabel(entity.population)}
        </p>
      ) : null}
    </div>
  );
}

function RarityRow({ row }: { row: DictionaryRarityRow }) {
  return (
    <tr>
      <td className={CELL}>
        <RarityBadge rarity={row.rarity} />
      </td>
      <td className={CELL_END}>{formatNumber(row.score)}</td>
      <td className={`${CELL} text-[12px] text-vellum/70`}>
        {DICTIONNAIRE.rarity.origin[row.origin]}
      </td>
      <td className={CELL_END}>
        {row.fusion === null
          ? DICTIONNAIRE.rarity.noFusion
          : `${RARITY_LABELS[row.fusion.target]} · ${formatNumber(row.fusion.score)}`}
      </td>
    </tr>
  );
}

function Breadcrumb({ entity }: { entity: DictionaryEntity }) {
  const parents: Array<{ category: DictionaryCategory; refCode: string; nom: string }> = [];
  if (entity.codeRegion !== null && entity.regionNom !== null) {
    parents.push({ category: 'REGION', refCode: entity.codeRegion, nom: entity.regionNom });
  }
  if (
    entity.category === 'COMMUNE' &&
    entity.codeDepartement !== null &&
    entity.departementNom !== null
  ) {
    parents.push({
      category: 'DEPARTEMENT',
      refCode: entity.codeDepartement,
      nom: entity.departementNom,
    });
  }
  if (parents.length === 0) return null;

  return (
    <nav aria-label={DICTIONNAIRE.breadcrumbAriaLabel}>
      <ol className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
        {parents.map((parent) => (
          <li key={`${parent.category}:${parent.refCode}`} className="flex items-center gap-2">
            <Link
              to="/dictionnaire/$category/$refCode"
              params={{ category: parent.category, refCode: parent.refCode }}
              className="text-brass hover:text-brass-pale"
            >
              {parent.nom}
            </Link>
            <span aria-hidden="true">›</span>
          </li>
        ))}
        <li aria-current="page" className="text-vellum">
          {entity.nom}
        </li>
      </ol>
    </nav>
  );
}

function LinksSection({ category, refCode }: { category: DictionaryCategory; refCode: string }) {
  const [offset, setOffset] = useState(0);
  const [pending, setPending] = useState('');
  const [query, setQuery] = useState('');

  // Anti-ré-bond : la frappe ne filtre les liens qu'après 250 ms et repart de la
  // première page, pour ne pas demander un offset devenu hors bornes.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(pending);
      setOffset(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [pending]);

  const links = useQuery({
    ...dictionaryLinksQueryOptions({ category, refCode, q: query, limit: PAGE_SIZE, offset }),
    placeholderData: keepPreviousData,
  });

  const heading = DICTIONNAIRE.linksHeading[category];
  const items = links.data?.items ?? [];
  const total = links.data?.total ?? 0;

  return (
    <article className={CARD}>
      <h2 className={HEADING}>{heading}</h2>

      <div className="mt-3">
        <label
          htmlFor="dictionnaire-liens-recherche"
          className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-brass"
        >
          {DICTIONNAIRE.linksSearch.label}
        </label>
        <input
          id="dictionnaire-liens-recherche"
          type="search"
          value={pending}
          placeholder={DICTIONNAIRE.linksSearch.placeholder[category]}
          aria-label={DICTIONNAIRE.linksSearch.ariaLabel}
          onChange={(event) => setPending(event.target.value)}
          className="mt-2 w-full rounded-sheet border border-veil bg-cabinet px-3 py-2 text-base text-vellum placeholder:text-vellum/65 focus:border-brass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass/60"
        />
      </div>

      {links.isPending ? (
        <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
          {DICTIONNAIRE.loading}
        </p>
      ) : links.isError ? (
        <div role="alert" className="mt-3 space-y-2">
          <p className="text-sm text-vellum/70">{dictionaryErrorMessage(links.error)}</p>
          <button
            type="button"
            onClick={() => void links.refetch()}
            className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-brass"
          >
            {DICTIONNAIRE.retry}
          </button>
        </div>
      ) : items.length === 0 ? (
        <p className="mt-3 text-sm text-vellum/65">
          {query.trim() === ''
            ? DICTIONNAIRE.linksEmpty[category]
            : DICTIONNAIRE.linksSearch.noMatch}
        </p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-veil/50" aria-label={heading}>
            {items.map((item) => (
              <li
                key={`${item.category}:${item.refCode}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <span className="min-w-0">
                  <Link
                    to="/dictionnaire/$category/$refCode"
                    params={{ category: item.category, refCode: item.refCode }}
                    className="font-display text-[15px] text-vellum hover:text-brass"
                  >
                    {item.nom}
                  </Link>
                  {linkContext(item) === null ? null : (
                    <p className="mt-0.5 font-mono text-[11px] uppercase tracking-[0.12em] text-vellum/65">
                      {linkContext(item)}
                    </p>
                  )}
                </span>
                <span className="flex items-center gap-3">
                  {item.rarete === null ? null : <RarityBadge rarity={item.rarete} />}
                  <span className={CELL_TEXT}>
                    {item.scoreBase === null
                      ? DICTIONNAIRE.rarity.noFusion
                      : formatNumber(item.scoreBase)}
                  </span>
                </span>
              </li>
            ))}
          </ul>

          <nav
            aria-label={DICTIONNAIRE.pagination.ariaLabel}
            className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-veil/50 pt-3"
          >
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
              {pageLabel(offset, PAGE_SIZE, total)}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
                className="inline-flex min-h-11 items-center rounded-sheet border border-veil px-3 py-2 font-mono text-xs uppercase tracking-[0.14em] text-vellum/70 disabled:opacity-40"
              >
                {DICTIONNAIRE.pagination.previous}
              </button>
              <button
                type="button"
                disabled={offset + PAGE_SIZE >= total}
                onClick={() => setOffset((current) => current + PAGE_SIZE)}
                className="inline-flex min-h-11 items-center rounded-sheet border border-veil px-3 py-2 font-mono text-xs uppercase tracking-[0.14em] text-vellum/70 disabled:opacity-40"
              >
                {DICTIONNAIRE.pagination.next}
              </button>
            </div>
          </nav>
        </>
      )}
    </article>
  );
}

function linkContext(item: DictionaryEntity): string | null {
  const parts: string[] = [];
  if (item.population !== null) parts.push(populationLabel(item.population));
  if (item.departementNom !== null) parts.push(item.departementNom);
  if (item.category === 'REGION') parts.push(DICTIONNAIRE.categorySingular.REGION);
  else if (item.regionNom !== null) parts.push(item.regionNom);
  if (item.nbCommunes !== null) parts.push(communesLabel(item.nbCommunes));
  return parts.length === 0 ? null : parts.join(' · ');
}
