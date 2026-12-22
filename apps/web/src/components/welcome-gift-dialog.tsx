import type { WelcomeState } from '@hexamap/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useId, useRef } from 'react';
import { WELCOME_GIFT } from '../content/welcome';
import {
  acquireBodyScrollLock,
  findFallbackFocusInMain,
  getFocusableElements,
  planTabMove,
} from '../lib/dialog-behavior';
import {
  claimWelcomeGift,
  invalidateWelcomeQueries,
  welcomeErrorMessage,
  welcomeQueryKey,
} from '../lib/welcome';
import { FormError } from './form-error';
import { outlineButtonClass, primaryButtonClass } from './ui/button-classes';
import { OverlayPortal } from './ui/overlay-portal';

interface WelcomeGiftDialogProps {
  ecus: number;
  bonusCharges: number;
  /** Prévenu dès la réclamation acquise, pour garder la confirmation affichée. */
  onClaimed: () => void;
  /** Fermeture après confirmation (serveur : `eligible=false`). */
  onClose: () => void;
  /** « Plus tard », Échap ou appui sur le fond : mémorisés pour la session. */
  onDismiss: () => void;
}

/**
 * Le carnet de bienvenue : une modale accessible, montée sur le Relevé pour un
 * compte éligible. Le serveur décide du montant et de l'éligibilité ; la modale
 * ne fait qu'afficher, réclamer une fois et resynchroniser les requêtes.
 */
export function WelcomeGiftDialog({
  ecus,
  bonusCharges,
  onClaimed,
  onClose,
  onDismiss,
}: WelcomeGiftDialogProps) {
  const queryClient = useQueryClient();
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const claimRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const mutation = useMutation({
    mutationFn: () => claimWelcomeGift(),
    onSuccess: (result) => {
      if (result.granted) {
        queryClient.setQueryData<WelcomeState>(welcomeQueryKey, (current) =>
          current ? { ...current, eligible: false } : current,
        );
      }
      onClaimed();
      invalidateWelcomeQueries(queryClient);
    },
  });

  const claimed = mutation.isSuccess;
  const result = mutation.data;
  const pending = mutation.isPending;

  // Le verrou de défilement est partagé par comptage : un dialogue empilé ne
  // rend pas le défilement du corps avant le démontage du dernier.
  useEffect(() => {
    return acquireBodyScrollLock();
  }, []);

  // Focus initial sur l'action principale ; retour au déclencheur, ou à défaut
  // au premier élément focusable de la salle, au démontage.
  useEffect(() => {
    const active = document.activeElement;
    previousFocusRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    claimRef.current?.focus();

    return () => {
      const previous = previousFocusRef.current;
      if (previous?.isConnected) {
        previous.focus();
        return;
      }
      findFallbackFocusInMain(document)?.focus();
    };
  }, []);

  // La confirmation remplace le bouton de réclamation : le focus y reste.
  useEffect(() => {
    if (claimed) closeRef.current?.focus();
  }, [claimed]);

  function dismiss(): void {
    if (pending) return;
    onDismiss();
  }

  function closeAfterClaim(): void {
    if (pending) return;
    onClose();
  }

  function handleBackdrop(): void {
    if (claimed) {
      closeAfterClaim();
      return;
    }
    dismiss();
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (claimed) closeAfterClaim();
      else dismiss();
      return;
    }
    if (event.key !== 'Tab') return;
    trapTab(event);
  }

  function trapTab(event: ReactKeyboardEvent<HTMLDivElement>): void {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const focusable = getFocusableElements(dialog);
    const active = document.activeElement;
    const activeIndex = active instanceof HTMLElement ? focusable.indexOf(active) : -1;
    const plan = planTabMove(activeIndex, focusable.length, event.shiftKey);
    if (plan === 'native') return;
    event.preventDefault();
    if (plan === 'focus-dialog') {
      dialog.focus();
      return;
    }
    const target = plan === 'focus-first' ? focusable[0] : focusable[focusable.length - 1];
    target?.focus();
  }

  return (
    <OverlayPortal>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4 sm:p-6"
        role="presentation"
      >
        <div
          className="sheet-veil fixed inset-0 -z-10 bg-cabinet/85"
          aria-hidden="true"
          onClick={handleBackdrop}
        />
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          tabIndex={-1}
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          onKeyDown={handleKeyDown}
          className="overlay-enter-fade relative z-50 w-full max-w-md rounded-sheet border border-brass/30 bg-cabinet-raised p-6 shadow-lifted"
        >
          <p className="salon-eyebrow">{WELCOME_GIFT.eyebrow}</p>
          <h2 id={titleId} className="mt-3 font-display text-2xl font-semibold text-vellum">
            {WELCOME_GIFT.title}
          </h2>
          <div id={descriptionId} className="mt-4 space-y-2">
            <p className="text-[15px] leading-relaxed text-vellum/80">
              {WELCOME_GIFT.announcement(ecus, bonusCharges)}
            </p>
            <p className="font-mono text-[11px] leading-relaxed text-brass/85">
              {WELCOME_GIFT.detail}
            </p>
          </div>

          {mutation.isError ? (
            <div className="mt-4">
              <FormError message={welcomeErrorMessage(mutation.error)} />
            </div>
          ) : null}

          <div aria-live="polite" className="mt-4 empty:mt-0">
            {claimed ? (
              <div className="rounded-sheet border border-brass/35 bg-cabinet-sunk/50 p-4">
                <p className="font-display text-lg text-brass">{WELCOME_GIFT.successTitle}</p>
                <p className="mt-1 text-sm leading-relaxed text-vellum/75">
                  {result?.granted
                    ? WELCOME_GIFT.success(result.ecus, result.bonusCharges)
                    : WELCOME_GIFT.alreadyClaimed}
                </p>
              </div>
            ) : null}
          </div>

          {claimed ? (
            <button
              ref={closeRef}
              type="button"
              onClick={closeAfterClaim}
              className={`${primaryButtonClass} mt-6 w-full sm:w-auto`}
            >
              {WELCOME_GIFT.close}
            </button>
          ) : (
            <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
              <button
                ref={claimRef}
                type="button"
                onClick={() => mutation.mutate()}
                disabled={pending}
                aria-busy={pending || undefined}
                className={`${primaryButtonClass} w-full disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto`}
              >
                {pending ? WELCOME_GIFT.claiming : WELCOME_GIFT.claim}
              </button>
              <button
                type="button"
                onClick={dismiss}
                disabled={pending}
                className={`${outlineButtonClass} w-full disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto`}
              >
                {WELCOME_GIFT.later}
              </button>
            </div>
          )}
        </div>
      </div>
    </OverlayPortal>
  );
}
