import {
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import { OverlayPortal } from './overlay-portal';

/** Poignée exposée au déclencheur : la même fermeture qu'un appui sur le fond. */
export interface SheetHandle {
  requestClose: () => void;
}

/**
 * Comment le panneau apparaît et disparaît.
 *
 * - `rise` : collé au bord bas à toute largeur, il monte du bas et y redescend ;
 * - `rise-mobile` : collé en bas sur mobile, centré au-delà — il monte sur mobile
 *   et n'apparaît qu'en fondu sur bureau, pour ne pas combattre le centrage ;
 * - `fade` : centré à toute largeur, il apparaît et s'efface en fondu, sans
 *   jamais toucher au `transform` qui le centre.
 */
type SheetMotion = 'rise' | 'rise-mobile' | 'fade';

const ENTER_CLASS: Record<SheetMotion, string> = {
  rise: 'overlay-enter',
  'rise-mobile': 'overlay-enter-mobile',
  fade: 'overlay-enter-fade',
};

/** Glissement minimal qui ferme, en fraction de la hauteur du panneau. */
const DRAG_DISMISS_RATIO = 0.28;
/** Vitesse (px/ms) au-delà de laquelle un geste court suffit à fermer. */
const DRAG_DISMISS_VELOCITY = 0.55;
const DRAG_SPRING_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
/** Descente complète d'un panneau collé au bord bas. */
const RISE_EXIT_MS = 260;
/** Effacement d'un panneau centré, qui n'a aucune course à parcourir. */
const FADE_EXIT_MS = 160;

/** L'état d'un glissement de fermeture, vivant le temps d'un geste. */
interface Glissement {
  pointerId: number;
  startY: number;
  offset: number;
  active: boolean;
  startedAt: number;
}

/**
 * Avance un glissement d'un mouvement de pointeur.
 *
 * Rend `false` tant que le geste n'a pas de course : un geste vers le haut ne
 * fait rien, le panneau ne s'étire pas. Le premier mouvement assez bas arme le
 * geste, coupe la transition et horodate son départ.
 */
function avanceGlissement(
  glissement: Glissement,
  clientY: number,
  sheet: HTMLDivElement | null,
): boolean {
  glissement.offset = clientY - glissement.startY;
  if (glissement.active) return true;
  if (glissement.offset <= 4) return false;
  glissement.active = true;
  glissement.startedAt = performance.now();
  if (sheet) sheet.style.transition = 'none';
  return true;
}

/** Le geste ferme-t-il ? Assez loin, ou assez vite. */
function depasseLeSeuilDeFermeture(offset: number, hauteur: number, ecoule: number): boolean {
  return offset > hauteur * DRAG_DISMISS_RATIO || offset / ecoule > DRAG_DISMISS_VELOCITY;
}

interface SheetProps {
  /** Appelé à la fin du mouvement de sortie : c'est lui qui démonte. */
  onClose: () => void;
  labelledBy: string;
  describedBy?: string;
  motion?: SheetMotion;
  /** En-tête du panneau ; il reçoit la fermeture et sert de zone de préhension. */
  header: (close: () => void) => ReactNode;
  children: ReactNode;
  /** Ancrage, largeur, hauteur, rayons et rembourrage du panneau. */
  panelClassName: string;
  /** Conteneur : `fixed inset-0`, et le `flex items-end` qui pose un panneau bas. */
  containerClassName?: string;
  veilClassName?: string;
  /** Une poignée de préhension au-dessus de l'en-tête. */
  grip?: boolean;
  /** Verrouille la fermeture le temps d'une mutation. */
  locked?: boolean;
  ref?: Ref<SheetHandle>;
}

/**
 * Le châssis commun des surfaces superposées : voile, panneau, entrée, sortie,
 * `Échap`, appui sur le fond et glissement de fermeture.
 *
 * Le glissement n'existe que pour un panneau **collé au bord bas** : c'est
 * `motion` qui le dit, jamais une mesure de géométrie. Un dialogue centré n'a
 * aucune course à parcourir et ne se tire pas.
 *
 * Le geste écoute `window`, jamais l'élément : posés sur la zone de préhension,
 * les `pointermove` se perdent dès le premier mouvement ample (la zone fait
 * quelques dizaines de pixels, et WebKit n'accorde pas la capture de pointeur).
 */
export function Sheet({
  onClose,
  labelledBy,
  describedBy,
  motion = 'rise',
  header,
  children,
  panelClassName,
  containerClassName = 'fixed inset-0 z-50',
  veilClassName = 'bg-cabinet/80',
  grip = false,
  locked = false,
  ref,
}: SheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Glissement | null>(null);
  const frameRef = useRef(0);
  const timerRef = useRef(0);
  const closingRef = useRef(false);

  /**
   * Un panneau ne descend que s'il est collé au bord bas. C'est `motion` qui le
   * dit, jamais une mesure : `rise-mobile` suit le même point de rupture que
   * `overlay-enter-mobile` et que les classes `md:` des panneaux qu'elle habille.
   */
  const bottomAnchored = useCallback(() => {
    if (motion === 'rise') return true;
    if (motion === 'fade') return false;
    return window.matchMedia('(max-width: 767.98px)').matches;
  }, [motion]);

  const requestClose = useCallback(
    (fromOffset = 0) => {
      if (closingRef.current || locked) return;

      const sheet = sheetRef.current;
      const veil = veilRef.current;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!sheet || reduced) {
        onClose();
        return;
      }

      closingRef.current = true;
      const height = sheet.offsetHeight;

      if (bottomAnchored() && height > 0) {
        // Le panneau repart de là où le doigt l'a laissé, jamais de zéro.
        const remaining = Math.min(height, Math.max(0, height - fromOffset));
        const duration = Math.max(120, Math.round(RISE_EXIT_MS * (remaining / height)));
        sheet.style.animation = 'none';
        sheet.style.transition = `transform ${duration}ms cubic-bezier(0.4, 0, 1, 1)`;
        sheet.style.transform = 'translateY(100%)';
        if (veil) {
          veil.style.animation = 'none';
          veil.style.transition = `opacity ${duration}ms ease-in`;
          veil.style.opacity = '0';
        }
        timerRef.current = window.setTimeout(onClose, duration);
        return;
      }

      // Un panneau centré n'a pas de course : il s'efface. Aucun `transform`
      // n'est touché, sinon le centrage serait écrasé pendant la sortie.
      sheet.style.animation = 'none';
      sheet.style.transition = `opacity ${FADE_EXIT_MS}ms ease-in`;
      sheet.style.opacity = '0';
      if (veil) {
        veil.style.animation = 'none';
        veil.style.transition = `opacity ${FADE_EXIT_MS}ms ease-in`;
        veil.style.opacity = '0';
      }
      timerRef.current = window.setTimeout(onClose, FADE_EXIT_MS);
    },
    [locked, onClose, bottomAnchored],
  );

  useImperativeHandle(ref, () => ({ requestClose }), [requestClose]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || locked) return;
      event.preventDefault();
      requestClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [locked, requestClose]);

  // Un démontage ne laisse ni image planifiée ni minuteur derrière lui.
  useEffect(() => {
    return () => {
      cancelAnimationFrame(frameRef.current);
      window.clearTimeout(timerRef.current);
    };
  }, []);

  const paint = useCallback(() => {
    frameRef.current = 0;
    const drag = dragRef.current;
    const sheet = sheetRef.current;
    if (!drag?.active || !sheet) return;
    sheet.style.transform = `translateY(${Math.max(0, drag.offset)}px)`;
  }, []);

  const settle = useCallback(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    sheet.style.transition = `transform 220ms ${DRAG_SPRING_EASING}`;
    sheet.style.transform = 'translateY(0)';
  }, []);

  useEffect(() => {
    /**
     * Libère le glissement d'un pointeur et le rend s'il vaut une course.
     *
     * La référence est remise à `null` avant toute décision : un geste terminé
     * ne doit plus bouger le panneau, même s'il n'a jamais été armé.
     */
    function relache(pointerId: number): Glissement | null {
      const glissement = dragRef.current;
      if (!glissement || glissement.pointerId !== pointerId) return null;
      dragRef.current = null;
      return glissement.active ? glissement : null;
    }

    function onMove(event: PointerEvent) {
      const glissement = dragRef.current;
      if (!glissement || glissement.pointerId !== event.pointerId) return;
      if (!avanceGlissement(glissement, event.clientY, sheetRef.current)) return;
      if (!frameRef.current) frameRef.current = requestAnimationFrame(paint);
    }

    function onUp(event: PointerEvent) {
      const glissement = relache(event.pointerId);
      if (glissement === null) return;

      const hauteur = sheetRef.current?.offsetHeight ?? 0;
      const ecoule = Math.max(1, performance.now() - glissement.startedAt);

      if (depasseLeSeuilDeFermeture(glissement.offset, hauteur, ecoule)) {
        requestClose(Math.max(0, glissement.offset));
        return;
      }
      settle();
    }

    function onCancel(event: PointerEvent) {
      const glissement = relache(event.pointerId);
      if (glissement === null) return;
      settle();
    }

    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onCancel, true);
    return () => {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onCancel, true);
    };
  }, [paint, requestClose, settle]);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (closingRef.current || locked || event.button !== 0) return;
    // Seul un panneau collé au bord bas se tire : un dialogue centré n'a pas de
    // course, et le laisser suivre le doigt serait un mensonge.
    if (!bottomAnchored()) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      offset: 0,
      active: false,
      startedAt: performance.now(),
    };
  }

  return (
    <OverlayPortal>
      <div className={containerClassName} role="presentation">
        {/*
          `fixed` : un conteneur qui défile laisserait sinon une bande nue.
          `-z-10` : le conteneur a un `z-*`, donc un contexte d'empilement — le
          voile reste au-dessus de la page et sous tous ses enfants, y compris un
          panneau statique posé dans une grille de centrage.
        */}
        <div
          ref={veilRef}
          className={`sheet-veil fixed inset-0 -z-10 ${veilClassName}`}
          onClick={() => requestClose()}
          aria-hidden="true"
        />
        <div
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          className={`${ENTER_CLASS[motion]} ${panelClassName}`}
        >
          <div className="shrink-0 touch-none select-none" onPointerDown={onPointerDown}>
            {grip ? (
              <div
                aria-hidden="true"
                className="mx-auto mb-4 h-1 w-10 rounded-full bg-veil-strong"
              />
            ) : null}
            {header(() => requestClose())}
          </div>
          {children}
        </div>
      </div>
    </OverlayPortal>
  );
}
