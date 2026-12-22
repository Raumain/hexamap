import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useId, useRef } from 'react';
import { formatReleaseDate, RELEASE_NOTES_UI } from '../../content/release-notes';
import type { ReleaseNote } from '../../content/releases';
import { acquireBodyScrollLock } from '../../lib/dialog-behavior';
import { outlineButtonClass, primaryButtonClass } from '../ui/button-classes';
import { OverlayPortal } from '../ui/overlay-portal';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function findFallbackFocus(): HTMLElement | null {
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>(
      `main ${FOCUSABLE_SELECTOR.split(', ').join(', main ')}`,
    ),
  );
  return candidates.find((element) => element.offsetParent !== null) ?? null;
}

interface ReleaseNotesDialogProps {
  release: ReleaseNote;
  /** Appelé à chaque fermeture ; le parent se charge de marquer la version vue. */
  onClose: () => void;
}

/**
 * La modale des nouveautés : lecture seule, focus piégé, Échap et voile pour
 * fermer. Aucune écriture de stockage ici : le parent décide de la suite.
 */
export function ReleaseNotesDialog({ release, onClose }: ReleaseNotesDialogProps) {
  const titleId = useId();
  const introId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Le verrou de défilement est partagé par comptage : un dialogue empilé ne
  // rend pas le défilement du corps avant le démontage du dernier.
  useEffect(() => {
    return acquireBodyScrollLock();
  }, []);

  useEffect(() => {
    const active = document.activeElement;
    previousFocusRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    closeRef.current?.focus();

    return () => {
      const previous = previousFocusRef.current;
      if (previous?.isConnected && previous.offsetParent !== null) {
        previous.focus();
        return;
      }
      findFallbackFocus()?.focus();
    };
  }, []);

  useEffect(() => {
    function handleDocumentKeyDown(event: KeyboardEvent): void {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    }
    document.addEventListener('keydown', handleDocumentKeyDown);
    return () => document.removeEventListener('keydown', handleDocumentKeyDown);
  }, [onClose]);

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>): void {
    if (event.key !== 'Tab') return;
    trapTab(event);
  }

  function trapTab(event: ReactKeyboardEvent<HTMLDivElement>): void {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
      (element) => element.getAttribute('aria-hidden') !== 'true',
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) {
      event.preventDefault();
      return;
    }

    const active = document.activeElement;
    const outside = !dialog.contains(active);
    if (event.shiftKey) {
      if (active === first || outside) {
        event.preventDefault();
        last.focus();
      }
      return;
    }
    if (active === last || outside) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <OverlayPortal>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-3 sm:p-6"
        role="presentation"
      >
        <div
          className="sheet-veil fixed inset-0 -z-10 bg-cabinet/85"
          aria-hidden="true"
          onClick={onClose}
        />
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={release.intro ? introId : undefined}
          onKeyDown={handleKeyDown}
          className="overlay-enter-fade relative z-50 max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overflow-y-auto rounded-sheet border border-brass/30 bg-cabinet-raised p-5 shadow-lifted sm:p-6"
        >
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="salon-eyebrow break-words">{RELEASE_NOTES_UI.eyebrow}</p>
            <time
              dateTime={release.date}
              className="font-mono text-[11px] uppercase tracking-[0.14em] text-brass/85"
            >
              {formatReleaseDate(release.date)}
            </time>
          </div>
          <h2
            id={titleId}
            className="mt-3 break-words font-display text-2xl font-semibold text-vellum"
          >
            {release.title}
          </h2>
          {release.intro ? (
            <p id={introId} className="mt-3 break-words text-[15px] leading-relaxed text-vellum/80">
              {release.intro}
            </p>
          ) : null}

          <ol className="mt-5 space-y-4">
            {release.items.map((item, index) => (
              <li key={item.title} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 font-mono text-[11px] tabular-nums text-brass"
                >
                  {index + 1}.
                </span>
                <div className="min-w-0">
                  <h3 className="break-words font-display text-base font-semibold text-vellum">
                    {item.title}
                  </h3>
                  <p className="mt-1 break-words text-sm leading-relaxed text-vellum/75">
                    {item.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
            {release.cta ? (
              <a
                href={release.cta.href}
                onClick={onClose}
                className={`${primaryButtonClass} min-h-11 min-w-11 w-full sm:w-auto`}
              >
                {release.cta.label}
              </a>
            ) : null}
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className={`${outlineButtonClass} min-h-11 min-w-11 w-full sm:w-auto`}
            >
              {RELEASE_NOTES_UI.close}
            </button>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
