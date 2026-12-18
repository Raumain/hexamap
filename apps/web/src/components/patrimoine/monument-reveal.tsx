import { type CSSProperties, useCallback, useEffect, useId, useRef, useState } from 'react';
import { PATRIMOINE } from '../../content/patrimoine';
import type { MonumentView } from '../../lib/patrimoine';
import { useRevealReducedMotion } from '../../lib/reveal-feedback';
import { outlineButtonClass, primaryButtonClass } from '../ui/button-classes';
import { Card } from '../ui/Card';
import { OverlayPortal } from '../ui/overlay-portal';

export interface MonumentRevealResult {
  monument: MonumentView;
  fragments: number;
  cardId: string;
}

type RevealPhase = 'sealed' | 'opening' | 'revealed';

/** Le carnet respire et tremble ; le sceau pulse. */
const SEALED_MS = 1100;
/** La couverture pivote, le sceau se brise, la lumière jaillit. */
const OPENING_MS = 800;

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Garde le focus dans la modale sans piéger la page au-delà. */
function trapTabFocus(dialog: HTMLDivElement | null, event: KeyboardEvent): void {
  if (!dialog) return;
  const focusables = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) => element.tabIndex !== -1 && !element.hasAttribute('disabled'),
  );
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (!first || !last) return;
  const active = document.activeElement;
  if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  } else if (!(active instanceof Node) || !dialog.contains(active)) {
    event.preventDefault();
    first.focus();
  }
}

const SPARKLES = [
  { key: 'a', x: '-34px', y: '-40px', delay: '60ms' },
  { key: 'b', x: '32px', y: '-52px', delay: '120ms' },
  { key: 'c', x: '48px', y: '-8px', delay: '40ms' },
  { key: 'd', x: '-46px', y: '-4px', delay: '150ms' },
  { key: 'e', x: '10px', y: '-64px', delay: '90ms' },
] as const;

interface MonumentRevealProps {
  result: MonumentRevealResult;
  drawCost: number;
  onClose: () => void;
}

/**
 * La révélation d'un carnet du Patrimoine (DESIGN_SYSTEM.md §8.22 et §10.3).
 *
 * Trois temps : le carnet scellé (suspense), l'ouverture (éclat) et la
 * planche révélée. Un Échap, un appui sur le voile ou « Passer l'animation »
 * pendant le suspense saute directement à la planche révélée sans perdre le
 * résultat ; une fois révélée, les mêmes gestes ferment l'overlay.
 *
 * Sous `prefers-reduced-motion: reduce`, la machine à états démarre à
 * `revealed` : ni carnet animé, ni rotations, ni translations. Aucun son
 * n'est joué ici (pas de préférence sonore ajoutée).
 */
export function MonumentReveal({ result, drawCost, onClose }: MonumentRevealProps) {
  const reducedMotion = useRevealReducedMotion();
  const [phase, setPhase] = useState<RevealPhase>(() => (reducedMotion ? 'revealed' : 'sealed'));
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const { monument, fragments } = result;

  // La séquence est finie : chaque minuteur est nettoyé au changement d'étape
  // comme au démontage.
  useEffect(() => {
    if (reducedMotion) {
      setPhase('revealed');
      return;
    }
    if (phase === 'sealed') {
      const timer = window.setTimeout(() => setPhase('opening'), SEALED_MS);
      return () => window.clearTimeout(timer);
    }
    if (phase === 'opening') {
      const timer = window.setTimeout(() => setPhase('revealed'), OPENING_MS);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [phase, reducedMotion]);

  // Mémoire du focus d'origine et restauration à la fermeture.
  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      const previous = previousFocusRef.current;
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  // Focus initial sur « Passer l'animation », puis sur « Continuer » une fois
  // la planche révélée.
  useEffect(() => {
    if (phase === 'revealed') {
      continueRef.current?.focus();
    } else {
      skipRef.current?.focus();
    }
  }, [phase]);

  // Verrouille le défilement de la page derrière l'overlay.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const skip = useCallback(() => setPhase('revealed'), []);

  const dismiss = useCallback(() => {
    if (phase === 'revealed') {
      onClose();
    } else {
      skip();
    }
  }, [onClose, phase, skip]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dismiss();
        return;
      }
      if (event.key === 'Tab') trapTabFocus(dialogRef.current, event);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [dismiss]);

  const revealed = phase === 'revealed';

  return (
    <OverlayPortal>
      <div
        data-monument-reveal=""
        data-reveal-phase={phase}
        className="fixed inset-0 z-[60] flex overflow-y-auto overflow-x-hidden bg-cabinet/90 p-4 sm:p-6"
      >
        <div className="monument-reveal-halo pointer-events-none" aria-hidden="true" />
        {/* Voile de fermeture au pointeur : Échap et « Passer l’animation » restent
            les voies clavier équivalentes, sans doubler le nom accessible. */}
        <div
          aria-hidden="true"
          data-reveal-backdrop=""
          onClick={dismiss}
          className="fixed inset-0 cursor-default"
        />

        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={revealed ? undefined : descriptionId}
          className="monument-reveal-panel relative z-10 m-auto flex w-full max-w-md flex-col items-center text-center"
        >
          <h2 id={titleId} className="font-display text-2xl tracking-tight text-vellum md:text-3xl">
            {revealed ? PATRIMOINE.reveal.revealedTitle : PATRIMOINE.reveal.suspenseTitle}
          </h2>
          {revealed ? (
            <p role="status" className="sr-only">
              {PATRIMOINE.reveal.announced(monument.nom)}
            </p>
          ) : (
            <p id={descriptionId} className="mt-2 text-sm leading-relaxed text-vellum/70">
              {PATRIMOINE.reveal.suspenseLine}
            </p>
          )}

          {revealed ? (
            <>
              <div
                data-monument-reveal-card=""
                className="monument-reveal-card-wrap mt-5 w-[min(300px,78vw)]"
              >
                <div className="monument-reveal-card-frame">
                  <div className="monument-reveal-card">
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
                      owned
                      variant="detailed"
                      className="w-full"
                    />
                  </div>
                </div>
              </div>
              <p className="mt-4 font-mono text-[11px] tabular-nums text-brass">
                {PATRIMOINE.successDetail(fragments, drawCost)}
              </p>
              <button
                ref={continueRef}
                type="button"
                onClick={onClose}
                className={`${primaryButtonClass} mt-5`}
              >
                {PATRIMOINE.reveal.continue}
              </button>
            </>
          ) : (
            <>
              <div className="monument-reveal-stage relative mt-6" aria-hidden="true">
                <div className="monument-reveal-rays" />
                <div className="monument-reveal-book">
                  <span className="monument-reveal-ghost-card monument-reveal-ghost-card--a" />
                  <span className="monument-reveal-ghost-card monument-reveal-ghost-card--b" />
                  <span className="monument-reveal-ghost-card monument-reveal-ghost-card--c" />
                  <div className="monument-reveal-pages" />
                  <div className="monument-reveal-cover">
                    <span className="monument-reveal-compass" />
                    <span className="monument-reveal-seal">M</span>
                    <span className="monument-reveal-seal-shard monument-reveal-seal-shard--l" />
                    <span className="monument-reveal-seal-shard monument-reveal-seal-shard--r" />
                  </div>
                  {SPARKLES.map((sparkle) => (
                    <span
                      key={sparkle.key}
                      className="monument-reveal-sparkle"
                      style={
                        {
                          '--sparkle-x': sparkle.x,
                          '--sparkle-y': sparkle.y,
                          '--sparkle-delay': sparkle.delay,
                        } as CSSProperties
                      }
                    />
                  ))}
                </div>
              </div>
              <button
                ref={skipRef}
                type="button"
                onClick={skip}
                className={`${outlineButtonClass} mt-6`}
              >
                {PATRIMOINE.reveal.skip}
              </button>
            </>
          )}
        </div>
      </div>
    </OverlayPortal>
  );
}
