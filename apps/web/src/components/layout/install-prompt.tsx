import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { INSTALL_UI } from '../../content/install';
import {
  dismissInstall,
  isInstallAvailable,
  promptInstall,
  shouldShowInstall,
  subscribeToInstall,
} from '../../lib/install';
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

function trapTab(event: ReactKeyboardEvent<HTMLDivElement>, dialog: HTMLDivElement | null): void {
  if (event.key !== 'Tab' || dialog === null) return;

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

interface IosInstallSheetProps {
  onClose: () => void;
}

/** La marche à suivre iOS : dialog modal, Échap, voile et retour du focus. */
function IosInstallSheet({ onClose }: IosInstallSheetProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const active = document.activeElement;
    previousFocusRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    closeRef.current?.focus();

    return () => {
      const previous = previousFocusRef.current;
      if (previous?.isConnected && previous.offsetParent !== null) {
        previous.focus();
      }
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
    trapTab(event, dialogRef.current);
  }

  return (
    <OverlayPortal>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6"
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
          onKeyDown={handleKeyDown}
          className="overlay-enter-fade relative z-50 max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-sheet border border-brass/30 bg-cabinet-raised p-5 shadow-lifted"
        >
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} className="font-display text-xl font-semibold text-vellum">
              {INSTALL_UI.iosTitle}
            </h2>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="press active:bg-cabinet-sunk inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[2px] border border-veil px-3 font-mono text-[9px] uppercase tracking-[0.14em] text-vellum/70 hover:border-brass/40 hover:text-brass focus-visible:ring-2 focus-visible:ring-brass/60 focus-visible:outline-none"
            >
              {INSTALL_UI.close}
            </button>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-vellum/80">{INSTALL_UI.iosIntro}</p>

          <ol className="mt-4 space-y-3 text-sm leading-relaxed text-vellum/80">
            {INSTALL_UI.iosSteps.map((step, index) => (
              <li key={step} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 font-mono text-[11px] tabular-nums text-brass"
                >
                  {index + 1}.
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className={`${primaryButtonClass} min-h-11 min-w-11 w-full sm:w-auto`}
            >
              {INSTALL_UI.iosConfirm}
            </button>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}

interface InstallPromptProps {
  pathname: string;
}

/**
 * Bannière discrète d'installation (DESIGN_SYSTEM.md §9).
 *
 * Sur `/tickets/:id`, elle s'efface entièrement : le Canvas de grattage garde
 * tous ses pointeurs et aucun contrôleur n'est touché.
 */
export function InstallPrompt({ pathname }: InstallPromptProps) {
  const hiddenOnScratch = pathname === '/tickets' || pathname.startsWith('/tickets/');
  const [visible, setVisible] = useState(() => !hiddenOnScratch && shouldShowInstall());
  const [nativePrompt, setNativePrompt] = useState(() => isInstallAvailable());
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    function sync(): void {
      setVisible(shouldShowInstall());
      setNativePrompt(isInstallAvailable());
    }
    sync();
    return subscribeToInstall(sync);
  }, []);

  useEffect(() => {
    if (hiddenOnScratch) setSheetOpen(false);
  }, [hiddenOnScratch]);

  if (hiddenOnScratch || !visible) return null;

  function handleDismiss(): void {
    setSheetOpen(false);
    dismissInstall(Date.now());
  }

  async function handleInstall(): Promise<void> {
    await promptInstall();
    setVisible(shouldShowInstall());
    setNativePrompt(isInstallAvailable());
  }

  return (
    <>
      <section
        // biome-ignore lint/a11y/noRedundantRoles: le contrat P2 nomme explicitement la région.
        role="region"
        aria-label={INSTALL_UI.bannerLabel}
        className="pointer-events-none fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-[max(1rem,env(safe-area-inset-left))] right-[max(1rem,env(safe-area-inset-right))] z-40 md:bottom-6 md:left-6 md:right-auto md:w-80"
      >
        <div className="rounded-md border border-brass/40 bg-cabinet-raised p-4 shadow-lg">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-[15px] font-semibold leading-tight text-vellum">
                {INSTALL_UI.title}
              </p>
              <p className="mt-1 text-[13px] leading-snug text-vellum/75">
                {INSTALL_UI.description}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label={INSTALL_UI.close}
              className="press active:bg-cabinet-sunk pointer-events-auto inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[2px] border border-veil font-mono text-sm text-vellum/70 hover:border-brass/40 hover:text-brass focus-visible:ring-2 focus-visible:ring-brass/60 focus-visible:outline-none"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {nativePrompt ? (
              <button
                type="button"
                onClick={() => {
                  void handleInstall();
                }}
                className={`${primaryButtonClass} pointer-events-auto min-h-11 min-w-11 flex-1`}
              >
                {INSTALL_UI.install}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className={`${primaryButtonClass} pointer-events-auto min-h-11 min-w-11 flex-1`}
              >
                {INSTALL_UI.iosAction}
              </button>
            )}
            <button
              type="button"
              onClick={handleDismiss}
              className={`${outlineButtonClass} pointer-events-auto min-h-11 min-w-11`}
            >
              {INSTALL_UI.later}
            </button>
          </div>
        </div>
      </section>

      {sheetOpen ? <IosInstallSheet onClose={() => setSheetOpen(false)} /> : null}
    </>
  );
}
