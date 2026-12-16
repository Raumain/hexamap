import {
  ALBUM_CATEGORIES,
  ALBUM_NAME_MAX,
  type AlbumCategory,
  type AlbumDetail,
  type AlbumEntry,
  type AlbumSummary,
  isAlbumCategory,
  normalizeAlbumName,
} from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Navigate } from '@tanstack/react-router';
import { useEffect, useId, useMemo, useState } from 'react';
import { FormError } from '../components/form-error';
import { outlineButtonClass, primaryButtonClass } from '../components/ui/button-classes';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import { ALBUM_CATEGORY_LABELS, ALBUMS_ROOM } from '../content/albums';
import {
  albumDetailQueryOptions,
  albumMonumentsQueryOptions,
  albumRefCommunesQueryOptions,
  albumRefDepartementsQueryOptions,
  albumRefOdonymesQueryOptions,
  albumRefRegionsQueryOptions,
  albumsErrorMessage,
  albumsQueryOptions,
  useAddAlbumEntryMutation,
  useCreateAlbumMutation,
  useDeleteAlbumMutation,
  useRemoveAlbumEntryMutation,
  useRenameAlbumMutation,
} from '../lib/albums';
import { useSessionState } from '../lib/session';

export const Route = createFileRoute('/albums')({
  component: AlbumsPage,
});

const SEARCH_MIN_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 250;
const SEARCH_RESULT_LIMIT = 20;

interface Notice {
  readonly tone: 'success' | 'error';
  readonly message: string;
}

interface AlbumReference {
  readonly category: AlbumCategory;
  readonly refCode: string;
  readonly nom: string;
}

function entryKey(category: string, refCode: string): string {
  return `${category}:${refCode}`;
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

function NoticeLine({ notice }: { notice: Notice | null }) {
  if (!notice) return null;
  if (notice.tone === 'error') return <FormError message={notice.message} />;
  return (
    <p
      role="status"
      aria-live="polite"
      className="rounded-[2px] border border-verdigris/45 bg-verdigris/10 px-3 py-2 font-mono text-[11px] leading-relaxed text-verdigris"
    >
      {notice.message}
    </p>
  );
}

function AlbumsPage() {
  const session = useSessionState();

  return (
    <section className="min-w-0">
      <header>
        <p className="salon-eyebrow">{ALBUMS_ROOM.eyebrow}</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
          {ALBUMS_ROOM.title}
        </h1>
        <div className="brass-rule mt-5 w-24" />
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-vellum/70">
          {ALBUMS_ROOM.subtitle}
        </p>
      </header>

      <div className="mt-8">
        {session.status === 'loading' ? (
          <p className="text-sm text-vellum/70">{ALBUMS_ROOM.loadingSession}</p>
        ) : session.status === 'unavailable' ? (
          <SessionUnavailable onRetry={session.retry} />
        ) : session.status === 'anonymous' ? (
          <Navigate to="/login" replace />
        ) : session.isGuest ? (
          <Navigate to="/decouverte" replace />
        ) : (
          <AlbumsBody />
        )}
      </div>
    </section>
  );
}

function AlbumsBody() {
  const query = useQuery(albumsQueryOptions());
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (query.isPending) {
    return <p className="text-sm text-vellum/70">{ALBUMS_ROOM.loading}</p>;
  }

  if (query.isError) {
    return (
      <div className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-5">
        <FormError message={ALBUMS_ROOM.errorTitle} />
        <p className="text-sm text-vellum/70">{albumsErrorMessage(query.error)}</p>
        <button type="button" className={outlineButtonClass} onClick={() => void query.refetch()}>
          {ALBUMS_ROOM.retry}
        </button>
      </div>
    );
  }

  const { albums, maxAlbums } = query.data;

  return (
    <div className="space-y-8">
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-brass">
        <span>{ALBUMS_ROOM.counter(albums.length, maxAlbums)}</span>
        <span className="sr-only">
          {' — '}
          {ALBUMS_ROOM.counterAria(albums.length, maxAlbums)}
        </span>
      </p>

      <CreateAlbumForm
        albumCount={albums.length}
        maxAlbums={maxAlbums}
        onCreated={(album) => setSelectedId(album.id)}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:items-start">
        <AlbumList
          albums={albums}
          selectedId={selectedId}
          onSelect={(albumId) => setSelectedId(albumId)}
        />
        <div className="min-w-0">
          {selectedId === null ? (
            <p className="rounded-sheet border border-dashed border-veil bg-cabinet-sunk p-5 text-sm leading-relaxed text-vellum/70">
              {ALBUMS_ROOM.detail.empty}
            </p>
          ) : (
            <AlbumDetailPanel
              key={selectedId}
              albumId={selectedId}
              onDeleted={() => setSelectedId(null)}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function CreateAlbumForm({
  albumCount,
  maxAlbums,
  onCreated,
}: {
  albumCount: number;
  maxAlbums: number;
  onCreated: (album: AlbumDetail) => void;
}) {
  const mutation = useCreateAlbumMutation();
  const [name, setName] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const nameId = useId();
  const titleId = useId();
  const limitReached = albumCount >= maxAlbums;
  const validation = normalizeAlbumName(name);
  const liveError =
    name.trim().length > 0 && !validation.ok ? ALBUMS_ROOM.create.tooLong : undefined;
  const canSubmit = validation.ok && !limitReached && !mutation.isPending;

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-sheet border border-veil bg-cabinet-raised p-4 md:p-6"
    >
      <h2 id={titleId} className="font-display text-xl text-vellum">
        {ALBUMS_ROOM.create.title}
      </h2>

      {limitReached ? (
        <p className="mt-3 rounded-[2px] border border-brass/40 bg-cabinet-sunk/60 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-brass">
          {ALBUMS_ROOM.create.limitReached}
        </p>
      ) : null}

      <form
        noValidate
        className="mt-4 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setNotice(null);
          if (!validation.ok) {
            setNotice({
              tone: 'error',
              message:
                validation.reason === 'EMPTY'
                  ? ALBUMS_ROOM.create.emptyName
                  : ALBUMS_ROOM.create.tooLong,
            });
            return;
          }
          if (limitReached) return;
          mutation.mutate(validation.name, {
            onSuccess: (album) => {
              setName('');
              setNotice({ tone: 'success', message: ALBUMS_ROOM.create.success(album.name) });
              onCreated(album);
            },
            onError: (error) => {
              setNotice({ tone: 'error', message: albumsErrorMessage(error) });
            },
          });
        }}
      >
        <div>
          <label
            htmlFor={nameId}
            className="block font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/65"
          >
            {ALBUMS_ROOM.create.label}
          </label>
          <input
            id={nameId}
            type="text"
            value={name}
            maxLength={ALBUM_NAME_MAX}
            placeholder={ALBUMS_ROOM.create.placeholder}
            autoComplete="off"
            disabled={limitReached}
            onChange={(event) => setName(event.target.value)}
            aria-describedby={`${nameId}-hint`}
            aria-invalid={liveError ? true : undefined}
            className="mt-1.5 h-11 w-full min-w-0 rounded-[2px] border border-veil bg-cabinet-sunk px-3 text-[15px] text-vellum outline-none transition-colors duration-150 placeholder:text-vellum/55 focus:border-brass focus:ring-2 focus:ring-brass/25 disabled:opacity-50"
          />
          <div
            id={`${nameId}-hint`}
            className="mt-1.5 flex items-baseline justify-between gap-3 font-mono text-[10px] text-vellum/55"
          >
            <span>{ALBUMS_ROOM.create.hint}</span>
            <span className="tabular-nums">{ALBUMS_ROOM.create.count(name.length)}</span>
          </div>
          {liveError ? <p className="mt-1.5 text-sm text-oxide">{liveError}</p> : null}
        </div>

        <NoticeLine notice={notice} />

        <button
          type="submit"
          className={primaryButtonClass}
          disabled={!canSubmit}
          aria-busy={mutation.isPending || undefined}
        >
          {mutation.isPending ? ALBUMS_ROOM.create.creating : ALBUMS_ROOM.create.submit}
        </button>
      </form>
    </section>
  );
}

function AlbumList({
  albums,
  selectedId,
  onSelect,
}: {
  albums: readonly AlbumSummary[];
  selectedId: string | null;
  onSelect: (albumId: string) => void;
}) {
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="min-w-0 rounded-sheet border border-veil bg-cabinet-raised p-4 md:p-5"
    >
      <h2 id={titleId} className="font-display text-xl text-vellum">
        {ALBUMS_ROOM.list.title}
      </h2>

      {albums.length === 0 ? (
        <p className="mt-4 rounded-sheet border border-dashed border-veil bg-cabinet-sunk p-4 text-sm leading-relaxed text-vellum/70">
          {ALBUMS_ROOM.list.empty}
        </p>
      ) : (
        <ul aria-label={ALBUMS_ROOM.list.ariaLabel} className="mt-4 space-y-2">
          {albums.map((album) => {
            const selected = album.id === selectedId;
            return (
              <li key={album.id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelect(album.id)}
                  className={`press flex min-h-11 w-full items-center justify-between gap-3 rounded-[2px] border px-3 py-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-brass ${
                    selected
                      ? 'border-brass bg-brass/10 text-brass-pale'
                      : 'border-veil bg-cabinet-sunk/40 text-vellum hover:border-brass/40'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-display text-[16px] leading-tight">
                      {album.name}
                    </span>
                    <span className="mt-1 block font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55">
                      {ALBUMS_ROOM.list.entries(album.entryCount)}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em]"
                  >
                    {selected ? ALBUMS_ROOM.list.current : ALBUMS_ROOM.list.open}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function AlbumDetailPanel({ albumId, onDeleted }: { albumId: string; onDeleted: () => void }) {
  const query = useQuery(albumDetailQueryOptions(albumId));
  const [notice, setNotice] = useState<Notice | null>(null);

  if (query.isPending) {
    return <p className="text-sm text-vellum/70">{ALBUMS_ROOM.loadingDetail}</p>;
  }

  if (query.isError) {
    return (
      <div className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-5">
        <FormError message={ALBUMS_ROOM.detailErrorTitle} />
        <p className="text-sm text-vellum/70">{albumsErrorMessage(query.error)}</p>
        <button type="button" className={outlineButtonClass} onClick={() => void query.refetch()}>
          {ALBUMS_ROOM.retry}
        </button>
      </div>
    );
  }

  const { album, maxEntries } = query.data;

  return (
    <div className="min-w-0 space-y-4">
      <NoticeLine notice={notice} />
      <section className="min-w-0 space-y-6 rounded-sheet border border-veil bg-cabinet-raised p-4 md:p-6">
        <AlbumDetailHeader
          album={album}
          maxEntries={maxEntries}
          onDeleted={onDeleted}
          onNotice={setNotice}
        />
        <AlbumEntriesSection album={album} onNotice={setNotice} />
        <AddEntryForm
          albumId={album.id}
          entries={album.entries}
          maxEntries={maxEntries}
          onNotice={setNotice}
        />
      </section>
    </div>
  );
}

function AlbumDetailHeader({
  album,
  maxEntries,
  onDeleted,
  onNotice,
}: {
  album: AlbumDetail;
  maxEntries: number;
  onDeleted: () => void;
  onNotice: (notice: Notice | null) => void;
}) {
  const [mode, setMode] = useState<'rename' | 'delete' | null>(null);
  const titleId = useId();
  const renamePanelId = useId();
  const deletePanelId = useId();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="break-words font-display text-2xl text-vellum">
            {album.name}
          </h2>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/55">
            {ALBUMS_ROOM.detail.entriesCounter(album.entries.length, maxEntries)}
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button
            type="button"
            className={outlineButtonClass}
            aria-expanded={mode === 'rename'}
            aria-controls={renamePanelId}
            onClick={() => {
              onNotice(null);
              setMode(mode === 'rename' ? null : 'rename');
            }}
          >
            {ALBUMS_ROOM.detail.rename}
          </button>
          <button
            type="button"
            className={outlineButtonClass}
            aria-expanded={mode === 'delete'}
            aria-controls={deletePanelId}
            onClick={() => {
              onNotice(null);
              setMode(mode === 'delete' ? null : 'delete');
            }}
          >
            {ALBUMS_ROOM.detail.delete}
          </button>
        </div>
      </div>

      {mode === 'rename' ? (
        <div id={renamePanelId}>
          <AlbumRenameForm
            albumId={album.id}
            currentName={album.name}
            onNotice={onNotice}
            onDone={() => setMode(null)}
          />
        </div>
      ) : null}

      {mode === 'delete' ? (
        <div id={deletePanelId}>
          <AlbumDeleteConfirm
            albumId={album.id}
            albumName={album.name}
            onNotice={onNotice}
            onDeleted={onDeleted}
            onCancel={() => setMode(null)}
          />
        </div>
      ) : null}
    </div>
  );
}

function AlbumRenameForm({
  albumId,
  currentName,
  onNotice,
  onDone,
}: {
  albumId: string;
  currentName: string;
  onNotice: (notice: Notice | null) => void;
  onDone: () => void;
}) {
  const mutation = useRenameAlbumMutation();
  const [name, setName] = useState(currentName);
  const [localNotice, setLocalNotice] = useState<Notice | null>(null);
  const inputId = useId();
  const validation = normalizeAlbumName(name);
  const liveError =
    name.trim().length > 0 && !validation.ok ? ALBUMS_ROOM.create.tooLong : undefined;

  return (
    <form
      noValidate
      className="space-y-3 rounded-[2px] border border-veil/70 bg-cabinet-sunk/40 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        setLocalNotice(null);
        onNotice(null);
        if (!validation.ok) {
          setLocalNotice({
            tone: 'error',
            message:
              validation.reason === 'EMPTY'
                ? ALBUMS_ROOM.create.emptyName
                : ALBUMS_ROOM.create.tooLong,
          });
          return;
        }
        mutation.mutate(
          { albumId, name: validation.name },
          {
            onSuccess: (album) => {
              onNotice({ tone: 'success', message: ALBUMS_ROOM.detail.renamed(album.name) });
              onDone();
            },
            onError: (error) => {
              setLocalNotice({ tone: 'error', message: albumsErrorMessage(error) });
            },
          },
        );
      }}
    >
      <label
        htmlFor={inputId}
        className="block font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/65"
      >
        {ALBUMS_ROOM.detail.renameLabel}
      </label>
      <input
        id={inputId}
        type="text"
        value={name}
        maxLength={ALBUM_NAME_MAX}
        autoComplete="off"
        onChange={(event) => setName(event.target.value)}
        aria-invalid={liveError ? true : undefined}
        className="h-11 w-full min-w-0 rounded-[2px] border border-veil bg-cabinet px-3 text-[15px] text-vellum outline-none transition-colors duration-150 focus:border-brass focus:ring-2 focus:ring-brass/25"
      />
      <p className="font-mono text-[10px] tabular-nums text-vellum/55">
        {ALBUMS_ROOM.create.count(name.length)}
      </p>
      {liveError ? <p className="text-sm text-oxide">{liveError}</p> : null}
      <NoticeLine notice={localNotice} />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          className={primaryButtonClass}
          disabled={!validation.ok || mutation.isPending}
          aria-busy={mutation.isPending || undefined}
        >
          {mutation.isPending ? ALBUMS_ROOM.detail.renaming : ALBUMS_ROOM.detail.renameSubmit}
        </button>
        <button
          type="button"
          className={outlineButtonClass}
          disabled={mutation.isPending}
          onClick={onDone}
        >
          {ALBUMS_ROOM.detail.renameCancel}
        </button>
      </div>
    </form>
  );
}

function AlbumDeleteConfirm({
  albumId,
  albumName,
  onNotice,
  onDeleted,
  onCancel,
}: {
  albumId: string;
  albumName: string;
  onNotice: (notice: Notice | null) => void;
  onDeleted: () => void;
  onCancel: () => void;
}) {
  const mutation = useDeleteAlbumMutation();
  const [localNotice, setLocalNotice] = useState<Notice | null>(null);
  const titleId = useId();
  const bodyId = useId();

  return (
    <div
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      className="space-y-3 rounded-[2px] border border-oxide/45 bg-oxide/10 p-3"
    >
      <h3 id={titleId} className="font-display text-lg text-oxide">
        {ALBUMS_ROOM.detail.deleteConfirmTitle}
      </h3>
      <p id={bodyId} className="break-words text-sm leading-relaxed text-vellum/75">
        {ALBUMS_ROOM.detail.deleteConfirmBody(albumName)}
      </p>
      <NoticeLine notice={localNotice} />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={outlineButtonClass}
          disabled={mutation.isPending}
          aria-busy={mutation.isPending || undefined}
          onClick={() => {
            setLocalNotice(null);
            onNotice(null);
            mutation.mutate(albumId, {
              onSuccess: () => {
                onNotice({ tone: 'success', message: ALBUMS_ROOM.detail.deleted });
                onDeleted();
              },
              onError: (error) => {
                setLocalNotice({ tone: 'error', message: albumsErrorMessage(error) });
              },
            });
          }}
        >
          {mutation.isPending ? ALBUMS_ROOM.detail.deleting : ALBUMS_ROOM.detail.deleteConfirm}
        </button>
        <button
          type="button"
          className={outlineButtonClass}
          disabled={mutation.isPending}
          onClick={() => {
            setLocalNotice(null);
            onNotice(null);
            onCancel();
          }}
        >
          {ALBUMS_ROOM.detail.deleteCancel}
        </button>
      </div>
    </div>
  );
}

function AlbumEntriesSection({
  album,
  onNotice,
}: {
  album: AlbumDetail;
  onNotice: (notice: Notice | null) => void;
}) {
  const mutation = useRemoveAlbumEntryMutation();
  const titleId = useId();
  const pendingKey =
    mutation.isPending && mutation.variables
      ? entryKey(mutation.variables.category, mutation.variables.refCode)
      : null;

  const remove = (entry: AlbumEntry) => {
    onNotice(null);
    mutation.mutate(
      { albumId: album.id, category: entry.category, refCode: entry.refCode },
      {
        onSuccess: () =>
          onNotice({ tone: 'success', message: ALBUMS_ROOM.detail.removed(entry.nom) }),
        onError: (error) => onNotice({ tone: 'error', message: albumsErrorMessage(error) }),
      },
    );
  };

  return (
    <section aria-labelledby={titleId} className="space-y-3">
      <h3 id={titleId} className="font-display text-lg text-vellum">
        {ALBUMS_ROOM.detail.entriesTitle}
      </h3>

      {album.entries.length === 0 ? (
        <p className="rounded-sheet border border-dashed border-veil bg-cabinet-sunk p-4 text-sm leading-relaxed text-vellum/70">
          {ALBUMS_ROOM.detail.entriesEmpty}
        </p>
      ) : (
        <ul aria-label={ALBUMS_ROOM.detail.entriesAriaLabel} className="grid gap-2 sm:grid-cols-2">
          {album.entries.map((entry) => {
            const key = entryKey(entry.category, entry.refCode);
            const removing = pendingKey === key;
            return (
              <li
                key={key}
                className="min-w-0 rounded-[2px] border border-veil/70 bg-cabinet-sunk p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words font-display text-[16px] leading-snug text-vellum">
                      {entry.nom}
                    </p>
                    <p className="mt-1 break-words font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55">
                      {ALBUM_CATEGORY_LABELS[entry.category]} · {entry.refCode}
                    </p>
                    <p className="mt-2">
                      <span
                        className={`inline-flex items-center rounded-[2px] border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${
                          entry.owned
                            ? 'border-verdigris/50 bg-verdigris/10 text-verdigris'
                            : 'border-oxide/50 bg-oxide/10 text-oxide'
                        }`}
                      >
                        {entry.owned ? ALBUMS_ROOM.detail.owned : ALBUMS_ROOM.detail.notOwned}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    className={outlineButtonClass}
                    aria-label={ALBUMS_ROOM.detail.removeAria(entry.nom)}
                    disabled={mutation.isPending}
                    aria-busy={removing || undefined}
                    onClick={() => remove(entry)}
                  >
                    {removing ? ALBUMS_ROOM.detail.removing : ALBUMS_ROOM.detail.remove}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function buildCandidates(
  category: AlbumCategory,
  needle: string,
  data: {
    regions: ReadonlyArray<{ code: string; nom: string }> | undefined;
    departements: ReadonlyArray<{ code: string; nom: string }> | undefined;
    communes: ReadonlyArray<{ codeInsee: string; nom: string }> | undefined;
    odonymes: ReadonlyArray<{ id: string; nom: string }> | undefined;
    monuments: ReadonlyArray<{ code: string; nom: string }> | undefined;
  },
  searchLength: number,
): AlbumReference[] {
  const matches = (text: string) => needle.length === 0 || normalizeText(text).includes(needle);

  switch (category) {
    case 'REGION':
      return (data.regions ?? [])
        .filter((region) => matches(region.nom))
        .slice(0, SEARCH_RESULT_LIMIT)
        .map((region) => ({ category: 'REGION', refCode: region.code, nom: region.nom }));
    case 'DEPARTEMENT':
      return (data.departements ?? [])
        .filter((departement) => matches(`${departement.nom} ${departement.code}`))
        .slice(0, SEARCH_RESULT_LIMIT)
        .map((departement) => ({
          category: 'DEPARTEMENT',
          refCode: departement.code,
          nom: departement.nom,
        }));
    case 'COMMUNE':
      if (searchLength < SEARCH_MIN_LENGTH) return [];
      return (data.communes ?? []).map((commune) => ({
        category: 'COMMUNE',
        refCode: commune.codeInsee,
        nom: commune.nom,
      }));
    case 'RUE':
      if (searchLength < SEARCH_MIN_LENGTH) return [];
      return (data.odonymes ?? []).map((odonyme) => ({
        category: 'RUE',
        refCode: odonyme.id,
        nom: odonyme.nom,
      }));
    case 'MONUMENT':
      return (data.monuments ?? [])
        .filter((monument) => matches(`${monument.nom} ${monument.code}`))
        .slice(0, SEARCH_RESULT_LIMIT)
        .map((monument) => ({ category: 'MONUMENT', refCode: monument.code, nom: monument.nom }));
    default:
      return [];
  }
}

function referenceQueryState(
  category: AlbumCategory,
  regionsQuery: {
    isPending: boolean;
    isError: boolean;
    error: unknown;
    refetch: () => unknown;
  },
  departementsQuery: {
    isPending: boolean;
    isError: boolean;
    error: unknown;
    refetch: () => unknown;
  },
  communesQuery: {
    isPending: boolean;
    isError: boolean;
    error: unknown;
    refetch: () => unknown;
  },
  odonymesQuery: {
    isPending: boolean;
    isError: boolean;
    error: unknown;
    refetch: () => unknown;
  },
  monumentsQuery: {
    isPending: boolean;
    isError: boolean;
    error: unknown;
    refetch: () => unknown;
  },
) {
  const states = {
    REGION: regionsQuery,
    DEPARTEMENT: departementsQuery,
    COMMUNE: communesQuery,
    RUE: odonymesQuery,
    MONUMENT: monumentsQuery,
  } as const;
  const current = states[category];
  return {
    pending: current.isPending,
    failed: current.isError,
    error: current.error,
    retry: () => {
      void current.refetch();
    },
  };
}

function AddEntryForm({
  albumId,
  entries,
  maxEntries,
  onNotice,
}: {
  albumId: string;
  entries: readonly AlbumEntry[];
  maxEntries: number;
  onNotice: (notice: Notice | null) => void;
}) {
  const mutation = useAddAlbumEntryMutation();
  const [category, setCategory] = useState<AlbumCategory>('COMMUNE');
  const [searchText, setSearchText] = useState('');
  const debouncedSearch = useDebouncedValue(searchText.trim(), SEARCH_DEBOUNCE_MS);
  const categoryId = useId();
  const searchId = useId();

  const isListCategory =
    category === 'REGION' || category === 'DEPARTEMENT' || category === 'MONUMENT';
  const activeSearch = isListCategory || debouncedSearch.length >= SEARCH_MIN_LENGTH;

  const regionsQuery = useQuery({
    ...albumRefRegionsQueryOptions(),
    enabled: category === 'REGION',
  });
  const departementsQuery = useQuery({
    ...albumRefDepartementsQueryOptions(),
    enabled: category === 'DEPARTEMENT',
  });
  const communesQuery = useQuery({
    ...albumRefCommunesQueryOptions(debouncedSearch),
    enabled: category === 'COMMUNE' && debouncedSearch.length >= SEARCH_MIN_LENGTH,
  });
  const odonymesQuery = useQuery({
    ...albumRefOdonymesQueryOptions(debouncedSearch),
    enabled: category === 'RUE' && debouncedSearch.length >= SEARCH_MIN_LENGTH,
  });
  const monumentsQuery = useQuery({
    ...albumMonumentsQueryOptions(),
    enabled: category === 'MONUMENT',
  });

  const candidates = useMemo(
    () =>
      buildCandidates(
        category,
        normalizeText(debouncedSearch),
        {
          regions: regionsQuery.data?.items,
          departements: departementsQuery.data?.items,
          communes: communesQuery.data?.items,
          odonymes: odonymesQuery.data?.items,
          monuments: monumentsQuery.data?.monuments,
        },
        debouncedSearch.length,
      ),
    [
      category,
      debouncedSearch,
      regionsQuery.data,
      departementsQuery.data,
      communesQuery.data,
      odonymesQuery.data,
      monumentsQuery.data,
    ],
  );

  const queryState = referenceQueryState(
    category,
    regionsQuery,
    departementsQuery,
    communesQuery,
    odonymesQuery,
    monumentsQuery,
  );

  const entryKeys = useMemo(
    () => new Set(entries.map((entry) => entryKey(entry.category, entry.refCode))),
    [entries],
  );
  const limitReached = entries.length >= maxEntries;
  const pendingKey =
    mutation.isPending && mutation.variables
      ? entryKey(mutation.variables.category, mutation.variables.refCode)
      : null;

  const addReference = (candidate: AlbumReference) => {
    onNotice(null);
    mutation.mutate(
      { albumId, category: candidate.category, refCode: candidate.refCode },
      {
        onSuccess: () =>
          onNotice({ tone: 'success', message: ALBUMS_ROOM.add.added(candidate.nom) }),
        onError: (error) => onNotice({ tone: 'error', message: albumsErrorMessage(error) }),
      },
    );
  };

  return (
    <section className="space-y-4 border-t border-veil pt-5">
      <h3 className="font-display text-lg text-vellum">{ALBUMS_ROOM.add.title}</h3>

      {limitReached ? (
        <p className="rounded-[2px] border border-brass/40 bg-cabinet-sunk/60 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-brass">
          {ALBUMS_ROOM.add.limitReached}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
        <div>
          <label
            htmlFor={categoryId}
            className="block font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/65"
          >
            {ALBUMS_ROOM.add.categoryLabel}
          </label>
          <select
            id={categoryId}
            value={category}
            onChange={(event) => {
              const next = event.target.value;
              if (isAlbumCategory(next)) {
                setCategory(next);
                setSearchText('');
                onNotice(null);
              }
            }}
            className="mt-1.5 h-11 w-full min-w-0 rounded-[2px] border border-veil bg-cabinet-sunk px-3 text-[15px] text-vellum outline-none transition-colors duration-150 focus:border-brass focus:ring-2 focus:ring-brass/25"
          >
            {ALBUM_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {ALBUM_CATEGORY_LABELS[value]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={searchId}
            className="block font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/65"
          >
            {ALBUMS_ROOM.add.searchLabel}
          </label>
          <input
            id={searchId}
            type="search"
            value={searchText}
            placeholder={ALBUMS_ROOM.add.searchPlaceholder(category)}
            autoComplete="off"
            onChange={(event) => setSearchText(event.target.value)}
            className="mt-1.5 h-11 w-full min-w-0 rounded-[2px] border border-veil bg-cabinet-sunk px-3 text-[15px] text-vellum outline-none transition-colors duration-150 placeholder:text-vellum/55 focus:border-brass focus:ring-2 focus:ring-brass/25"
          />
          <p className="mt-1.5 font-mono text-[10px] text-vellum/55">
            {isListCategory ? ALBUMS_ROOM.add.listHint : ALBUMS_ROOM.add.searchHint}
          </p>
        </div>
      </div>

      {activeSearch ? (
        <AddEntryResults
          candidates={candidates}
          entriesByKey={entryKeys}
          pending={queryState.pending}
          failed={queryState.failed}
          error={queryState.error}
          onRetry={queryState.retry}
          busy={mutation.isPending}
          pendingKey={pendingKey}
          limitReached={limitReached}
          onAdd={addReference}
        />
      ) : null}
    </section>
  );
}

function AddEntryResults({
  candidates,
  entriesByKey,
  pending,
  failed,
  error,
  onRetry,
  busy,
  pendingKey,
  limitReached,
  onAdd,
}: {
  candidates: readonly AlbumReference[];
  entriesByKey: ReadonlySet<string>;
  pending: boolean;
  failed: boolean;
  error: unknown;
  onRetry: () => void;
  busy: boolean;
  pendingKey: string | null;
  limitReached: boolean;
  onAdd: (candidate: AlbumReference) => void;
}) {
  if (pending) {
    return <p className="text-sm text-vellum/60">{ALBUMS_ROOM.add.searching}</p>;
  }

  if (failed) {
    return (
      <div className="space-y-2">
        <FormError message={ALBUMS_ROOM.add.searchError} />
        {error ? <p className="text-sm text-vellum/70">{albumsErrorMessage(error)}</p> : null}
        <button type="button" className={outlineButtonClass} onClick={onRetry}>
          {ALBUMS_ROOM.retry}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p
        aria-live="polite"
        className="font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55"
      >
        {candidates.length === 0
          ? ALBUMS_ROOM.add.searchEmpty
          : ALBUMS_ROOM.add.results(candidates.length)}
      </p>
      {candidates.length > 0 ? (
        <ul className="max-h-72 space-y-1 overflow-y-auto rounded-[2px] border border-veil bg-cabinet-sunk p-1">
          {candidates.map((candidate) => (
            <AddEntryResultRow
              key={entryKey(candidate.category, candidate.refCode)}
              candidate={candidate}
              already={entriesByKey.has(entryKey(candidate.category, candidate.refCode))}
              adding={pendingKey === entryKey(candidate.category, candidate.refCode)}
              disabled={
                entriesByKey.has(entryKey(candidate.category, candidate.refCode)) ||
                limitReached ||
                busy
              }
              onAdd={onAdd}
            />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function AddEntryResultRow({
  candidate,
  already,
  adding,
  disabled,
  onAdd,
}: {
  candidate: AlbumReference;
  already: boolean;
  adding: boolean;
  disabled: boolean;
  onAdd: (candidate: AlbumReference) => void;
}) {
  const categoryLabel = ALBUM_CATEGORY_LABELS[candidate.category];
  let label: string = ALBUMS_ROOM.add.add;
  if (already) label = ALBUMS_ROOM.add.already;
  else if (adding) label = ALBUMS_ROOM.add.adding;

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] px-2 py-1.5">
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[14px] text-vellum">{candidate.nom}</span>
        <span className="mt-0.5 block break-words font-mono text-[10px] uppercase tracking-[0.12em] text-vellum/55">
          {categoryLabel} · {candidate.refCode}
        </span>
      </span>
      <button
        type="button"
        className={outlineButtonClass}
        aria-label={ALBUMS_ROOM.add.addAria(candidate.nom, categoryLabel)}
        disabled={disabled}
        aria-busy={adding || undefined}
        onClick={() => onAdd(candidate)}
      >
        {label}
      </button>
    </li>
  );
}
