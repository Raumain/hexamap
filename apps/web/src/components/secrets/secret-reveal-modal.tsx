import { useEffect, useId, useRef } from 'react';
import { SECRETS_ROOM } from '../../content/secrets';
import type { UnlockedSecret } from '../../lib/secrets';
import { Sheet } from '../ui/sheet';

const payoutFormatter = new Intl.NumberFormat('fr-FR');

interface SecretRevealModalProps {
  /** Une seule feuille, tous les secrets débloqués par l'écriture. */
  secrets: readonly UnlockedSecret[];
  onClose: () => void;
}

/**
 * La révélation d'un déblocage. Elle ne s'ouvre que sur une réponse qui porte
 * des secrets **acquis** : aucun libellé verrouillé ne peut y entrer, puisque
 * le composant ne reçoit que ce que l'API vient de rendre.
 *
 * Le focus initial va sur « Fermer » (rien à confirmer ici) et revient au
 * déclencheur à la fermeture ; `Sheet` fournit déjà `role="dialog"`,
 * `aria-modal`, `Échap` et l'appui sur le voile.
 */
export function SecretRevealModal({ secrets, onClose }: SecretRevealModalProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    return () => {
      if (previous?.isConnected) {
        previous.focus();
      }
    };
  }, []);

  const heading =
    secrets.length === 1 ? SECRETS_ROOM.reveal.title : SECRETS_ROOM.reveal.titlePlural;

  return (
    <Sheet
      motion="fade"
      labelledBy={titleId}
      onClose={onClose}
      containerClassName="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4 sm:p-6"
      veilClassName="bg-cabinet/85"
      panelClassName="relative z-50 w-full max-w-md rounded-sheet border border-brass/30 bg-cabinet-raised p-6 shadow-lifted"
      header={() => (
        <>
          <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-brass">
            {SECRETS_ROOM.reveal.eyebrow}
          </p>
          <h2 id={titleId} className="mt-3 font-display text-2xl text-vellum">
            {heading}
          </h2>
        </>
      )}
    >
      <ul className="mt-5 space-y-4">
        {secrets.map((secret) => (
          <li
            key={secret.key}
            className="rounded-[2px] border border-brass/30 bg-cabinet-sunk/40 p-4"
          >
            <p className="font-display text-lg text-vellum">{secret.label}</p>
            <p className="mt-1 text-sm leading-relaxed text-vellum/70">{secret.description}</p>
            <p className="mt-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55">
                {SECRETS_ROOM.reveal.payoutPrefix}
              </span>{' '}
              <span className="font-mono text-[12px] tabular-nums text-brass">
                {payoutFormatter.format(secret.payout)} écus
              </span>
            </p>
            {secret.title ? (
              <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55">
                  {SECRETS_ROOM.titleLabel} ·
                </span>
                <span className="font-display text-[15px] italic text-brass">{secret.title}</span>
              </p>
            ) : null}
          </li>
        ))}
      </ul>

      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-[2px] border border-brass/40 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-vellum/80 transition-colors duration-150 hover:border-brass hover:text-vellum"
      >
        {SECRETS_ROOM.reveal.close}
      </button>
    </Sheet>
  );
}
