import { PASSPORT_NOTE_MAX, type PassportEntry, type PassportStats } from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Navigate } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { FormError } from '../components/form-error';
import { outlineButtonClass, primaryButtonClass } from '../components/ui/button-classes';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import { PASSPORT, PASSPORT_ERRORS } from '../content/passport';
import {
  type CommuneSearchItem,
  passportCommuneSearchQueryOptions,
  passportErrorMessage,
  passportQueryOptions,
  useDeletePassportEntryMutation,
  useUpsertPassportEntryMutation,
} from '../lib/passport';
import { useSessionState } from '../lib/session';

interface Notice {
  readonly tone: 'success' | 'error';
  readonly message: string;
}

interface SelectedCommune {
  readonly codeInsee: string;
  readonly nom: string;
}

const longDateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

function formatVisitDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : longDateFormatter.format(date);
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

export const Route = createFileRoute('/passeport')({
  component: PasseportPage,
});

function PasseportPage() {
  const session = useSessionState();

  return (
    <section>
      <header>
        <p className="salon-eyebrow">{PASSPORT.eyebrow}</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
          {PASSPORT.title}
        </h1>
        <div className="brass-rule mt-5 w-24" />
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-vellum/70">
          {PASSPORT.subtitle}
        </p>
      </header>

      <div className="mt-8">
        {session.status === 'loading' ? (
          <p className="text-sm text-vellum/70">{PASSPORT.loadingSession}</p>
        ) : session.status === 'unavailable' ? (
          <SessionUnavailable onRetry={session.retry} />
        ) : session.status === 'anonymous' ? (
          <Navigate to="/login" replace />
        ) : session.isGuest ? (
          <Navigate to="/decouverte" replace />
        ) : (
          <PasseportBody />
        )}
      </div>
    </section>
  );
}

function PasseportBody() {
  const query = useQuery(passportQueryOptions());
  const [editing, setEditing] = useState<PassportEntry | null>(null);

  if (query.isPending) {
    return <p className="text-sm text-vellum/70">{PASSPORT.loading}</p>;
  }

  if (query.isError) {
    return (
      <div className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-5">
        <FormError message={PASSPORT.errorTitle} />
        <p className="text-sm text-vellum/70">{passportErrorMessage(query.error)}</p>
        <button type="button" className={outlineButtonClass} onClick={() => void query.refetch()}>
          {PASSPORT.retry}
        </button>
      </div>
    );
  }

  const { entries, stats, maxEntries } = query.data;

  return (
    <div className="space-y-8">
      <PassportStatsSection stats={stats} count={entries.length} maxEntries={maxEntries} />
      <PassportForm
        key={editing?.codeInsee ?? 'new'}
        editing={editing}
        onFinished={() => setEditing(null)}
      />
      <PassportEntryList
        entries={entries}
        onEdit={setEditing}
        onEntryRemoved={(codeInsee) => {
          if (editing?.codeInsee === codeInsee) setEditing(null);
        }}
      />
    </div>
  );
}

function PassportStatsSection({
  stats,
  count,
  maxEntries,
}: {
  stats: PassportStats;
  count: number;
  maxEntries: number;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="rounded-sheet border border-veil bg-cabinet-raised p-4 md:p-6"
    >
      <h2 id={titleId} className="font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/60">
        {PASSPORT.statsTitle}
      </h2>
      <div className="mt-4 grid grid-cols-3 gap-2 md:gap-4">
        <p className="min-w-0 break-words font-display text-xl tabular-nums text-brass md:text-3xl">
          {PASSPORT.communes(stats.communes)}
        </p>
        <p className="min-w-0 break-words font-display text-xl tabular-nums text-vellum md:text-3xl">
          {PASSPORT.departements(stats.departements)}
        </p>
        <p className="min-w-0 break-words font-display text-xl tabular-nums text-vellum md:text-3xl">
          {PASSPORT.regions(stats.regions)}
        </p>
      </div>
      <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55">
        {PASSPORT.maxHint} ({count} / {maxEntries})
      </p>
    </section>
  );
}

function CommuneSearchResults({
  items,
  isPending,
  isError,
  error,
  onSelect,
}: {
  items: readonly CommuneSearchItem[];
  isPending: boolean;
  isError: boolean;
  error: unknown;
  onSelect: (item: CommuneSearchItem) => void;
}) {
  if (isPending) return <p className="text-sm text-vellum/60">{PASSPORT.searching}</p>;
  if (isError) return <FormError message={passportErrorMessage(error)} />;
  if (items.length === 0) return <p className="text-sm text-vellum/60">{PASSPORT.searchEmpty}</p>;

  return (
    <ul className="max-h-60 space-y-1 overflow-y-auto rounded-[2px] border border-veil bg-cabinet-sunk p-1">
      {items.map((item) => (
        <li key={item.codeInsee}>
          <button
            type="button"
            onClick={() => onSelect(item)}
            className="press flex min-h-11 w-full items-center justify-between gap-2 rounded-[2px] px-2 text-left text-[14px] text-vellum hover:bg-cabinet-raised focus-visible:outline-2 focus-visible:outline-brass"
          >
            <span className="min-w-0 break-words">{item.nom}</span>
            <span aria-hidden="true" className="shrink-0 font-mono text-[10px] text-vellum/50">
              {item.codeInsee}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function CommuneSearchPicker({ onSelect }: { onSelect: (commune: SelectedCommune) => void }) {
  const [searchText, setSearchText] = useState('');
  const searchQuery = useQuery(passportCommuneSearchQueryOptions(searchText));
  const searchId = useId();

  return (
    <div>
      <label
        htmlFor={searchId}
        className="block font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/65"
      >
        {PASSPORT.searchLabel}
      </label>
      <input
        id={searchId}
        type="search"
        value={searchText}
        placeholder={PASSPORT.searchPlaceholder}
        autoComplete="off"
        onChange={(event) => setSearchText(event.target.value)}
        className="mt-1.5 h-11 w-full min-w-0 rounded-[2px] border border-veil bg-cabinet-sunk px-3 text-[15px] text-vellum outline-none transition-colors duration-150 placeholder:text-vellum/55 focus:border-brass focus:ring-2 focus:ring-brass/25"
      />
      <p className="mt-1.5 font-mono text-[10px] text-vellum/55">{PASSPORT.searchHint}</p>
      {searchText.trim().length >= 2 ? (
        <div className="mt-2">
          <CommuneSearchResults
            items={searchQuery.data ?? []}
            isPending={searchQuery.isPending}
            isError={searchQuery.isError}
            error={searchQuery.error}
            onSelect={(item) => onSelect({ codeInsee: item.codeInsee, nom: item.nom })}
          />
        </div>
      ) : null}
    </div>
  );
}

function PassportForm({
  editing,
  onFinished,
}: {
  editing: PassportEntry | null;
  onFinished: () => void;
}) {
  const titleId = useId();
  const dateId = useId();
  const noteId = useId();
  const upsertMutation = useUpsertPassportEntryMutation();
  const [selected, setSelected] = useState<SelectedCommune | null>(
    editing ? { codeInsee: editing.codeInsee, nom: editing.nom } : null,
  );
  const [visitedOn, setVisitedOn] = useState(editing?.visitedOn ?? '');
  const [note, setNote] = useState(editing?.note ?? '');
  const [notice, setNotice] = useState<Notice | null>(null);

  const submit = () => {
    if (!selected) {
      setNotice({ tone: 'error', message: PASSPORT_ERRORS.invalidSelection });
      return;
    }
    if (!visitedOn) {
      setNotice({ tone: 'error', message: PASSPORT_ERRORS.dateRequired });
      return;
    }
    setNotice(null);
    const wasEditing = editing !== null;
    upsertMutation.mutate(
      { codeInsee: selected.codeInsee, visitedOn, note: note.trim() || null },
      {
        onSuccess: (result) => {
          setNotice({
            tone: 'success',
            message: wasEditing
              ? PASSPORT.updated(result.entry.nom)
              : PASSPORT.added(result.entry.nom),
          });
          setSelected(null);
          setVisitedOn('');
          setNote('');
          onFinished();
        },
        onError: (error) => {
          setNotice({ tone: 'error', message: passportErrorMessage(error) });
        },
      },
    );
  };

  const submitLabel = upsertMutation.isPending
    ? PASSPORT.saving
    : editing
      ? PASSPORT.save
      : PASSPORT.add;

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-sheet border border-veil bg-cabinet-raised p-4 md:p-6"
    >
      <h2 id={titleId} className="font-display text-xl text-vellum">
        {editing ? PASSPORT.formTitleEdit : PASSPORT.formTitleAdd}
      </h2>

      <form
        noValidate
        className="mt-5 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {selected ? (
          <div className="rounded-[2px] border border-veil/70 bg-cabinet-sunk px-3 py-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/55">
              {PASSPORT.selectedLabel}
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 break-words text-[15px] text-vellum">{selected.nom}</p>
              <button
                type="button"
                className="press inline-flex min-h-11 items-center font-mono text-[10px] uppercase tracking-[0.14em] text-brass hover:text-brass-pale"
                onClick={() => setSelected(null)}
              >
                {PASSPORT.changeCommune}
              </button>
            </div>
          </div>
        ) : (
          <CommuneSearchPicker onSelect={(commune) => setSelected(commune)} />
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor={dateId}
              className="block font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/65"
            >
              {PASSPORT.dateLabel}
            </label>
            <input
              id={dateId}
              type="date"
              value={visitedOn}
              onChange={(event) => setVisitedOn(event.target.value)}
              className="mt-1.5 h-11 w-full min-w-0 rounded-[2px] border border-veil bg-cabinet-sunk px-3 text-[15px] text-vellum outline-none transition-colors duration-150 focus:border-brass focus:ring-2 focus:ring-brass/25"
            />
          </div>

          <div>
            <label
              htmlFor={noteId}
              className="block font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/65"
            >
              {PASSPORT.noteLabel}
            </label>
            <textarea
              id={noteId}
              rows={3}
              maxLength={PASSPORT_NOTE_MAX}
              value={note}
              placeholder={PASSPORT.notePlaceholder}
              onChange={(event) => setNote(event.target.value)}
              className="mt-1.5 w-full min-w-0 rounded-[2px] border border-veil bg-cabinet-sunk px-3 py-2 text-[15px] leading-relaxed text-vellum outline-none transition-colors duration-150 placeholder:text-vellum/55 focus:border-brass focus:ring-2 focus:ring-brass/25"
            />
            <p className="mt-1.5 text-right font-mono text-[10px] tabular-nums text-vellum/55">
              {PASSPORT.noteCount(note.length)}
            </p>
          </div>
        </div>

        <NoticeLine notice={notice} />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className={primaryButtonClass}
            disabled={upsertMutation.isPending}
            aria-busy={upsertMutation.isPending || undefined}
          >
            {submitLabel}
          </button>
          {editing ? (
            <button
              type="button"
              className={outlineButtonClass}
              onClick={() => {
                setNotice(null);
                onFinished();
              }}
            >
              {PASSPORT.cancelEdit}
            </button>
          ) : null}
        </div>
      </form>
    </section>
  );
}

function PassportEntryList({
  entries,
  onEdit,
  onEntryRemoved,
}: {
  entries: readonly PassportEntry[];
  onEdit: (entry: PassportEntry) => void;
  onEntryRemoved: (codeInsee: string) => void;
}) {
  const deleteMutation = useDeletePassportEntryMutation();
  const [notice, setNotice] = useState<Notice | null>(null);

  return (
    <section className="rounded-sheet border border-veil bg-cabinet-raised p-4 md:p-6">
      <h2 className="font-display text-xl text-vellum">{PASSPORT.listTitle}</h2>
      <div className="mt-4">
        <NoticeLine notice={notice} />
      </div>
      {entries.length === 0 ? (
        <p className="mt-3 rounded-sheet border border-dashed border-veil bg-cabinet-sunk p-4 text-sm leading-relaxed text-vellum/70">
          {PASSPORT.listEmpty}
        </p>
      ) : (
        <ul aria-label={PASSPORT.listAriaLabel} className="mt-3 space-y-3">
          {entries.map((entry) => {
            const deleting =
              deleteMutation.isPending && deleteMutation.variables === entry.codeInsee;
            return (
              <li
                key={entry.codeInsee}
                className="rounded-sheet border border-veil/70 bg-cabinet-sunk p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="break-words font-display text-lg text-vellum">{entry.nom}</h3>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/60">
                      {entry.departementNom} · {entry.regionNom}
                    </p>
                    <p className="mt-1 font-mono text-[11px] tabular-nums text-brass">
                      {formatVisitDate(entry.visitedOn)}
                    </p>
                    {entry.note ? (
                      <p className="mt-2 break-words text-sm leading-relaxed text-vellum/75">
                        {entry.note}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className={outlineButtonClass}
                      aria-label={PASSPORT.editAria(entry.nom)}
                      onClick={() => onEdit(entry)}
                    >
                      {PASSPORT.edit}
                    </button>
                    <button
                      type="button"
                      className={outlineButtonClass}
                      aria-label={PASSPORT.deleteAria(entry.nom)}
                      disabled={deleting}
                      onClick={() => {
                        setNotice(null);
                        deleteMutation.mutate(entry.codeInsee, {
                          onSuccess: (result) => {
                            setNotice({
                              tone: 'success',
                              message: result.deleted ? PASSPORT.deleted(entry.nom) : '',
                            });
                            onEntryRemoved(entry.codeInsee);
                          },
                          onError: (error) => {
                            setNotice({ tone: 'error', message: passportErrorMessage(error) });
                          },
                        });
                      }}
                    >
                      {deleting ? PASSPORT.deleting : PASSPORT.delete}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
