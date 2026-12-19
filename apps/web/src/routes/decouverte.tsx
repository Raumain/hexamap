import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Button } from '../components/button';
import { FormError } from '../components/form-error';
import { HexSeal } from '../components/layout/hex-seal';
import { RevealedCell } from '../components/revealed-cell';
import { RevealedCellModal } from '../components/revealed-cell-modal';
import { ScratchCell } from '../components/scratch-cell';
import { SoundToggle } from '../components/sound-toggle';
import { Card } from '../components/ui/Card';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import { DECOUVERTE } from '../content/decouverte';
import { LEGAL_LINKS, LEGAL_PAGES_ENABLED } from '../content/legal';
import { lockedCellLabel, STATUS_LABELS, scrapesLabel, TICKET } from '../content/tickets';
import { type CollectionCard, collectionQueryKey, collectionQueryOptions } from '../lib/collection';
import {
  GuestApiError,
  type GuestState,
  guestStateQueryKey,
  guestStateQueryOptions,
  markGuestClaimPending,
  startGuestDiscovery,
} from '../lib/guest';
import { playRevealFeedback } from '../lib/reveal-feedback';
import { type CellResetSignals, incrementCellResetSignal } from '../lib/scratch-cell-state';
import { type SessionState, sessionQueryKey, useSessionState } from '../lib/session';
import { useSoundPreference } from '../lib/sound-preference';
import {
  createTicket,
  guestTicketQueryKey,
  guestTicketQueryOptions,
  scratchTicketCell,
  type Ticket,
  TicketApiError,
  type TicketCell,
  ticketErrorMessage,
} from '../lib/tickets';

export const Route = createFileRoute('/decouverte')({
  component: DecouvertePage,
});

const primaryLinkClass =
  'inline-flex min-h-11 items-center justify-center rounded-[2px] bg-brass px-5 text-center font-mono text-xs uppercase tracking-[0.14em] text-cabinet shadow-brass transition-colors duration-150 hover:bg-brass-pale focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass';

function DecouverteShell({ children, registered }: { children: ReactNode; registered: boolean }) {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-veil bg-cabinet/90 pt-[env(safe-area-inset-top)] backdrop-blur-sm">
        <div className="gutter-safe mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4">
          <Link to="/" className="flex min-h-11 min-w-0 items-center gap-2.5">
            <HexSeal size={26} className="text-brass" />
            <span className="truncate font-display text-lg font-semibold leading-none text-vellum">
              {DECOUVERTE.headerBrand}
            </span>
          </Link>
          <nav aria-label="Découverte" className="flex shrink-0 items-center gap-4">
            {registered ? (
              <Link to="/releve" className={primaryLinkClass}>
                {DECOUVERTE.registeredCta}
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-vellum/70 transition-colors duration-150 hover:text-brass"
                >
                  {DECOUVERTE.loginLink}
                </Link>
                <Link to="/register" className={primaryLinkClass}>
                  {DECOUVERTE.createAccountShort}
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="enter-salon gutter-safe mx-auto w-full max-w-5xl py-10 md:py-16">
        {children}
      </main>

      <footer className="border-t border-veil">
        <div className="gutter-safe mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 py-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-vellum/55">
            {DECOUVERTE.footer}
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            {LEGAL_PAGES_ENABLED ? (
              <nav
                className="flex flex-wrap items-center gap-x-4 gap-y-1"
                aria-label={DECOUVERTE.footerLegalLabel}
              >
                {LEGAL_LINKS.map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-vellum/60 transition-colors duration-150 hover:text-brass focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
            ) : null}
            <Link
              to="/"
              className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:text-brass-pale focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
            >
              {DECOUVERTE.backHome}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

function LoadingLine({ label }: { label: string }) {
  return (
    <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/65">{label}</p>
  );
}

function RegisteredPanel() {
  return (
    <section className="mx-auto max-w-2xl space-y-6 text-center">
      <p className="salon-eyebrow">{DECOUVERTE.eyebrow}</p>
      <h1 className="font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
        {DECOUVERTE.registeredTitle}
      </h1>
      <div className="brass-rule mx-auto w-24" />
      <p className="text-[15px] leading-relaxed text-vellum/70">{DECOUVERTE.registeredBody}</p>
      <Link to="/releve" className={primaryLinkClass}>
        {DECOUVERTE.registeredCta}
      </Link>
    </section>
  );
}

function DiscoveryHighlights() {
  return (
    <ul className="grid gap-3 sm:grid-cols-3">
      {DECOUVERTE.entryHighlights.map((highlight) => (
        <li
          key={highlight.title}
          className="rounded-sheet border border-veil bg-cabinet-raised p-4"
        >
          <p className="font-display text-base font-semibold text-vellum">{highlight.title}</p>
          <p className="mt-1 text-[13px] leading-relaxed text-vellum/65">{highlight.body}</p>
        </li>
      ))}
    </ul>
  );
}

function AnonymousLanding({
  startError,
  pending,
  onStart,
}: {
  startError: string | null;
  pending: boolean;
  onStart: () => void;
}) {
  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <p className="salon-eyebrow">{DECOUVERTE.eyebrow}</p>
      <h1 className="font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
        {DECOUVERTE.title}
      </h1>
      <div className="brass-rule w-24" />
      <p className="text-[15px] leading-relaxed text-vellum/70">{DECOUVERTE.intro}</p>
      <FormError message={startError} />
      <div>
        <Button isPending={pending} pendingLabel={DECOUVERTE.starting} onClick={onStart}>
          {DECOUVERTE.startCta}
        </Button>
      </div>
      <DiscoveryHighlights />
    </section>
  );
}

function GuestErrorView({
  expired,
  startPending,
  onRestart,
  onRetry,
}: {
  expired: boolean;
  startPending: boolean;
  onRestart: () => void;
  onRetry: () => void;
}) {
  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <p className="salon-eyebrow">{DECOUVERTE.eyebrow}</p>
      <h1 className="font-display text-3xl font-semibold text-vellum">
        {expired ? DECOUVERTE.sessionExpired : DECOUVERTE.errorTitle}
      </h1>
      <FormError message={expired ? DECOUVERTE.sessionExpired : DECOUVERTE.errorTitle} />
      <div className="flex flex-wrap items-center gap-4">
        {expired ? (
          <Button isPending={startPending} onClick={onRestart}>
            {DECOUVERTE.restartGuest}
          </Button>
        ) : (
          <Button onClick={onRetry}>{DECOUVERTE.retry}</Button>
        )}
        <Link to="/register" className={primaryLinkClass}>
          {DECOUVERTE.createAccountShort}
        </Link>
      </div>
    </section>
  );
}

function DisabledPanel() {
  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <p className="salon-eyebrow">{DECOUVERTE.eyebrow}</p>
      <h1 className="font-display text-3xl font-semibold text-vellum">{DECOUVERTE.title}</h1>
      <p className="text-[15px] leading-relaxed text-vellum/70">{DECOUVERTE.disabled}</p>
      <Link to="/register" className={primaryLinkClass}>
        {DECOUVERTE.createAccountShort}
      </Link>
    </section>
  );
}

function TicketBoard({
  ticket,
  pending,
  pendingIndex,
  resetSignals,
  sound,
  onReveal,
  onOpen,
}: {
  ticket: Ticket;
  pending: boolean;
  pendingIndex: number | undefined;
  resetSignals: CellResetSignals;
  sound: boolean;
  onReveal: (cellIndex: number) => void;
  onOpen: (cell: TicketCell) => void;
}) {
  const scratchable = ticket.status === 'ACTIVE' && ticket.scrapesRemaining > 0;

  return (
    <div className="rounded-sheet border border-veil bg-cabinet-raised p-4 shadow-lifted md:p-6">
      <div className="vellum rounded-sheet p-4 md:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-faint">
            Grille topographique
          </p>
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint">
            {STATUS_LABELS[ticket.status]}
          </span>
        </div>
        <fieldset
          className="grid grid-cols-4 gap-1.5 overscroll-none md:gap-3"
          aria-label={TICKET.gridAriaLabel}
        >
          {ticket.cells.map((cell) => (
            <TicketBoardCell
              key={cell.index}
              cell={cell}
              scratchable={scratchable}
              pending={pending}
              pendingIndex={pendingIndex}
              resetSignal={resetSignals[cell.index] ?? 0}
              sound={sound}
              onReveal={onReveal}
              onOpen={onOpen}
            />
          ))}
        </fieldset>
        <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint">
          {scrapesLabel(ticket.scrapesRemaining)}
        </p>
      </div>
    </div>
  );
}

function TicketBoardCell({
  cell,
  scratchable,
  pending,
  pendingIndex,
  resetSignal,
  sound,
  onReveal,
  onOpen,
}: {
  cell: TicketCell;
  scratchable: boolean;
  pending: boolean;
  pendingIndex: number | undefined;
  resetSignal: number;
  sound: boolean;
  onReveal: (cellIndex: number) => void;
  onOpen: (cell: TicketCell) => void;
}) {
  if (cell.revealed) {
    return <RevealedCell cell={cell} onOpen={onOpen} />;
  }
  if (scratchable) {
    return (
      <ScratchCell
        index={cell.index}
        sound={sound}
        pending={pending && pendingIndex === cell.index}
        resetSignal={resetSignal}
        onReveal={onReveal}
      />
    );
  }
  return (
    <div className="aspect-[3/5] w-full rounded-[2px] border border-veil/50 bg-cabinet-sunk/30">
      <span className="sr-only">{lockedCellLabel(cell.index)}</span>
    </div>
  );
}

function TicketErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="space-y-4">
      <FormError message={message} />
      <Button onClick={onRetry}>{DECOUVERTE.retry}</Button>
    </div>
  );
}

function ExhaustedPanel({
  quotaReached,
  createPending,
  onCreate,
}: {
  quotaReached: boolean;
  createPending: boolean;
  onCreate: () => void;
}) {
  return (
    <div className="vellum space-y-4 rounded-sheet p-5 text-ink">
      <h3 className="font-display text-xl text-ink">{DECOUVERTE.exhaustedTitle}</h3>
      <p className="text-sm leading-relaxed text-ink-soft">
        {quotaReached ? DECOUVERTE.quotaReached : DECOUVERTE.exhaustedBody}
      </p>
      {!quotaReached ? (
        <Button isPending={createPending} onClick={onCreate}>
          {DECOUVERTE.newTicket}
        </Button>
      ) : (
        <Link to="/register" className={primaryLinkClass}>
          {DECOUVERTE.createAccountCta}
        </Link>
      )}
    </div>
  );
}

function ExpiredPanel({
  quotaReached,
  createPending,
  onCreate,
}: {
  quotaReached: boolean;
  createPending: boolean;
  onCreate: () => void;
}) {
  return (
    <div className="vellum space-y-4 rounded-sheet p-5 text-ink">
      <p className="text-[15px] leading-relaxed text-ink-soft">{DECOUVERTE.ticketExpired}</p>
      <div className="flex flex-wrap items-center gap-3">
        {!quotaReached ? (
          <Button isPending={createPending} onClick={onCreate}>
            {DECOUVERTE.newTicket}
          </Button>
        ) : null}
        <Link to="/register" className={primaryLinkClass}>
          {DECOUVERTE.createAccountCta}
        </Link>
      </div>
    </div>
  );
}

function TicketStartPanel({
  createPending,
  errorMessage,
  onCreate,
}: {
  createPending: boolean;
  errorMessage: string | null;
  onCreate: () => void;
}) {
  return (
    <div className="vellum space-y-4 rounded-sheet p-5 text-ink">
      <p className="text-[15px] leading-relaxed text-ink-soft">{DECOUVERTE.ticketEmpty}</p>
      <FormError message={errorMessage} />
      <Button isPending={createPending} onClick={onCreate}>
        {DECOUVERTE.getTicket}
      </Button>
    </div>
  );
}

function ActiveTicketBody({
  ticket,
  pending,
  pendingIndex,
  resetSignals,
  sound,
  onReveal,
  onOpen,
  scratchError,
  quotaReached,
  createPending,
  onCreate,
}: {
  ticket: Ticket;
  pending: boolean;
  pendingIndex: number | undefined;
  resetSignals: CellResetSignals;
  sound: boolean;
  onReveal: (cellIndex: number) => void;
  onOpen: (cell: TicketCell) => void;
  scratchError: unknown;
  quotaReached: boolean;
  createPending: boolean;
  onCreate: () => void;
}) {
  return (
    <>
      <TicketBoard
        ticket={ticket}
        pending={pending}
        pendingIndex={pendingIndex}
        resetSignals={resetSignals}
        sound={sound}
        onReveal={onReveal}
        onOpen={onOpen}
      />
      {scratchError ? <FormError message={ticketErrorMessage(scratchError)} /> : null}
      {ticket.status === 'EXHAUSTED' ? (
        <ExhaustedPanel
          quotaReached={quotaReached}
          createPending={createPending}
          onCreate={onCreate}
        />
      ) : null}
    </>
  );
}

interface TicketSectionProps {
  state: GuestState;
  ticket: Ticket | null;
  ticketPending: boolean;
  ticketError: unknown;
  onRetryTicket: () => void;
  expiredNotice: boolean;
  createPending: boolean;
  createError: unknown;
  onCreate: () => void;
  scratchPending: boolean;
  scratchIndex: number | undefined;
  scratchError: unknown;
  resetSignals: CellResetSignals;
  sound: boolean;
  onReveal: (cellIndex: number) => void;
  onOpen: (cell: TicketCell) => void;
}

function TicketSection({
  state,
  ticket,
  ticketPending,
  ticketError,
  onRetryTicket,
  expiredNotice,
  createPending,
  createError,
  onCreate,
  scratchPending,
  scratchIndex,
  scratchError,
  resetSignals,
  sound,
  onReveal,
  onOpen,
}: TicketSectionProps) {
  const quotaReached = state.ticketsRemaining <= 0;

  const waitingForFirstTicket = state.ticketsCreated === 0 && !createError;
  let body: ReactNode;
  if (typeof ticketError !== 'undefined' && ticketError !== null) {
    body = <TicketErrorPanel message={ticketErrorMessage(ticketError)} onRetry={onRetryTicket} />;
  } else if (expiredNotice && ticket === null) {
    body = (
      <ExpiredPanel quotaReached={quotaReached} createPending={createPending} onCreate={onCreate} />
    );
  } else if (ticket) {
    body = (
      <ActiveTicketBody
        ticket={ticket}
        pending={scratchPending}
        pendingIndex={scratchIndex}
        resetSignals={resetSignals}
        sound={sound}
        onReveal={onReveal}
        onOpen={onOpen}
        scratchError={scratchError}
        quotaReached={quotaReached}
        createPending={createPending}
        onCreate={onCreate}
      />
    );
  } else if (ticketPending || waitingForFirstTicket) {
    body = <LoadingLine label={DECOUVERTE.loadingTicket} />;
  } else if (quotaReached) {
    body = <ExhaustedPanel quotaReached createPending={createPending} onCreate={onCreate} />;
  } else {
    body = (
      <TicketStartPanel
        createPending={createPending}
        errorMessage={createError ? ticketErrorMessage(createError) : null}
        onCreate={onCreate}
      />
    );
  }

  return (
    <section aria-labelledby="ticket-essai-title" className="space-y-5">
      <h2 id="ticket-essai-title" className="font-display text-2xl font-semibold text-vellum">
        {DECOUVERTE.ticketHeading}
      </h2>
      {body}
    </section>
  );
}

function CardsList({
  pending,
  error,
  cards,
}: {
  pending: boolean;
  error: boolean;
  cards: readonly CollectionCard[];
}) {
  if (pending) {
    return <LoadingLine label={DECOUVERTE.cardsLoading} />;
  }
  if (error) {
    return <FormError message={DECOUVERTE.cardsError} />;
  }
  const gameCards = cards.filter(
    (
      card,
    ): card is CollectionCard & {
      rarity: NonNullable<CollectionCard['rarity']>;
      score: number;
    } => card.category !== 'MONUMENT' && card.rarity !== null && card.score !== null,
  );
  if (gameCards.length === 0) {
    return (
      <p className="font-mono text-[11px] leading-relaxed text-vellum/55">
        {DECOUVERTE.emptyCards}
      </p>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {gameCards.map((card) => (
        <li key={card.id} className="flex flex-col gap-2">
          <Card
            type={card.category}
            rarity={card.rarity}
            name={card.nom}
            score={card.score}
            refCode={card.refCode}
            blasonUrl={card.blasonUrl}
            blasonCredit={card.blasonCredit}
            className="w-full"
          />
          <p className="font-mono text-[11px] leading-relaxed text-vellum/65">{card.nom}</p>
        </li>
      ))}
    </ul>
  );
}

function CardsAside({
  totalCards,
  cardsPending,
  cardsError,
  cards,
}: {
  totalCards: number;
  cardsPending: boolean;
  cardsError: boolean;
  cards: readonly CollectionCard[];
}) {
  return (
    <aside className="space-y-6">
      <div className="vellum space-y-4 rounded-sheet p-5 text-ink">
        <p
          role="status"
          className="font-mono text-[11px] uppercase tracking-[0.16em] text-brass-deep"
        >
          {DECOUVERTE.cardsToRecover(totalCards)}
        </p>
        <p className="text-sm leading-relaxed text-ink-soft">{DECOUVERTE.exhaustedBody}</p>
        <Link to="/register" className={primaryLinkClass}>
          {DECOUVERTE.createAccountCta}
        </Link>
      </div>

      <section aria-labelledby="cartes-obtenues-title" className="space-y-3">
        <h2 id="cartes-obtenues-title" className="font-display text-xl font-semibold text-vellum">
          {DECOUVERTE.cardsHeading}
        </h2>
        <CardsList pending={cardsPending} error={cardsError} cards={cards} />
      </section>
    </aside>
  );
}

function GuestDiscoveryView({
  state,
  ticket,
  ticketPending,
  ticketError,
  onRetryTicket,
  cards,
  totalCards,
  cardsPending,
  cardsError,
  expiredNotice,
  announcement,
  openCell,
  onOpen,
  onCloseCell,
  createPending,
  createError,
  onCreate,
  scratchPending,
  scratchIndex,
  scratchError,
  resetSignals,
  sound,
  onToggleSound,
  onReveal,
}: {
  state: GuestState;
  ticket: Ticket | null;
  ticketPending: boolean;
  ticketError: unknown;
  onRetryTicket: () => void;
  cards: readonly CollectionCard[];
  totalCards: number;
  cardsPending: boolean;
  cardsError: boolean;
  expiredNotice: boolean;
  announcement: string | null;
  openCell: TicketCell | null;
  onOpen: (cell: TicketCell) => void;
  onCloseCell: () => void;
  createPending: boolean;
  createError: unknown;
  onCreate: () => void;
  scratchPending: boolean;
  scratchIndex: number | undefined;
  scratchError: unknown;
  resetSignals: CellResetSignals;
  sound: boolean;
  onToggleSound: () => void;
  onReveal: (cellIndex: number) => void;
}) {
  return (
    <div className="space-y-10">
      <header className="space-y-4">
        <p className="salon-eyebrow">{DECOUVERTE.eyebrow}</p>
        <h1 className="font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
          {DECOUVERTE.title}
        </h1>
        <div className="brass-rule w-24" />
        <p className="max-w-2xl text-[15px] leading-relaxed text-vellum/70">{DECOUVERTE.intro}</p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-brass/80">
            {DECOUVERTE.ticketsLeft(
              state.ticketsRemaining,
              state.ticketsRemaining + state.ticketsCreated,
            )}
          </p>
          <SoundToggle
            enabled={sound}
            onToggle={() => onToggleSound()}
            labelOn={DECOUVERTE.soundOn}
            labelOff={DECOUVERTE.soundOff}
          />
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
        <TicketSection
          state={state}
          ticket={ticket}
          ticketPending={ticketPending}
          ticketError={ticketError}
          onRetryTicket={onRetryTicket}
          expiredNotice={expiredNotice}
          createPending={createPending}
          createError={createError}
          onCreate={onCreate}
          scratchPending={scratchPending}
          scratchIndex={scratchIndex}
          scratchError={scratchError}
          resetSignals={resetSignals}
          sound={sound}
          onReveal={onReveal}
          onOpen={onOpen}
        />
        <CardsAside
          totalCards={totalCards}
          cardsPending={cardsPending}
          cardsError={cardsError}
          cards={cards}
        />
      </div>

      <DiscoveryHighlights />

      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>
      {openCell ? <RevealedCellModal cell={openCell} onClose={onCloseCell} /> : null}
    </div>
  );
}

interface DecouverteContentProps {
  session: SessionState;
  isRegistered: boolean;
  startError: string | null;
  startPending: boolean;
  onStart: () => void;
  state: GuestState | undefined;
  stateError: unknown;
  statePending: boolean;
  onRetryState: () => void;
  ticket: Ticket | null;
  ticketPending: boolean;
  ticketError: unknown;
  onRetryTicket: () => void;
  cards: readonly CollectionCard[];
  totalCards: number;
  cardsPending: boolean;
  cardsError: boolean;
  expiredNotice: boolean;
  announcement: string | null;
  openCell: TicketCell | null;
  onOpen: (cell: TicketCell) => void;
  onCloseCell: () => void;
  createPending: boolean;
  createError: unknown;
  onCreate: () => void;
  scratchPending: boolean;
  scratchIndex: number | undefined;
  scratchError: unknown;
  resetSignals: CellResetSignals;
  sound: boolean;
  onToggleSound: () => void;
  onReveal: (cellIndex: number) => void;
}

function DecouverteContent(props: DecouverteContentProps) {
  const { session, isRegistered, state, stateError, statePending, ...rest } = props;

  if (session.status === 'loading') {
    return <LoadingLine label={DECOUVERTE.loading} />;
  }
  if (session.status === 'unavailable') {
    return <SessionUnavailable onRetry={session.retry} />;
  }
  if (isRegistered) {
    return <RegisteredPanel />;
  }
  if (session.status === 'anonymous') {
    return (
      <AnonymousLanding
        startError={props.startError}
        pending={props.startPending}
        onStart={props.onStart}
      />
    );
  }
  if (stateError !== null && stateError !== undefined) {
    const expired =
      stateError instanceof GuestApiError &&
      (stateError.status === 401 || stateError.code === 'UNAUTHORIZED');
    return (
      <GuestErrorView
        expired={expired}
        startPending={props.startPending}
        onRestart={props.onStart}
        onRetry={props.onRetryState}
      />
    );
  }
  if (state && !state.enabled) {
    return <DisabledPanel />;
  }
  if (statePending || !state) {
    return <LoadingLine label={DECOUVERTE.loading} />;
  }
  return (
    <GuestDiscoveryView
      state={state}
      ticket={rest.ticket}
      ticketPending={rest.ticketPending}
      ticketError={rest.ticketError}
      onRetryTicket={rest.onRetryTicket}
      cards={rest.cards}
      totalCards={rest.totalCards}
      cardsPending={rest.cardsPending}
      cardsError={rest.cardsError}
      expiredNotice={rest.expiredNotice}
      announcement={rest.announcement}
      openCell={rest.openCell}
      onOpen={rest.onOpen}
      onCloseCell={rest.onCloseCell}
      createPending={rest.createPending}
      createError={rest.createError}
      onCreate={rest.onCreate}
      scratchPending={rest.scratchPending}
      scratchIndex={rest.scratchIndex}
      scratchError={rest.scratchError}
      resetSignals={rest.resetSignals}
      sound={rest.sound}
      onToggleSound={rest.onToggleSound}
      onReveal={rest.onReveal}
    />
  );
}

function DecouvertePage() {
  const queryClient = useQueryClient();
  const session = useSessionState();
  const [startError, setStartError] = useState<string | null>(null);
  const [expiredNotice, setExpiredNotice] = useState(false);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const [openCell, setOpenCell] = useState<TicketCell | null>(null);
  const [resetSignals, setResetSignals] = useState<CellResetSignals>({});
  const firedCells = useRef(new Set<number>());
  const autoTicketRef = useRef(false);
  const { enabled: sound, setEnabled: setSound } = useSoundPreference();

  const isGuest = session.status === 'authenticated' && session.isGuest;
  const isRegistered = session.status === 'authenticated' && !session.isGuest;

  const guestStateQuery = useQuery({ ...guestStateQueryOptions, enabled: isGuest });
  const ticketQuery = useQuery({ ...guestTicketQueryOptions, enabled: isGuest });
  const cardsQuery = useQuery({ ...collectionQueryOptions, enabled: isGuest });

  useEffect(() => {
    if (guestStateQuery.data?.isGuest) {
      markGuestClaimPending();
    }
  }, [guestStateQuery.data?.isGuest]);

  const startMutation = useMutation({
    mutationFn: async () => {
      setStartError(null);
      return startGuestDiscovery(queryClient);
    },
    onSuccess: (state) => {
      if (state.isGuest) markGuestClaimPending();
    },
    onError: (error) => {
      setStartError(error instanceof GuestApiError ? error.message : DECOUVERTE.startError);
      void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
    },
  });

  const createMutation = useMutation({
    mutationFn: () => createTicket(),
    onSuccess: (ticket) => {
      setExpiredNotice(false);
      firedCells.current.clear();
      queryClient.setQueryData(guestTicketQueryKey, ticket);
      void queryClient.invalidateQueries({ queryKey: guestStateQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionQueryKey });
    },
    onError: (error) => {
      if (
        error instanceof TicketApiError &&
        (error.code === 'GUEST_TICKET_LIMIT_REACHED' || error.code === 'TICKET_ALREADY_ACTIVE')
      ) {
        void queryClient.invalidateQueries({ queryKey: guestTicketQueryKey });
      }
      void queryClient.invalidateQueries({ queryKey: guestStateQueryKey });
    },
  });

  const scratchMutation = useMutation({
    mutationFn: (variables: { ticketId: string; cellIndex: number }) =>
      scratchTicketCell(variables.ticketId, variables.cellIndex),
    onSuccess: (data, variables) => {
      queryClient.setQueryData(guestTicketQueryKey, data.ticket);
      void queryClient.invalidateQueries({ queryKey: collectionQueryKey });
      void queryClient.invalidateQueries({ queryKey: guestStateQueryKey });
      const primaire = data.revealed.find((cell) => cell.index === variables.cellIndex);
      if (primaire?.card) playRevealFeedback(primaire.card.rarity);
      if (data.revealed.some((cell) => cell.index === variables.cellIndex)) {
        setAnnouncement(DECOUVERTE.cardRevealed(variables.cellIndex));
      }
    },
    onError: (error, variables) => {
      firedCells.current.delete(variables.cellIndex);
      setResetSignals((previous) => incrementCellResetSignal(previous, variables.cellIndex));
      if (error instanceof TicketApiError && error.code === 'TICKET_EXPIRED') {
        setExpiredNotice(true);
        void queryClient.invalidateQueries({ queryKey: guestTicketQueryKey });
        void queryClient.invalidateQueries({ queryKey: guestStateQueryKey });
      } else if (error instanceof TicketApiError && error.code === 'TICKET_NOT_ACTIVE') {
        void queryClient.invalidateQueries({ queryKey: guestTicketQueryKey });
      }
    },
  });

  // La session anonyme n'est ouverte que par un clic explicite sur « Essayer
  // gratuitement ». Une fois la session créée, le premier ticket d'essai est
  // créé sans second clic.
  useEffect(() => {
    if (!isGuest || autoTicketRef.current || !guestStateQuery.data) return;
    const state = guestStateQuery.data;
    if (!state.enabled || state.ticketsCreated > 0 || state.ticketsRemaining <= 0) return;
    autoTicketRef.current = true;
    createMutation.mutate();
  }, [isGuest, guestStateQuery.data, createMutation]);

  function handleReveal(ticket: Ticket | null, cellIndex: number) {
    if (!ticket || firedCells.current.has(cellIndex)) return;
    firedCells.current.add(cellIndex);
    scratchMutation.mutate({ ticketId: ticket.id, cellIndex });
  }

  const ticket = ticketQuery.data ?? null;

  return (
    <DecouverteShell registered={isRegistered}>
      <DecouverteContent
        session={session}
        isRegistered={isRegistered}
        startError={startError}
        startPending={startMutation.isPending}
        onStart={() => startMutation.mutate()}
        state={guestStateQuery.data}
        stateError={guestStateQuery.isError ? guestStateQuery.error : null}
        statePending={guestStateQuery.isPending}
        onRetryState={() => void guestStateQuery.refetch()}
        ticket={ticket}
        ticketPending={ticketQuery.isPending && ticketQuery.fetchStatus !== 'idle'}
        ticketError={ticketQuery.isError ? ticketQuery.error : null}
        onRetryTicket={() => void ticketQuery.refetch()}
        cards={cardsQuery.data?.items ?? []}
        totalCards={cardsQuery.data?.total ?? guestStateQuery.data?.cardsCount ?? 0}
        cardsPending={cardsQuery.isPending}
        cardsError={cardsQuery.isError}
        expiredNotice={expiredNotice}
        announcement={announcement}
        openCell={openCell}
        onOpen={setOpenCell}
        onCloseCell={() => setOpenCell(null)}
        createPending={createMutation.isPending}
        createError={createMutation.error}
        onCreate={() => createMutation.mutate()}
        scratchPending={scratchMutation.isPending}
        scratchIndex={scratchMutation.variables?.cellIndex}
        scratchError={scratchMutation.error}
        resetSignals={resetSignals}
        sound={sound}
        onToggleSound={() => setSound(!sound)}
        onReveal={(cellIndex) => handleReveal(ticket, cellIndex)}
      />
    </DecouverteShell>
  );
}
