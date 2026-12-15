import { RARITY_LABELS, type Rarity, type WishlistCategory } from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Navigate } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { FormError } from '../components/form-error';
import { outlineButtonClass } from '../components/ui/button-classes';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import { WISHLIST_ROOM } from '../content/wishlist';
import { useSessionState } from '../lib/session';
import {
  isWished,
  refCommunesQueryOptions,
  refDepartementsQueryOptions,
  refOdonymesQueryOptions,
  refRegionsQueryOptions,
  useAddWishlistItem,
  useRemoveWishlistItem,
  type WishlistIdentity,
  type WishlistItem,
  wishlistEntryKey,
  wishlistErrorMessage,
  wishlistMatchesQueryOptions,
  wishlistQueryOptions,
} from '../lib/wishlist';

export const Route = createFileRoute('/souhaits')({
  component: SouhaitsPage,
});

const SEARCH_MIN_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 250;
const SEARCH_RESULT_LIMIT = 24;

interface Notice {
  tone: 'success' | 'error';
  message: string;
}

interface WishlistCandidate {
  category: WishlistCategory;
  refCode: string;
  nom: string;
  rarity: Rarity | null;
}

interface FriendMatchSummary {
  pseudo: string;
  copies: number;
}

function SouhaitsPage() {
  const session = useSessionState();

  return (
    <section className="space-y-10">
      <header>
        <p className="salon-eyebrow">{WISHLIST_ROOM.eyebrow}</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
          {WISHLIST_ROOM.title}
        </h1>
        <div className="brass-rule mt-5 w-24" />
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-vellum/70">
          {WISHLIST_ROOM.subtitle}
        </p>
      </header>

      {session.status === 'loading' ? (
        <p
          aria-busy="true"
          className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60"
        >
          {WISHLIST_ROOM.loadingSession}
        </p>
      ) : session.status === 'unavailable' ? (
        <SessionUnavailable onRetry={session.retry} />
      ) : session.status === 'anonymous' ? (
        <Navigate to="/login" />
      ) : (
        <SouhaitsBody />
      )}
    </section>
  );
}

function SouhaitsBody() {
  const wishlistQuery = useQuery(wishlistQueryOptions());
  const [notice, setNotice] = useState<Notice | null>(null);

  const wishlistItems = wishlistQuery.data?.items;
  const wishCount = wishlistItems?.length ?? 0;
  const limit = wishlistQuery.data?.limit ?? 0;

  const matchesQuery = useQuery({
    ...wishlistMatchesQueryOptions(),
    enabled: wishlistQuery.isSuccess && wishCount > 0,
  });

  const addMutation = useAddWishlistItem();
  const removeMutation = useRemoveWishlistItem();

  const matchesByKey = useMemo(() => {
    const map = new Map<string, FriendMatchSummary[]>();
    for (const match of matchesQuery.data?.items ?? []) {
      const key = wishlistEntryKey(match.category, match.refCode);
      const entries = map.get(key) ?? [];
      entries.push({ pseudo: match.pseudo, copies: match.copies });
      map.set(key, entries);
    }
    return map;
  }, [matchesQuery.data]);

  if (wishlistQuery.isPending) {
    return (
      <p
        aria-busy="true"
        className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60"
      >
        {WISHLIST_ROOM.loading}
      </p>
    );
  }

  if (wishlistQuery.isError) {
    return (
      <div className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-5 md:p-6">
        <h2 className="font-display text-xl font-semibold text-vellum">
          {WISHLIST_ROOM.errorTitle}
        </h2>
        <FormError message={wishlistErrorMessage(wishlistQuery.error)} />
        <button
          type="button"
          onClick={() => void wishlistQuery.refetch()}
          className={outlineButtonClass}
        >
          {WISHLIST_ROOM.retry}
        </button>
      </div>
    );
  }

  const items = wishlistQuery.data.items;
  const limitReached = limit > 0 && items.length >= limit;
  const busy = addMutation.isPending || removeMutation.isPending;
  const pendingAddKey =
    addMutation.isPending && addMutation.variables !== undefined
      ? wishlistEntryKey(addMutation.variables.category, addMutation.variables.refCode)
      : null;
  const pendingRemoveKey =
    removeMutation.isPending && removeMutation.variables !== undefined
      ? wishlistEntryKey(removeMutation.variables.category, removeMutation.variables.refCode)
      : null;

  const handleAdd = (identity: WishlistIdentity) => {
    setNotice(null);
    addMutation.mutate(identity, {
      onSuccess: (result) =>
        setNotice({
          tone: 'success',
          message: result.added
            ? WISHLIST_ROOM.feedback.added
            : WISHLIST_ROOM.feedback.alreadyWished,
        }),
      onError: (error) => setNotice({ tone: 'error', message: wishlistErrorMessage(error) }),
    });
  };

  const handleRemove = (identity: WishlistIdentity) => {
    setNotice(null);
    removeMutation.mutate(identity, {
      onSuccess: () => setNotice({ tone: 'success', message: WISHLIST_ROOM.feedback.removed }),
      onError: (error) => setNotice({ tone: 'error', message: wishlistErrorMessage(error) }),
    });
  };

  return (
    <div className="space-y-8">
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/55">
        <span>{WISHLIST_ROOM.counter(items.length, limit)}</span>
        <span className="sr-only">
          {' — '}
          {WISHLIST_ROOM.counterAria(items.length, limit)}
        </span>
      </p>

      <p
        aria-live="polite"
        className={`min-h-[18px] break-words font-mono text-[10px] uppercase tracking-[0.14em] ${
          notice?.tone === 'error' ? 'text-oxide' : 'text-brass'
        }`}
      >
        {notice?.message ?? ''}
      </p>

      {limitReached ? (
        <p
          aria-live="polite"
          className="break-words rounded-[2px] border border-brass/40 bg-cabinet-sunk/60 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-brass"
        >
          {WISHLIST_ROOM.limitReached(limit)}
        </p>
      ) : null}

      <SearchPanel
        items={items}
        limitReached={limitReached}
        busy={busy}
        pendingAddKey={pendingAddKey}
        onAdd={handleAdd}
      />

      <WishlistList
        items={items}
        matchesByKey={matchesByKey}
        matchesError={matchesQuery.isError}
        onRetryMatches={() => void matchesQuery.refetch()}
        pendingRemoveKey={pendingRemoveKey}
        busy={busy}
        onRemove={handleRemove}
      />
    </div>
  );
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function useDebouncedValue(value: string, delay: number): string {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

function filterPlaces<T extends { nom: string }>(
  items: readonly T[] | undefined,
  needle: string,
  toCandidate: (item: T) => WishlistCandidate,
): WishlistCandidate[] {
  if (items === undefined) return [];
  const candidates: WishlistCandidate[] = [];
  for (const item of items) {
    if (normalizeText(item.nom).includes(needle)) {
      candidates.push(toCandidate(item));
    }
  }
  return candidates;
}

function buildCandidates(
  needle: string,
  regions: ReadonlyArray<{ code: string; nom: string }> | undefined,
  departements: ReadonlyArray<{ code: string; nom: string }> | undefined,
  communes: ReadonlyArray<{ codeInsee: string; nom: string; rarete: Rarity }> | undefined,
  odonymes: ReadonlyArray<{ id: string; nom: string; rarete: Rarity }> | undefined,
): WishlistCandidate[] {
  const candidates: WishlistCandidate[] = [
    ...filterPlaces(regions, needle, (region) => ({
      category: 'REGION',
      refCode: region.code,
      nom: region.nom,
      rarity: null,
    })),
    ...filterPlaces(departements, needle, (departement) => ({
      category: 'DEPARTEMENT',
      refCode: departement.code,
      nom: departement.nom,
      rarity: null,
    })),
    ...(communes ?? []).map((commune) => ({
      category: 'COMMUNE' as const,
      refCode: commune.codeInsee,
      nom: commune.nom,
      rarity: commune.rarete,
    })),
    ...(odonymes ?? []).map((odonyme) => ({
      category: 'RUE' as const,
      refCode: odonyme.id,
      nom: odonyme.nom,
      rarity: odonyme.rarete,
    })),
  ];
  return candidates.slice(0, SEARCH_RESULT_LIMIT);
}

function SearchPanel({
  items,
  limitReached,
  busy,
  pendingAddKey,
  onAdd,
}: {
  items: readonly WishlistItem[];
  limitReached: boolean;
  busy: boolean;
  pendingAddKey: string | null;
  onAdd: (identity: WishlistIdentity) => void;
}) {
  const [text, setText] = useState('');
  const debounced = useDebouncedValue(text.trim(), SEARCH_DEBOUNCE_MS);
  const active = debounced.length >= SEARCH_MIN_LENGTH;

  const regionsQuery = useQuery({ ...refRegionsQueryOptions(), enabled: active });
  const departementsQuery = useQuery({ ...refDepartementsQueryOptions(), enabled: active });
  const communesQuery = useQuery({ ...refCommunesQueryOptions(debounced), enabled: active });
  const odonymesQuery = useQuery({ ...refOdonymesQueryOptions(debounced), enabled: active });

  const results = useMemo<WishlistCandidate[]>(() => {
    if (!active) return [];
    return buildCandidates(
      normalizeText(debounced),
      regionsQuery.data?.items,
      departementsQuery.data?.items,
      communesQuery.data?.items,
      odonymesQuery.data?.items,
    );
  }, [
    active,
    debounced,
    regionsQuery.data,
    departementsQuery.data,
    communesQuery.data,
    odonymesQuery.data,
  ]);

  const searching =
    active &&
    (regionsQuery.isPending ||
      departementsQuery.isPending ||
      communesQuery.isPending ||
      odonymesQuery.isPending);
  const searchFailed =
    active &&
    (regionsQuery.isError ||
      departementsQuery.isError ||
      communesQuery.isError ||
      odonymesQuery.isError);

  const retrySearch = () => {
    void regionsQuery.refetch();
    void departementsQuery.refetch();
    void communesQuery.refetch();
    void odonymesQuery.refetch();
  };

  return (
    <section
      aria-labelledby="souhaits-recherche-titre"
      className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-5 md:p-6"
    >
      <h2 id="souhaits-recherche-titre" className="font-display text-xl text-vellum">
        {WISHLIST_ROOM.search.label}
      </h2>

      <div className="space-y-2">
        <label
          htmlFor="souhaits-recherche"
          className="block font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/70"
        >
          {WISHLIST_ROOM.search.label}
        </label>
        <input
          id="souhaits-recherche"
          type="search"
          value={text}
          aria-label={WISHLIST_ROOM.search.ariaLabel}
          aria-describedby="souhaits-recherche-aide"
          placeholder={WISHLIST_ROOM.search.placeholder}
          onChange={(event) => setText(event.target.value)}
          className="min-h-11 w-full min-w-0 rounded-[2px] border border-veil bg-cabinet px-3 py-2 text-[14px] text-vellum placeholder:text-vellum/40 focus:border-brass focus:outline-none focus-visible:ring-2 focus-visible:ring-brass/60"
        />
        <p id="souhaits-recherche-aide" className="text-xs text-vellum/55">
          {WISHLIST_ROOM.search.hint}
        </p>
      </div>

      <SearchOutcome
        active={active}
        searching={searching}
        failed={searchFailed}
        results={results}
        term={debounced}
        items={items}
        limitReached={limitReached}
        busy={busy}
        pendingAddKey={pendingAddKey}
        onAdd={onAdd}
        onRetry={retrySearch}
      />
    </section>
  );
}

function SearchOutcome({
  active,
  searching,
  failed,
  results,
  term,
  items,
  limitReached,
  busy,
  pendingAddKey,
  onAdd,
  onRetry,
}: {
  active: boolean;
  searching: boolean;
  failed: boolean;
  results: readonly WishlistCandidate[];
  term: string;
  items: readonly WishlistItem[];
  limitReached: boolean;
  busy: boolean;
  pendingAddKey: string | null;
  onAdd: (identity: WishlistIdentity) => void;
  onRetry: () => void;
}) {
  if (!active) return null;

  if (searching) {
    return (
      <p
        aria-busy="true"
        className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60"
      >
        {WISHLIST_ROOM.search.loading}
      </p>
    );
  }

  if (failed) {
    return (
      <div className="space-y-3">
        <FormError message={WISHLIST_ROOM.search.error} />
        <button type="button" onClick={onRetry} className={outlineButtonClass}>
          {WISHLIST_ROOM.retry}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p
        aria-live="polite"
        className="font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55"
      >
        {results.length === 0
          ? WISHLIST_ROOM.search.empty(term)
          : WISHLIST_ROOM.search.results(results.length)}
      </p>
      {results.length > 0 ? (
        <ul className="space-y-2">
          {results.map((candidate) => (
            <SearchResultRow
              key={wishlistEntryKey(candidate.category, candidate.refCode)}
              candidate={candidate}
              items={items}
              limitReached={limitReached}
              busy={busy}
              pendingAddKey={pendingAddKey}
              onAdd={onAdd}
            />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function SearchResultRow({
  candidate,
  items,
  limitReached,
  busy,
  pendingAddKey,
  onAdd,
}: {
  candidate: WishlistCandidate;
  items: readonly WishlistItem[];
  limitReached: boolean;
  busy: boolean;
  pendingAddKey: string | null;
  onAdd: (identity: WishlistIdentity) => void;
}) {
  const key = wishlistEntryKey(candidate.category, candidate.refCode);
  const alreadyWished = isWished(items, candidate.category, candidate.refCode);
  const categoryLabel = WISHLIST_ROOM.categories[candidate.category];
  const isPending = pendingAddKey === key;
  const disabled = busy || alreadyWished || limitReached;

  let label: string = WISHLIST_ROOM.actions.addShort;
  if (alreadyWished) label = WISHLIST_ROOM.marketBadge;
  else if (isPending) label = WISHLIST_ROOM.actions.adding;

  return (
    <li className="flex flex-col gap-3 rounded-[2px] border border-veil bg-cabinet-sunk/40 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="break-words text-[14px] leading-snug text-vellum">{candidate.nom}</p>
        <p className="mt-1 break-words font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55">
          {categoryLabel}
          {candidate.rarity !== null ? ` · ${RARITY_LABELS[candidate.rarity]}` : ''}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onAdd({ category: candidate.category, refCode: candidate.refCode })}
        disabled={disabled}
        aria-busy={isPending || undefined}
        aria-label={
          alreadyWished
            ? WISHLIST_ROOM.marketBadge
            : WISHLIST_ROOM.actions.addAria(candidate.nom, categoryLabel)
        }
        className={`${outlineButtonClass} shrink-0`}
      >
        {label}
      </button>
    </li>
  );
}

function WishlistList({
  items,
  matchesByKey,
  matchesError,
  onRetryMatches,
  pendingRemoveKey,
  busy,
  onRemove,
}: {
  items: readonly WishlistItem[];
  matchesByKey: ReadonlyMap<string, FriendMatchSummary[]>;
  matchesError: boolean;
  onRetryMatches: () => void;
  pendingRemoveKey: string | null;
  busy: boolean;
  onRemove: (identity: WishlistIdentity) => void;
}) {
  return (
    <section aria-labelledby="souhaits-liste-titre" className="space-y-4">
      <h2 id="souhaits-liste-titre" className="font-display text-xl text-vellum">
        {WISHLIST_ROOM.list.title}
      </h2>

      {matchesError ? (
        <div className="space-y-3">
          <FormError message={WISHLIST_ROOM.list.matchesError} />
          <button type="button" onClick={onRetryMatches} className={outlineButtonClass}>
            {WISHLIST_ROOM.retry}
          </button>
        </div>
      ) : null}

      {items.length === 0 ? (
        <div className="rounded-sheet border border-veil bg-cabinet-raised p-5 md:p-6">
          <h3 className="font-display text-lg text-vellum">{WISHLIST_ROOM.emptyTitle}</h3>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-vellum/65">
            {WISHLIST_ROOM.emptyBody}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const key = wishlistEntryKey(item.category, item.refCode);
            const matches = matchesByKey.get(key) ?? [];
            const isPending = pendingRemoveKey === key;

            return (
              <li
                key={key}
                className="flex flex-col gap-3 rounded-sheet border border-veil bg-cabinet-raised p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <p className="break-words font-display text-lg leading-tight text-vellum">
                    {item.nom}
                  </p>
                  <p className="break-words font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55">
                    {WISHLIST_ROOM.categories[item.category]}
                    {item.rarity !== null ? ` · ${RARITY_LABELS[item.rarity]}` : ''}
                  </p>
                  {matches.length > 0 ? (
                    <p className="break-words text-[13px] leading-relaxed text-brass">
                      {WISHLIST_ROOM.list.matchesPrefix}{' '}
                      {matches
                        .map((match) => WISHLIST_ROOM.list.matchEntry(match.pseudo, match.copies))
                        .join(', ')}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => onRemove({ category: item.category, refCode: item.refCode })}
                  disabled={busy}
                  aria-busy={isPending || undefined}
                  aria-label={WISHLIST_ROOM.list.removeAria(item.nom)}
                  className={`${outlineButtonClass} shrink-0`}
                >
                  {isPending ? WISHLIST_ROOM.actions.removing : WISHLIST_ROOM.actions.remove}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
