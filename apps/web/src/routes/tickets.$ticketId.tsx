import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate, useNavigate } from '@tanstack/react-router';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../components/button';
import { FormError } from '../components/form-error';
import { RevealedCell } from '../components/revealed-cell';
import { RevealedCellModal } from '../components/revealed-cell-modal';
import { ScratchCell } from '../components/scratch-cell';
import { Card } from '../components/ui/Card';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import { Sheet } from '../components/ui/sheet';
import { COLLECTION } from '../content/collection';
import {
  bilanPepiteLabel,
  CATEGORY_LABELS,
  lockedCellLabel,
  missedTreasureCellLabel,
  PANEL_CONTENT,
  revealAnnouncement,
  STATUS_LABELS,
  scrapesLabel,
  TICKET,
} from '../content/tickets';
import { atlasSearchForCard } from '../lib/atlas';
import { readStoredFlag, SOUND_PREFERENCE_KEY, writeStoredFlag } from '../lib/preferences';
import { playRevealFeedback } from '../lib/reveal-feedback';
import { setScratchAudioEnabled } from '../lib/scratch-audio';
import { type CellResetSignals, incrementCellResetSignal } from '../lib/scratch-cell-state';
import { useSessionState } from '../lib/session';
import {
  collectionStatsQueryKey,
  createTicket,
  currentTicketQueryOptions,
  scratchTicketCell,
  type Ticket,
  TicketApiError,
  type TicketCell,
  ticketErrorMessage,
  ticketQueryKey,
} from '../lib/tickets';

export const Route = createFileRoute('/tickets/$ticketId')({
  component: TicketPage,
});

const scoreFormatter = new Intl.NumberFormat('fr-FR');
const TREASURE_HEADING_ID = 'pepite-decouverte-nom';

function TicketPage() {
  const { ticketId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const session = useSessionState();
  const ticketQuery = useQuery(currentTicketQueryOptions);
  const firedCells = useRef(new Set<number>());
  const gridRef = useRef<HTMLFieldSetElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<TicketCell | null>(null);
  const [openCell, setOpenCell] = useState<TicketCell | null>(null);
  const [resetSignals, setResetSignals] = useState<CellResetSignals>({});
  const closeCell = useCallback(() => setOpenCell(null), []);
  const [sound, setSound] = useState(() => readStoredFlag(SOUND_PREFERENCE_KEY, false));
  const celebrationOpen = celebration !== null;

  // Le commutateur du son n'a qu'un propriétaire : cette route. Une case qui se
  // démonte ne doit jamais l'éteindre pour tout le ticket. C'est aussi le seul
  // endroit qui réconcilie la préférence stockée avec le graphe audio.
  useEffect(() => {
    setScratchAudioEnabled(sound);
    writeStoredFlag(SOUND_PREFERENCE_KEY, sound);
    return () => setScratchAudioEnabled(false);
  }, [sound]);

  useEffect(() => {
    if (!celebrationOpen) return;
    closeButtonRef.current?.focus();
    return () => {
      gridRef.current?.focus();
    };
  }, [celebrationOpen]);

  const mutation = useMutation({
    mutationFn: (variables: { ticketId: string; cellIndex: number }) =>
      scratchTicketCell(variables.ticketId, variables.cellIndex),
    onSuccess: (data, variables) => {
      queryClient.setQueryData(ticketQueryKey, data.ticket);
      void queryClient.invalidateQueries({ queryKey: collectionStatsQueryKey });
      // Un bordereau soldé vient d'être commité par le serveur : la réponse fait
      // foi. Revalider `current` ne rendrait rien — la route filtre sur `ACTIVE`
      // et répond 404, donc `null` — et remplacerait la planche par la carte
      // vide d'un compte neuf.
      invaliderBordereauActif(data, queryClient);
      const annonce = annonceRevelation(data, variables.cellIndex);
      if (annonce) setAnnouncement(annonce);
      const primaire = data.revealed.find((cell) => cell.index === variables.cellIndex);
      if (primaire?.card) playRevealFeedback(primaire.card.rarity);
      const pepite = pepiteRevelee(data);
      if (pepite) setCelebration(pepite);
    },
    onError: (_error, variables) => {
      firedCells.current.delete(variables.cellIndex);
      setResetSignals((previous) => incrementCellResetSignal(previous, variables.cellIndex));
    },
  });

  const createMutation = useMutation({
    mutationFn: () => createTicket(),
    onSuccess: (ticket) => {
      queryClient.setQueryData(ticketQueryKey, ticket);
      void navigate({ to: '/tickets/$ticketId', params: { ticketId: ticket.id } });
    },
    onError: (error) => {
      invaliderSiBordereauActif(error, queryClient);
    },
  });

  if (session.status === 'loading') {
    return <p className="text-vellum/70">{TICKET.loadingSession}</p>;
  }
  if (session.status === 'unavailable') {
    return <SessionUnavailable onRetry={session.retry} />;
  }
  if (session.status === 'anonymous') {
    return <Navigate to="/login" />;
  }

  if (ticketQuery.isPending) {
    return <LoadingBoard />;
  }

  if (ticketQuery.isError) {
    return (
      <EtatErreurTicket
        message={ticketErrorMessage(ticketQuery.error)}
        onRetry={() => void ticketQuery.refetch()}
      />
    );
  }

  const ticket = ticketQuery.data ?? null;

  if (!ticket) {
    return (
      <EtatVideTicket
        error={createMutation.error}
        isPending={createMutation.isPending}
        onCreate={() => createMutation.mutate()}
      />
    );
  }

  if (ticket.id !== ticketId) {
    return <BordereauNonCourant ticketId={ticket.id} />;
  }

  const handleReveal = (cellIndex: number) => {
    if (firedCells.current.has(cellIndex)) return;
    firedCells.current.add(cellIndex);
    mutation.mutate({ ticketId, cellIndex });
  };

  const isScratchable = ticket.status === 'ACTIVE' && ticket.scrapesRemaining > 0;
  const revealedCells = ticket.cells.filter((cell) => cell.revealed);
  const remaining = ticket.scrapesRemaining;
  const pinsLabel = scrapesLabel(remaining);
  const treasure = ticket.cells.find((cell) => cell.revealed && cell.kind === 'TREASURE');
  const treasureCard = cartePepite(treasure);
  const celebratedCard = cartePepite(celebration);
  const bilanPepite =
    ticket.status === 'EXHAUSTED'
      ? bilanPepiteLabel(ticket.treasureFound, ticket.treasureIndex)
      : null;
  const missedTreasureIndex =
    ticket.status === 'EXHAUSTED' && !ticket.treasureFound ? ticket.treasureIndex : null;

  return (
    <section className="space-y-6">
      <EnteteReleve sousTitre={TICKET.subtitle} />

      <PanneauSolde
        visible={ticket.status === 'EXHAUSTED'}
        bilan={bilanPepite}
        error={createMutation.error}
        isPending={createMutation.isPending}
        onCreate={() => createMutation.mutate()}
      />

      <IndicateurCoups remaining={remaining} label={pinsLabel} />

      <FormError message={messageErreur(mutation.error)} />

      <div className="mx-auto w-full max-w-2xl rounded-sheet border border-veil bg-cabinet-raised p-4 shadow-lifted md:p-6">
        <div className="vellum rounded-sheet p-4 md:p-5">
          <EnteteGrille
            status={ticket.status}
            son={sound}
            onBasculerSon={() => setSound((value) => !value)}
          />
          <AideDistances />
          <GrilleGratte
            gridRef={gridRef}
            cells={ticket.cells}
            grattable={isScratchable}
            treasureIndex={missedTreasureIndex}
            son={sound}
            enAttente={mutation.isPending}
            indexEnAttente={mutation.variables?.cellIndex}
            resetSignals={resetSignals}
            onReveal={handleReveal}
            onOpen={setOpenCell}
          />
        </div>

        <NoteRenovation enCours={ticket.renovationPending} />

        <LiensPepite card={treasureCard} masque={celebrationOpen} />

        <div className="brass-rule my-4" />

        <CarnetBord cells={revealedCells} />
      </div>

      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>

      <CelebrationPepite
        card={celebratedCard}
        onClose={() => setCelebration(null)}
        closeButtonRef={closeButtonRef}
      />

      {openCell ? <RevealedCellModal cell={openCell} onClose={closeCell} /> : null}
    </section>
  );
}

type ResultatGratte = Awaited<ReturnType<typeof scratchTicketCell>>;
type CartePepite = ReturnType<typeof cartePepite>;

function invaliderBordereauActif(resultat: ResultatGratte, queryClient: QueryClient): void {
  if (resultat.ticket.status === 'ACTIVE') {
    void queryClient.invalidateQueries({ queryKey: ticketQueryKey });
  }
}

function invaliderSiBordereauActif(error: Error, queryClient: QueryClient): void {
  if (error instanceof TicketApiError && error.code === 'TICKET_ALREADY_ACTIVE') {
    void queryClient.invalidateQueries({ queryKey: ticketQueryKey });
  }
}

function annonceRevelation(resultat: ResultatGratte, cellIndex: number): string | null {
  const primary = resultat.revealed.find((cell) => cell.index === cellIndex);
  if (!primary) return null;
  return revealAnnouncement(cellIndex, cellDisplayName(primary));
}

function pepiteRevelee(resultat: ResultatGratte): TicketCell | null {
  if (!resultat.effects.includes('TREASURE_FOUND')) return null;
  return resultat.revealed.find((cell) => cell.kind === 'TREASURE') ?? null;
}

function cartePepite(cell: TicketCell | null | undefined) {
  if (cell?.kind !== 'TREASURE') return null;
  return cell.card;
}

function messageErreur(error: Error | null | undefined): string | null {
  if (!error) return null;
  return error.message;
}

function EnteteReleve({
  sousTitre,
  titreCompact = false,
}: {
  sousTitre?: string;
  titreCompact?: boolean;
}) {
  return (
    <header className="space-y-3">
      <p className="salon-eyebrow">SALLE I · LE RELEVÉ</p>
      <h1
        className={
          titreCompact
            ? 'font-display text-3xl text-vellum'
            : 'font-display text-3xl text-vellum sm:text-4xl'
        }
      >
        {TICKET.title}
      </h1>
      <div className="brass-rule w-24" />
      {sousTitre ? (
        <p className="max-w-xl text-sm leading-relaxed text-vellum/70">{sousTitre}</p>
      ) : null}
    </header>
  );
}

function EtatErreurTicket({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <section className="space-y-4">
      <EnteteReleve titreCompact />
      <FormError message={message} />
      <Button onClick={onRetry}>{TICKET.retry}</Button>
    </section>
  );
}

function EtatVideTicket({
  error,
  isPending,
  onCreate,
}: {
  error: Error | null;
  isPending: boolean;
  onCreate: () => void;
}) {
  return (
    <section className="space-y-6">
      <EnteteReleve />
      <div className="vellum mx-auto w-full max-w-2xl rounded-sheet p-6">
        <h2 className="font-display text-2xl text-ink">{TICKET.emptyTitle}</h2>
        <p className="mt-2 text-sm text-ink-soft">{TICKET.emptyDescription}</p>
        <FormError message={messageErreur(error)} />
        <Button
          className="mt-5 border-2 border-brass bg-brass text-cabinet shadow-brass hover:bg-brass-pale"
          isPending={isPending}
          onClick={onCreate}
        >
          {TICKET.getTicket}
        </Button>
      </div>
    </section>
  );
}

function BordereauNonCourant({ ticketId }: { ticketId: string }) {
  return (
    <section className="space-y-4">
      <EnteteReleve />
      <p className="text-vellum/70">{TICKET.notCurrent}</p>
      <Link
        to="/tickets/$ticketId"
        params={{ ticketId }}
        className="inline-flex items-center justify-center rounded-sm border-2 border-brass bg-brass px-4 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-cabinet shadow-brass transition-colors duration-150 hover:bg-brass-pale"
      >
        {TICKET.goToCurrent}
      </Link>
    </section>
  );
}

function PanneauSolde({
  visible,
  bilan,
  error,
  isPending,
  onCreate,
}: {
  visible: boolean;
  bilan: string | null;
  error: Error | null;
  isPending: boolean;
  onCreate: () => void;
}) {
  if (!visible) return null;
  return (
    <div className="vellum mx-auto w-full max-w-2xl rounded-sheet p-6">
      <h2 className="font-display text-2xl text-ink">Ce bordereau est soldé.</h2>
      <p className="mt-2 text-sm text-ink-soft">{TICKET.exhaustedDescription}</p>
      {bilan ? <p className="mt-3 text-sm font-medium text-ink">{bilan}</p> : null}
      <FormError message={messageErreur(error)} />
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <Button
          className="border-2 border-brass bg-brass text-cabinet shadow-brass hover:bg-brass-pale"
          isPending={isPending}
          onClick={onCreate}
        >
          {TICKET.newTicket}
        </Button>
        <Link
          to="/collection"
          className="font-mono text-[10px] uppercase tracking-[0.2em] text-brass-deep underline decoration-brass/40 underline-offset-4 transition-colors duration-150 hover:text-ink"
        >
          {COLLECTION.title}
        </Link>
        <Link
          to="/atlas"
          search={{}}
          className="font-mono text-[10px] uppercase tracking-[0.2em] text-brass-deep underline decoration-brass/40 underline-offset-4 transition-colors duration-150 hover:text-ink"
        >
          {TICKET.atlasLink}
        </Link>
      </div>
    </div>
  );
}

function IndicateurCoups({ remaining, label }: { remaining: number; label: string }) {
  return (
    <div className="mx-auto flex w-full max-w-2xl items-center justify-end gap-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/70">{label}</p>
      <span aria-hidden="true" className="flex items-center gap-2">
        {[0, 1, 2, 3].map((pin) => (
          <span
            key={pin}
            className={[
              'h-2 w-2 rounded-full',
              pin < remaining ? 'bg-brass shadow-brass' : 'border border-brass/35',
            ].join(' ')}
          />
        ))}
      </span>
    </div>
  );
}

function EnteteGrille({
  status,
  son,
  onBasculerSon,
}: {
  status: Ticket['status'];
  son: boolean;
  onBasculerSon: () => void;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-faint">
        Grille topographique
      </p>
      <div className="flex items-center gap-2">
        <StatusBadge status={status} />
        <BoutonSon son={son} onBasculer={onBasculerSon} />
      </div>
    </div>
  );
}

function BoutonSon({ son, onBasculer }: { son: boolean; onBasculer: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={son}
      aria-label={son ? TICKET.soundOff : TICKET.soundOn}
      onClick={onBasculer}
      className={[
        'inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-sm border transition-colors duration-150',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-vellum',
        son ? 'border-brass text-brass' : 'border-brass/35 text-ink-faint hover:border-brass/70',
      ].join(' ')}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        aria-hidden="true"
        className="h-4 w-4"
      >
        <path d="M4 9.5h3l4-3.5v12l-4-3.5H4z" />
        {son ? <path d="M15.5 9.2a3.6 3.6 0 0 1 0 5.6" /> : <path d="M18 6 6 18" />}
      </svg>
    </button>
  );
}

const DISTANCE_EXAMPLE_ROWS = [
  [4, 3, 2, 3],
  [3, 2, 1, 2],
  [2, 1, 0, 1],
  [3, 2, 1, 2],
] as const;

const DISTANCE_EXAMPLE_CELLS = DISTANCE_EXAMPLE_ROWS.flatMap((row, rowIndex) =>
  row.map((distance, colIndex) => ({ id: `${rowIndex}-${colIndex}`, distance })),
);

function AideDistances() {
  return (
    <aside
      aria-label={TICKET.distanceHelpAriaLabel}
      className="mb-4 rounded-[2px] border border-brass/30 bg-brass/[0.06] p-3"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-soft">
            {TICKET.distanceHelpTitle}
          </p>
          <p className="mt-1 text-sm leading-snug text-ink-soft">{TICKET.distanceHelpBody}</p>
        </div>
        <figure
          aria-label={TICKET.distanceHelpExampleLabel}
          className="flex shrink-0 flex-col items-center gap-1 self-start sm:self-center"
        >
          <div aria-hidden="true" className="grid grid-cols-4 gap-1">
            {DISTANCE_EXAMPLE_CELLS.map((cell) => (
              <span
                key={cell.id}
                className={[
                  'flex h-6 w-6 items-center justify-center rounded-[2px] border font-mono text-[11px]',
                  cell.distance === 0
                    ? 'border-brass bg-brass font-semibold text-cabinet'
                    : 'border-ink/15 bg-ink/[0.03] text-ink-soft',
                ].join(' ')}
              >
                {cell.distance}
              </span>
            ))}
          </div>
          <figcaption className="font-mono text-[11px] text-ink-soft">
            {TICKET.distanceHelpExampleCaption}
          </figcaption>
        </figure>
      </div>
    </aside>
  );
}

function GrilleGratte({
  gridRef,
  cells,
  grattable,
  treasureIndex,
  son,
  enAttente,
  indexEnAttente,
  resetSignals,
  onReveal,
  onOpen,
}: {
  gridRef: RefObject<HTMLFieldSetElement | null>;
  cells: readonly TicketCell[];
  grattable: boolean;
  treasureIndex: number | null;
  son: boolean;
  enAttente: boolean;
  indexEnAttente: number | undefined;
  resetSignals: CellResetSignals;
  onReveal: (cellIndex: number) => void;
  onOpen: (cell: TicketCell) => void;
}) {
  return (
    <fieldset
      ref={gridRef}
      tabIndex={-1}
      className="grid grid-cols-4 gap-1.5 overscroll-none outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass md:gap-3"
      aria-label={TICKET.gridAriaLabel}
    >
      {cells.map((cell) => (
        <CelluleGrille
          key={cell.index}
          cell={cell}
          grattable={grattable}
          treasureIndex={treasureIndex}
          son={son}
          enAttente={enAttente}
          indexEnAttente={indexEnAttente}
          resetSignal={resetSignals[cell.index] ?? 0}
          onReveal={onReveal}
          onOpen={onOpen}
        />
      ))}
    </fieldset>
  );
}

function CelluleGrille({
  cell,
  grattable,
  treasureIndex,
  son,
  enAttente,
  indexEnAttente,
  resetSignal,
  onReveal,
  onOpen,
}: {
  cell: TicketCell;
  grattable: boolean;
  treasureIndex: number | null;
  son: boolean;
  enAttente: boolean;
  indexEnAttente: number | undefined;
  resetSignal: number;
  onReveal: (cellIndex: number) => void;
  onOpen: (cell: TicketCell) => void;
}) {
  if (cell.revealed) {
    return <RevealedCell cell={cell} onOpen={onOpen} />;
  }
  if (grattable) {
    return (
      <ScratchCell
        index={cell.index}
        sound={son}
        pending={enAttente && indexEnAttente === cell.index}
        resetSignal={resetSignal}
        onReveal={onReveal}
      />
    );
  }
  if (treasureIndex !== null && cell.index === treasureIndex) {
    return <MissedTreasureCell index={cell.index} />;
  }
  return <LockedCell index={cell.index} />;
}

function NoteRenovation({ enCours }: { enCours: boolean }) {
  if (!enCours) return null;
  return (
    <p className="mt-4 font-mono text-[10px] uppercase leading-relaxed tracking-[0.14em] text-brass/80">
      {TICKET.renovationPending}
    </p>
  );
}

function LiensPepite({ card, masque }: { card: CartePepite; masque: boolean }) {
  if (!card || masque) return null;
  return (
    <p className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-[0.2em] text-brass">
      <span>{TICKET.treasureFound}</span>
      <Link
        to="/collection"
        className="underline decoration-brass/40 underline-offset-4 transition-colors duration-150 hover:text-vellum"
      >
        {TICKET.treasureFoundLink}
      </Link>
      <Link
        to="/atlas"
        search={atlasSearchForCard(card)}
        className="underline decoration-brass/40 underline-offset-4 transition-colors duration-150 hover:text-vellum"
      >
        {TICKET.atlasLink}
      </Link>
    </p>
  );
}

function CarnetBord({ cells }: { cells: readonly TicketCell[] }) {
  return (
    <div>
      <p className="salon-eyebrow">Carnet de bord</p>
      {cells.length > 0 ? (
        <ul className="mt-2">
          {cells.map((cell) => (
            <li
              key={cell.index}
              className="flex items-baseline justify-between gap-3 border-b border-veil/50 py-1.5"
            >
              <span className="font-mono text-[11px] text-vellum/75">
                <span className="text-vellum/55">R{cell.index + 1}</span>
                {' · '}
                {logEntry(cell)}
              </span>
              <span className="shrink-0 font-mono text-[11px] tabular-nums text-brass">
                {logDistance(cell)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 font-mono text-[11px] text-vellum/55">Aucune case relevée.</p>
      )}
    </div>
  );
}

function CelebrationPepite({
  card,
  onClose,
  closeButtonRef,
}: {
  card: CartePepite;
  onClose: () => void;
  closeButtonRef: RefObject<HTMLButtonElement | null>;
}) {
  if (!card) return null;
  return (
    <Sheet
      motion="fade"
      labelledBy={TREASURE_HEADING_ID}
      onClose={onClose}
      containerClassName="fixed inset-0 z-50 grid place-items-center p-6"
      veilClassName="bg-cabinet/85"
      panelClassName="w-full max-w-sm text-center"
      header={() => (
        <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-brass">
          {TICKET.treasureEyebrow}
        </p>
      )}
    >
      <Card
        type={card.category}
        rarity={card.rarity}
        name={card.nom || TICKET.treasureFallbackName}
        score={card.score}
        className="enter-plate mx-auto mt-5 w-52"
      />
      <h2 id={TREASURE_HEADING_ID} className="mt-5 font-display text-lg text-vellum">
        {card.nom || TICKET.treasureFallbackName}
      </h2>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/collection"
          onClick={onClose}
          className="inline-flex min-h-11 items-center justify-center rounded-sm border-2 border-brass bg-brass px-4 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-cabinet shadow-brass transition-colors duration-150 hover:bg-brass-pale"
        >
          {TICKET.treasureModalLink}
        </Link>
        <Link
          to="/atlas"
          search={atlasSearchForCard(card)}
          onClick={onClose}
          className="inline-flex min-h-11 items-center justify-center rounded-sm border border-brass/40 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-vellum/80 transition-colors duration-150 hover:border-brass hover:text-vellum"
        >
          {TICKET.atlasLink}
        </Link>
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          className="inline-flex min-h-11 items-center justify-center rounded-sm border border-brass/40 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-vellum/80 transition-colors duration-150 hover:border-brass hover:text-vellum"
        >
          {TICKET.closeModal}
        </button>
      </div>
    </Sheet>
  );
}

function cellDisplayName(cell: TicketCell): string {
  if (cell.kind === 'STATION' || cell.kind === 'BELVEDERE' || cell.kind === 'RENOVATION') {
    return PANEL_CONTENT[cell.kind].label;
  }
  return cell.nom ?? 'carte';
}

function logEntry(cell: TicketCell): string {
  if (cell.kind === 'STATION' || cell.kind === 'BELVEDERE' || cell.kind === 'RENOVATION') {
    return PANEL_CONTENT[cell.kind].label;
  }
  const card = cell.card;
  if (!card) return 'Carte';
  return `${CATEGORY_LABELS[card.category]} · ${scoreFormatter.format(card.score)} pts`;
}

function logDistance(cell: TicketCell): string {
  const distance = cell.distance;
  if (typeof distance !== 'number') return '—';
  return distance === 0 ? 'Pépite' : `${distance} pas`;
}

function StatusBadge({ status }: { status: Ticket['status'] }) {
  const active = status === 'ACTIVE';
  return (
    <span
      className={[
        'shrink-0 rounded-[2px] border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.2em]',
        active
          ? 'border-brass/50 bg-brass/10 text-brass-deep'
          : 'border-ink/20 bg-ink/5 text-ink-faint',
      ].join(' ')}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

function MissedTreasureCell({ index }: { index: number }) {
  return (
    <div
      role="img"
      aria-label={missedTreasureCellLabel(index)}
      className="relative flex aspect-[3/5] flex-col items-center justify-center gap-1 rounded-[2px] border-2 border-brass bg-brass/15 p-1 text-center"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="h-5 w-5 text-brass-deep"
      >
        <circle cx="12" cy="12" r="7" />
        <circle cx="12" cy="12" r="2.5" />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      </svg>
      <span className="text-[11px] font-medium leading-tight text-ink">
        {TICKET.missedTreasureBadge}
      </span>
    </div>
  );
}

function LockedCell({ index }: { index: number }) {
  return (
    <div className="relative flex aspect-[3/5] items-center justify-center rounded-[2px] border border-dashed border-ink/20 bg-ink/[0.03]">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="h-5 w-5 text-ink-faint"
      >
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </svg>
      <span className="sr-only">{lockedCellLabel(index)}</span>
    </div>
  );
}

function LoadingBoard() {
  return (
    <section className="space-y-6">
      <div className="space-y-3">
        <div className="h-3 w-28 rounded-[2px] bg-veil/40" />
        <div className="h-8 w-2/3 rounded-[2px] bg-veil/30" />
        <div className="brass-rule w-24" />
      </div>
      <div className="mx-auto w-full max-w-2xl rounded-sheet border border-veil bg-cabinet-raised p-4 shadow-lifted md:p-6">
        <div className="vellum rounded-sheet p-4 md:p-5">
          <div className="grid grid-cols-4 gap-1.5 md:gap-3">
            {[...Array(16).keys()].map((index) => (
              <div key={index} className="aspect-[3/5] rounded-[2px] bg-ink/[0.06]" />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
