import {
  REVEAL_ANIMATION_BASE_CLASS,
  SCRATCH_REVEAL_THRESHOLD,
  scratchBrushRadius,
  scratchDebrisCount,
} from '@hexamap/shared';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../lib/reduced-motion';
import { primeScratchAudio, scratchTone, silenceScratch } from '../lib/scratch-audio';
import {
  creerTamponDePinceau,
  estomperLaCase,
  FOIL_PALETTE_FALLBACK,
  mesurerCouvertureGrattee,
  peindreSurfaceDuTicket,
  readFoilPalette,
  rendreLesGravats,
  tamponnerLeTrait,
} from '../lib/scratch-canvas';
import { rearmerLaCase, scratchKeyAction } from '../lib/scratch-cell-state';
import { declencherRetourHaptique } from '../lib/scratch-haptics';
import {
  type DebrisParticle,
  type Palette,
  type Point,
  semerLesGravats,
} from '../lib/scratch-particles';

// La couverture lit getImageData : au plus ~8 lectures par seconde, quelle que
// soit la vitesse du geste.
const COVERAGE_CHECK_MS = 120;

interface ScratchCellProps {
  index: number;
  disabled?: boolean;
  pending?: boolean;
  onReveal: (index: number) => void;
  sound?: boolean;
  /** Incrémenté par la route quand la révélation de cette case a échoué. */
  resetSignal?: number;
}

function capturerLePointeur(canvas: HTMLCanvasElement, pointerId: number): void {
  try {
    canvas.setPointerCapture(pointerId);
  } catch {
    // Identifiant déjà relâché : la capture est un confort, pas un prérequis.
  }
}

export function ScratchCell({
  index,
  disabled = false,
  pending = false,
  onReveal,
  sound = false,
  resetSignal = 0,
}: ScratchCellProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const debrisCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const activePointerRef = useRef<number | null>(null);
  const firedRef = useRef(false);
  const moveCountRef = useRef(0);
  const lastCoverageRef = useRef(0);
  const lastPointRef = useRef<Point | null>(null);
  const pendingPointRef = useRef<Point | null>(null);
  const rafRef = useRef<number | null>(null);
  const debrisRafRef = useRef<number | null>(null);
  const lastTimeRef = useRef(0);
  const pressureRef = useRef(0.5);
  const lastHapticRef = useRef(Number.NEGATIVE_INFINITY);
  const hapticBadgeRef = useRef<HTMLSpanElement | null>(null);
  const brushRef = useRef(18);
  const reducedMotionRef = useRef(false);
  const spriteRef = useRef<HTMLCanvasElement | null>(null);
  const paletteRef = useRef<Palette>(FOIL_PALETTE_FALLBACK);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const particlesRef = useRef<DebrisParticle[]>([]);
  const debrisTimeRef = useRef(0);
  const revealRef = useRef<(() => void) | null>(null);
  const resetRef = useRef<((animate?: boolean) => void) | null>(null);
  const lastResetSignalRef = useRef(resetSignal);
  const onRevealRef = useRef(onReveal);
  const disabledRef = useRef(disabled || pending);
  const soundRef = useRef(sound);

  useEffect(() => {
    onRevealRef.current = onReveal;
  }, [onReveal]);

  useEffect(() => {
    disabledRef.current = disabled || pending;
  }, [disabled, pending]);

  useEffect(() => {
    // Le commutateur a un seul propriétaire : la route. Ici on recopie la prop
    // dans une ref sans jamais l'éteindre au démontage — révéler la première
    // case ne doit pas couper le son des quinze autres.
    soundRef.current = sound;
  }, [sound]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const debrisCanvas = debrisCanvasRef.current;

    // Un seul tampon de pinceau par passe : le rayon suit la taille de la case.
    const buildSprite = (radius: number) => {
      spriteRef.current = creerTamponDePinceau(radius, index);
    };

    const paint = () => {
      // matchMedia alloue : une lecture par passe, jamais une par tampon.
      reducedMotionRef.current = prefersReducedMotion();
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const w = rect.width;
      const h = rect.height;
      sizeRef.current = { w, h };
      const radius = scratchBrushRadius(w, h);
      brushRef.current = radius;

      const palette = readFoilPalette();
      paletteRef.current = palette;

      if (debrisCanvas) {
        debrisCanvas.width = canvas.width;
        debrisCanvas.height = canvas.height;
      }
      particlesRef.current = [];

      peindreSurfaceDuTicket(ctx, { w, h, index, palette });
      buildSprite(radius);
    };

    paint();

    const checkCoverage = () => {
      if (firedRef.current) return;
      if (mesurerCouvertureGrattee(ctx, canvas.width, canvas.height) >= SCRATCH_REVEAL_THRESHOLD) {
        dissolveAndReveal();
      }
    };

    // ---- Gravats -----------------------------------------------------------

    const drawDebris = (now: number) => {
      debrisRafRef.current = null;
      const dctx = debrisCanvas ? debrisCanvas.getContext('2d') : null;
      if (!dctx || !debrisCanvas) return;
      const frame = rendreLesGravats(
        dctx,
        debrisCanvas,
        particlesRef.current,
        debrisTimeRef.current,
        now,
        sizeRef.current,
      );
      particlesRef.current = frame.particles;
      debrisTimeRef.current = frame.time;
      if (frame.animated) debrisRafRef.current = requestAnimationFrame(drawDebris);
    };

    const startDebris = () => {
      if (reducedMotionRef.current) return;
      if (debrisRafRef.current !== null) return;
      debrisTimeRef.current = 0;
      debrisRafRef.current = requestAnimationFrame(drawDebris);
    };

    const spawnDebris = (
      x: number,
      y: number,
      dirX: number,
      dirY: number,
      len: number,
      speed: number,
      random: () => number,
    ) => {
      const count = scratchDebrisCount(speed);
      if (count === 0 || reducedMotionRef.current) return;
      particlesRef.current = semerLesGravats(
        particlesRef.current,
        paletteRef.current,
        count,
        { x, y, dirX, dirY, len },
        random,
      );
      startDebris();
    };

    // ---- Tampons -----------------------------------------------------------

    const stampStroke = (from: Point, to: Point, now: number) => {
      const sprite = spriteRef.current;
      if (!sprite) return;
      const speed = tamponnerLeTrait(ctx, sprite, from, to, now, {
        radius: brushRef.current,
        pressure: pressureRef.current,
        lastTime: lastTimeRef.current,
        moveCount: moveCountRef.current,
        index,
        spawn: spawnDebris,
      });
      if (soundRef.current) {
        primeScratchAudio();
        scratchTone(speed);
      }
      const hapticTime = declencherRetourHaptique({
        now,
        lastHaptic: lastHapticRef.current,
        badge: hapticBadgeRef.current,
        reducedMotion: reducedMotionRef.current,
      });
      if (hapticTime !== null) lastHapticRef.current = hapticTime;
    };

    // ---- Révélation --------------------------------------------------------

    const dissolveAndReveal = () => {
      if (firedRef.current) return;
      firedRef.current = true;
      estomperLaCase([canvas, debrisCanvas], reducedMotionRef.current);
      onRevealRef.current(index);
    };

    const reinitialiserLaCase = (animer = true) => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (debrisRafRef.current !== null) {
        cancelAnimationFrame(debrisRafRef.current);
        debrisRafRef.current = null;
      }
      pendingPointRef.current = null;
      lastPointRef.current = null;
      drawingRef.current = false;
      activePointerRef.current = null;
      particlesRef.current = [];
      debrisTimeRef.current = 0;
      moveCountRef.current = 0;
      lastCoverageRef.current = 0;
      lastTimeRef.current = 0;
      pressureRef.current = 0.5;
      lastHapticRef.current = Number.NEGATIVE_INFINITY;
      firedRef.current = false;
      try {
        hapticBadgeRef.current?.classList.remove('scratch-haptic-pulse');
      } catch {
        // Badge déjà démonté : rien à réarmer.
      }
      silenceScratch();
      reducedMotionRef.current = prefersReducedMotion();
      // Repart du métal intact : le canvas et la couche de gravats sont
      // entièrement repeints, sans conserver les trous du grattage échoué.
      paint();
      rearmerLaCase(canvas, debrisCanvas, {
        animate: animer,
        reducedMotion: reducedMotionRef.current,
      });
    };

    revealRef.current = dissolveAndReveal;
    resetRef.current = reinitialiserLaCase;

    const checkCoverageIfDue = (now: number) => {
      if (now - lastCoverageRef.current < COVERAGE_CHECK_MS) return;
      lastCoverageRef.current = now;
      checkCoverage();
    };

    // ---- Une seule image en vol -------------------------------------------

    const flush = (now: number) => {
      rafRef.current = null;
      const point = pendingPointRef.current;
      if (!point) {
        lastTimeRef.current = now;
        return;
      }
      pendingPointRef.current = null;
      const from = lastPointRef.current ?? point;
      stampStroke(from, point, now);
      lastPointRef.current = point;
      lastTimeRef.current = now;
      moveCountRef.current += 1;
      checkCoverageIfDue(now);
    };

    const queuePoint = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      pendingPointRef.current = { x: clientX - rect.left, y: clientY - rect.top };
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(flush);
      }
    };

    const observer = new ResizeObserver(() => {
      if (moveCountRef.current === 0) {
        paint();
        return;
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      pendingPointRef.current = null;

      // La zone grattée survit : copie à l'ancienne taille, repeinture, puis
      // réapplication de la copie sous transformation identité.
      const snapshot = document.createElement('canvas');
      snapshot.width = canvas.width;
      snapshot.height = canvas.height;
      const snapshotCtx = snapshot.getContext('2d');
      if (snapshotCtx) snapshotCtx.drawImage(canvas, 0, 0);

      paint();

      // L'instantané porte déjà le métal ET les trous : le rejouer en 'copy'
      // remplace la destination, alpha compris. Un 'source-over' sur un métal
      // opaque ne peut pas réintroduire de transparence — il guérissait la case.
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(snapshot, 0, 0, canvas.width, canvas.height);
      ctx.restore();
      // restore() rend 'source-over' et globalAlpha 1 à la passe suivante.
    });
    observer.observe(canvas);

    // ---- Pointer Events ----------------------------------------------------

    const onPointerDown = (event: PointerEvent) => {
      // Un seul pointeur gratte : un second doigt ne prend pas le relais.
      if (disabledRef.current || drawingRef.current) return;
      if (firedRef.current) {
        // Filet de sécurité si la route n'a pas encore signalé l'échec : la
        // case se réarme sans conserver un canvas vide.
        reinitialiserLaCase(false);
      }
      event.preventDefault();
      capturerLePointeur(canvas, event.pointerId);
      drawingRef.current = true;
      activePointerRef.current = event.pointerId;
      pendingPointRef.current = null;
      pressureRef.current = event.pressure > 0 ? event.pressure : 0.5;
      const now = performance.now();
      lastTimeRef.current = now;
      const rect = canvas.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      lastPointRef.current = point;
      // Un appui immobile doit effacer : len = 0, donc alpha plein.
      stampStroke(point, point, now);
      moveCountRef.current += 1;
      checkCoverageIfDue(now);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!drawingRef.current) return;
      if (event.pointerId !== activePointerRef.current) return;
      if (event.pressure > 0) pressureRef.current = event.pressure;
      queuePoint(event.clientX, event.clientY);
    };

    const stopDrawing = (event: PointerEvent) => {
      if (!drawingRef.current) return;
      // Seul le pointeur propriétaire du trait peut le terminer.
      if (event.pointerId !== activePointerRef.current) return;
      drawingRef.current = false;
      activePointerRef.current = null;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      // Aucun échantillon perdu : le trait en attente est vidé avant le test.
      flush(performance.now());
      pendingPointRef.current = null;
      lastPointRef.current = null;
      silenceScratch();
      checkCoverage();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', stopDrawing);
    canvas.addEventListener('pointercancel', stopDrawing);
    canvas.addEventListener('pointerleave', stopDrawing);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (debrisRafRef.current !== null) {
        cancelAnimationFrame(debrisRafRef.current);
        debrisRafRef.current = null;
      }
      pendingPointRef.current = null;
      drawingRef.current = false;
      activePointerRef.current = null;
      particlesRef.current = [];
      revealRef.current = null;
      resetRef.current = null;
      silenceScratch();
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', stopDrawing);
      canvas.removeEventListener('pointercancel', stopDrawing);
      canvas.removeEventListener('pointerleave', stopDrawing);
    };
  }, [index]);

  useEffect(() => {
    if (resetSignal === lastResetSignalRef.current) return;
    lastResetSignalRef.current = resetSignal;
    resetRef.current?.();
  }, [resetSignal]);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    const action = scratchKeyAction(event.key, {
      disabled: disabledRef.current,
      repeat: event.repeat,
      fired: firedRef.current,
    });
    if (action === 'none') return;
    if (action === 'reset-and-reveal') {
      // Même réarmement que le pointeur, puis révélation immédiate : le clavier
      // ne reste jamais inerte après un échec réseau.
      resetRef.current?.(false);
    }
    revealRef.current?.();
  };

  const isDisabled = disabled || pending;

  return (
    <button
      type="button"
      disabled={isDisabled}
      aria-label={`Case ${index + 1}, non révélée`}
      aria-busy={pending || undefined}
      onKeyDown={handleKeyDown}
      className={[
        'carbon relative block aspect-[3/5] w-full touch-none select-none overflow-hidden rounded-sheet p-0 text-left',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-vellum',
        isDisabled ? 'cursor-not-allowed opacity-70' : 'cursor-grab',
      ].join(' ')}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] m-auto h-1/2 w-1/2 text-vellum opacity-[0.07]"
      >
        <path d="M12 2.5 20 7v10l-8 4.5L4 17V7Z" />
      </svg>
      <span
        ref={hapticBadgeRef}
        aria-hidden="true"
        data-haptic-badge="true"
        className="scratch-haptic-badge pointer-events-none absolute right-1.5 top-1.5 z-[2] h-2 w-2 rounded-full bg-brass"
      />
      {pending ? (
        <div aria-hidden="true" className="absolute inset-0 z-[2] flex items-center justify-center">
          <span className="font-mono text-2xl font-bold text-vellum/60">?</span>
        </div>
      ) : null}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 z-0 h-full w-full cursor-crosshair touch-none select-none"
      />
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1] block">
        <canvas ref={debrisCanvasRef} className="pointer-events-none block h-full w-full" />
      </span>
      {pending ? (
        <div
          aria-hidden="true"
          className={`${REVEAL_ANIMATION_BASE_CLASS} absolute inset-0 z-10 flex items-center justify-center bg-cabinet/70`}
        >
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-brass">
            Révélation…
          </span>
        </div>
      ) : null}
    </button>
  );
}
