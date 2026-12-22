import { isMonumentAvailable } from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Navigate } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MonumentReveal,
  type MonumentRevealResult,
} from '../components/patrimoine/monument-reveal';
import { outlineButtonClass, primaryButtonClass } from '../components/ui/button-classes';
import { Card } from '../components/ui/Card';
import { MonumentModeToggle } from '../components/ui/monument-mode-toggle';
import { RoomHeader } from '../components/ui/room-rules';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import { PATRIMOINE } from '../content/patrimoine';
import {
  acquireBodyScrollLock,
  dialogStack,
  findFallbackFocusInMain,
  getFocusableElements,
  planTabMove,
} from '../lib/dialog-behavior';
import {
  type MonumentView,
  type PatrimoineState,
  patrimoineErrorMessage,
  patrimoineQueryOptions,
  useDrawPatrimoineMutation,
} from '../lib/patrimoine';
import { useSessionState } from '../lib/session';

interface Notice {
  tone: 'success' | 'error';
  message: string;
  detail?: string;
}

export const Route = createFileRoute('/patrimoine')({
  component: PatrimoinePage,
});

function PatrimoinePage() {
  const session = useSessionState();

  return (
    <section>
      <RoomHeader
        room="patrimoine"
        eyebrow={PATRIMOINE.eyebrow}
        title={PATRIMOINE.title}
        subtitle={PATRIMOINE.subtitle}
      />

      <div className="mt-8">
        {session.status === 'loading' ? (
          <p className="text-sm text-vellum/70">{PATRIMOINE.loadingSession}</p>
        ) : session.status === 'unavailable' ? (
          <SessionUnavailable onRetry={session.retry} />
        ) : session.status === 'anonymous' ? (
          <Navigate to="/login" replace />
        ) : session.isGuest ? (
          <Navigate to="/decouverte" replace />
        ) : (
          <PatrimoineBody />
        )}
      </div>
    </section>
  );
}

function noticeOfDraw(
  result: {
    monument: { nom: string };
    fragments: number;
    cardId: string;
  },
  drawCost: number,
): Notice {
  return {
    tone: 'success',
    message: PATRIMOINE.success(result.monument.nom),
    detail: PATRIMOINE.successDetail(result.fragments, drawCost),
  };
}

function NoticePanel({ notice }: { notice: Notice | null }) {
  if (!notice) return null;
  if (notice.tone === 'error') {
    return (
      <p
        role="alert"
        className="rounded-sheet border border-oxide/50 bg-cabinet-raised px-4 py-3 text-sm leading-relaxed text-oxide-text"
      >
        {notice.message}
      </p>
    );
  }
  return (
    <div
      role="status"
      className="rounded-sheet border border-brass/40 bg-cabinet-raised px-4 py-3 text-sm leading-relaxed text-vellum"
    >
      <p>{notice.message}</p>
      {notice.detail ? (
        <p className="mt-1 font-mono text-[11px] tabular-nums text-brass">{notice.detail}</p>
      ) : null}
    </div>
  );
}

function drawReason(state: PatrimoineState, complete: boolean): string {
  if (!state.enabled) return PATRIMOINE.disabledDescription;
  if (state.fragments < state.drawCost) {
    return PATRIMOINE.insufficient(state.fragments, state.drawCost);
  }
  if (complete) return PATRIMOINE.complete;
  return PATRIMOINE.drawCostHint(state.drawCost);
}

function DrawPanel({
  state,
  complete,
  pending,
  onDraw,
}: {
  state: PatrimoineState;
  complete: boolean;
  pending: boolean;
  onDraw: () => void;
}) {
  const disabled = !state.enabled || state.fragments < state.drawCost || complete || pending;

  return (
    <section
      aria-labelledby="patrimoine-draw-title"
      className="rounded-sheet border border-veil bg-cabinet-raised p-4 md:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2
            id="patrimoine-draw-title"
            className="font-mono text-[11px] uppercase tracking-[0.18em] text-vellum/60"
          >
            {PATRIMOINE.fragmentsTitle}
          </h2>
          <p className="mt-1 font-display text-3xl tabular-nums text-brass">
            {PATRIMOINE.fragmentsLabel(state.fragments, state.drawCost)}
          </p>
        </div>
        <button
          type="button"
          className={primaryButtonClass}
          disabled={disabled}
          aria-busy={pending || undefined}
          aria-describedby="patrimoine-draw-reason"
          onClick={onDraw}
        >
          {pending ? PATRIMOINE.drawing : PATRIMOINE.draw}
        </button>
      </div>
      <p id="patrimoine-draw-reason" className="mt-3 text-sm leading-relaxed text-vellum/70">
        {drawReason(state, complete)}
      </p>
    </section>
  );
}

function DisabledPanel() {
  return (
    <section className="rounded-sheet border border-dashed border-veil bg-cabinet-sunk p-5">
      <h2 className="font-display text-lg tracking-tight text-vellum">
        {PATRIMOINE.disabledTitle}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-vellum/70">
        {PATRIMOINE.disabledDescription}
      </p>
    </section>
  );
}

function MonumentGrid({
  monuments,
  onSelect,
}: {
  monuments: readonly MonumentView[];
  onSelect: (monument: MonumentView) => void;
}) {
  if (monuments.length === 0) {
    return (
      <p className="rounded-sheet border border-dashed border-veil bg-cabinet-sunk p-5 text-sm leading-relaxed text-vellum/70">
        {PATRIMOINE.gridEmpty}
      </p>
    );
  }

  return (
    <section aria-labelledby="patrimoine-grid-title" className="space-y-4">
      <h2
        id="patrimoine-grid-title"
        className="font-mono text-[11px] uppercase tracking-[0.18em] text-vellum/60"
      >
        {PATRIMOINE.gridTitle}
      </h2>
      <ul
        aria-label={PATRIMOINE.gridAriaLabel}
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6"
      >
        {monuments.map((monument) => (
          <li key={monument.code} className="relative min-w-0">
            <button
              type="button"
              aria-label={`${PATRIMOINE.openDetail(monument.nom)} — ${
                monument.owned ? PATRIMOINE.ownedBadge : PATRIMOINE.missingBadge
              }`}
              onClick={() => onSelect(monument)}
              className="block min-h-11 w-full min-w-0 rounded-sheet text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
            >
              <Card
                type="MONUMENT"
                name={monument.nom}
                refCode={monument.code}
                codeDepartement={monument.codeDepartement}
                codeRegion={monument.codeRegion}
                departementName={monument.departementNom}
                regionName={monument.regionNom}
                description={monument.description}
                edition={monument.edition}
                imageUrl={monument.imageUrl}
                imageCredit={monument.imageCredit}
                owned={monument.owned}
                variant="compact"
                className="w-full"
              />
            </button>
            {monument.owned ? (
              <MonumentModeToggle
                code={monument.code}
                unlocked
                variant="overlay"
                className="absolute right-2 top-2 z-10"
              />
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Applique un appui sur Tab dans le dialogue : boucle aux bords, entre par le
 * premier ou le dernier élément si le focus est dehors, ou le replie sur le
 * dialogue quand rien n'est focusable.
 */
function handleTabTrap(dialog: HTMLElement, event: KeyboardEvent): void {
  const focusables = getFocusableElements(dialog);
  const active = document.activeElement;
  const activeIndex = active instanceof HTMLElement ? focusables.indexOf(active) : -1;
  const plan = planTabMove(activeIndex, focusables.length, event.shiftKey);
  if (plan === 'native') return;
  event.preventDefault();
  if (plan === 'focus-dialog') {
    dialog.focus();
    return;
  }
  const target = plan === 'focus-first' ? focusables[0] : focusables.at(-1);
  (target ?? dialog).focus();
}

export function MonumentDialog({
  monument,
  onClose,
}: {
  monument: MonumentView;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [dialogToken] = useState(() => Symbol('monument-dialog'));

  // Focus initial sur le bouton de fermeture, et restitution au démontage : le
  // déclencheur s'il est encore là, sinon le premier focusable de la salle
  // principale.
  useEffect(() => {
    const active = document.activeElement;
    previousFocusRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    dialogStack.push(dialogToken);
    (closeRef.current ?? dialogRef.current)?.focus();
    return () => {
      dialogStack.remove(dialogToken);
      const previous = previousFocusRef.current;
      previousFocusRef.current = null;
      if (previous?.isConnected) {
        previous.focus();
        return;
      }
      findFallbackFocusInMain(document)?.focus();
    };
  }, [dialogToken]);

  // Échap et Tab pour le dialogue : seul le sommet de la pile les capte.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!dialogStack.isTop(dialogToken)) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        handleTabTrap(dialogRef.current, event);
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [dialogToken, onClose]);

  // Verrouille le défilement de la liste derrière la modale.
  useEffect(() => acquireBodyScrollLock(), []);

  const locationParts = [
    monument.departementNom ?? monument.codeDepartement,
    monument.regionNom ?? monument.codeRegion,
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 md:items-center md:p-6">
      <button
        type="button"
        aria-label={PATRIMOINE.detailBackdropClose}
        onClick={onClose}
        className="absolute inset-0 bg-cabinet/80"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="monument-dialog-title"
        tabIndex={-1}
        className="relative z-10 max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-sheet border border-brass/40 bg-cabinet-raised p-4 md:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-brass">
              {PATRIMOINE.detailTitle}
            </p>
            <h2
              id="monument-dialog-title"
              className="mt-1 break-words font-display text-2xl tracking-tight text-vellum"
            >
              {monument.nom}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-sheet border border-veil px-3 font-mono text-xs uppercase tracking-[0.14em] text-vellum/75 transition-colors duration-150 hover:border-brass/50 hover:text-brass"
          >
            {PATRIMOINE.detailClose}
          </button>
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,240px)_minmax(0,1fr)] md:gap-7">
          <div className="min-w-0">
            <Card
              type="MONUMENT"
              name={monument.nom}
              refCode={monument.code}
              codeDepartement={monument.codeDepartement}
              codeRegion={monument.codeRegion}
              departementName={monument.departementNom}
              regionName={monument.regionNom}
              description={monument.description}
              edition={monument.edition}
              imageUrl={monument.imageUrl}
              imageCredit={monument.imageCredit}
              owned={monument.owned}
              variant="detailed"
              className="w-full"
            />
          </div>

          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex min-h-7 items-center rounded-sheet border border-brass/50 px-2 font-mono text-[11px] uppercase tracking-[0.12em] text-brass">
                {monument.owned ? PATRIMOINE.ownedBadge : PATRIMOINE.missingBadge}
              </span>
            </div>

            <MonumentModeToggle code={monument.code} unlocked={monument.owned} variant="inline" />

            <dl className="space-y-3">
              <div>
                <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/55">
                  {PATRIMOINE.departmentLabel}
                </dt>
                <dd className="mt-0.5 break-words text-sm text-vellum">{locationParts[0]}</dd>
              </div>
              <div>
                <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/55">
                  {PATRIMOINE.regionLabel}
                </dt>
                <dd className="mt-0.5 break-words text-sm text-vellum">{locationParts[1]}</dd>
              </div>
              <div>
                <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/55">
                  {PATRIMOINE.descriptionLabel}
                </dt>
                <dd className="mt-1 break-words text-sm leading-relaxed text-vellum/80">
                  {monument.description}
                </dd>
              </div>
              {monument.imageCredit ? (
                <div>
                  <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/55">
                    {PATRIMOINE.creditLabel}
                  </dt>
                  <dd className="mt-1 break-words font-mono text-[11px] leading-relaxed text-vellum/60">
                    {monument.imageCredit}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}

function PatrimoineBody() {
  const query = useQuery(patrimoineQueryOptions);
  const draw = useDrawPatrimoineMutation();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reveal, setReveal] = useState<MonumentRevealResult | null>(null);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);

  const closeDialog = useCallback(() => setSelectedCode(null), []);

  if (query.isPending) {
    return <p className="text-sm text-vellum/70">{PATRIMOINE.loading}</p>;
  }

  if (query.isError) {
    return (
      <div className="rounded-sheet border border-oxide/40 bg-cabinet-raised p-6">
        <p role="alert" className="text-sm text-vellum/75">
          {PATRIMOINE.errorTitle}
        </p>
        <p className="mt-1 text-sm leading-relaxed text-vellum/65">
          {patrimoineErrorMessage(query.error)}
        </p>
        <button
          type="button"
          className={`${outlineButtonClass} mt-4`}
          onClick={() => void query.refetch()}
        >
          {PATRIMOINE.retry}
        </button>
      </div>
    );
  }

  const state = query.data;
  const now = new Date();
  const hasActiveUnowned = state.monuments.some(
    (monument) =>
      !monument.owned &&
      isMonumentAvailable(
        { available_from: monument.availableFrom, available_to: monument.availableTo },
        now,
      ),
  );
  const complete = state.monuments.length > 0 && !hasActiveUnowned;
  const selected = selectedCode
    ? (state.monuments.find((monument) => monument.code === selectedCode) ?? null)
    : null;

  function handleDraw() {
    setNotice(null);
    draw.mutate(undefined, {
      onSuccess: (result) => {
        // La révélation modale porte le succès ; le bandeau `role="status"`
        // attend la fermeture pour ne pas annoncer deux fois le même nom.
        setReveal(result);
      },
      onError: (error) => {
        setNotice({ tone: 'error', message: patrimoineErrorMessage(error) });
      },
    });
  }

  function handleRevealClose() {
    if (reveal) setNotice(noticeOfDraw(reveal, state.drawCost));
    setReveal(null);
  }

  return (
    <div className="space-y-6">
      <NoticePanel notice={notice} />
      {state.enabled ? null : <DisabledPanel />}
      <DrawPanel state={state} complete={complete} pending={draw.isPending} onDraw={handleDraw} />
      <MonumentGrid
        monuments={state.monuments}
        onSelect={(monument) => setSelectedCode(monument.code)}
      />
      {selected ? <MonumentDialog monument={selected} onClose={closeDialog} /> : null}
      {reveal ? (
        <MonumentReveal result={reveal} drawCost={state.drawCost} onClose={handleRevealClose} />
      ) : null}
    </div>
  );
}
