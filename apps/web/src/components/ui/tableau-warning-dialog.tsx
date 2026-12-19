import { useEffect, useId, useRef } from 'react';
import { outlineButtonClass, primaryButtonClass } from './button-classes';
import { Sheet } from './sheet';

export interface TableauWarningCard {
  id: string;
  nom: string;
  usedInTableaux?: boolean;
}

interface TableauWarningDialogProps {
  open: boolean;
  title: string;
  description: string;
  cards?: ReadonlyArray<Pick<TableauWarningCard, 'id' | 'nom'>>;
  cardsLabel?: string;
  confirmLabel: string;
  pendingLabel?: string;
  cancelLabel: string;
  pending: boolean;
  error: string | null;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
}

/** Les cartes de la sélection qui figurent dans au moins un tableau. */
export function tableauWarningCards<T extends TableauWarningCard>(
  cards: ReadonlyArray<T>,
): Array<Pick<T, 'id' | 'nom'>> {
  return cards
    .filter((card) => card.usedInTableaux === true)
    .map((card) => ({ id: card.id, nom: card.nom }));
}

/** La mention inline, discrète, qui précède la confirmation. */
export function TableauWarningNote({ show, message }: { show: boolean; message: string | null }) {
  if (!show || !message) return null;
  return (
    <p
      role="status"
      className="rounded-[2px] border border-brass/40 bg-brass/10 px-3 py-2 text-sm leading-relaxed text-brass-pale"
    >
      {message}
    </p>
  );
}

/**
 * Confirmation avant d'engager une carte utilisée dans un tableau.
 *
 * Vente et troc restent autorisés, mais l'action n'est déclenchée qu'après
 * confirmation explicite. Le focus initial va sur « Annuler », jamais sur
 * l'action, et revient à l'élément déclencheur à la fermeture.
 */
export function TableauWarningDialog({
  open,
  title,
  description,
  cards = [],
  cardsLabel,
  confirmLabel,
  pendingLabel,
  cancelLabel,
  pending,
  error,
  onConfirm,
  onOpenChange,
}: TableauWarningDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelRef.current?.focus();

    return () => {
      if (active?.isConnected) {
        active.focus();
      }
    };
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <Sheet
      motion="rise-mobile"
      labelledBy={titleId}
      describedBy={descriptionId}
      locked={pending}
      onClose={() => onOpenChange(false)}
      containerClassName="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
      panelClassName="relative z-50 w-full max-w-md rounded-sheet border border-brass/30 bg-cabinet-raised p-5 shadow-lifted"
      header={() => (
        <h2 id={titleId} className="font-display text-xl text-vellum">
          {title}
        </h2>
      )}
    >
      {cards.length > 0 ? (
        <div className="mt-4 rounded-[2px] border border-brass/40 bg-brass/10 px-3 py-2">
          {cardsLabel ? (
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-brass/80">
              {cardsLabel}
            </p>
          ) : null}
          <ul className="mt-1 space-y-1">
            {cards.map((card) => (
              <li key={card.id} className="font-display text-base leading-tight text-vellum">
                {card.nom || card.id}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p id={descriptionId} className="mt-4 text-sm leading-relaxed text-vellum/70">
        {description}
      </p>

      {error ? (
        <div role="alert" className="mt-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          ref={cancelRef}
          type="button"
          onClick={() => onOpenChange(false)}
          disabled={pending}
          className={outlineButtonClass}
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={pending}
          aria-busy={pending || undefined}
          className={primaryButtonClass}
        >
          {pending ? (pendingLabel ?? confirmLabel) : confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}
