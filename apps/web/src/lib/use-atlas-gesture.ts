import type { Dispatch, RefObject, SetStateAction } from 'react';
import { useEffect } from 'react';
import {
  boxToViewBox,
  clampBox,
  type MapBox,
  minBoxWidth,
  panBox,
  viewBoxToBox,
  zoomBoxAt,
} from './atlas-gesture';
import {
  ATLAS_ZOOM_MS,
  type AtlasTransition,
  DOUBLE_TAP_DISTANCE,
  DOUBLE_TAP_MS,
  interpolateViewBox,
  TOUCH_TAP_DEFER_MS,
} from './atlas-view';
import { prefersReducedMotion } from './reduced-motion';

export interface AtlasGestureOptions {
  svgRef: RefObject<SVGSVGElement | null>;
  baseViewBox: string;
  ready: boolean;
  zoomRun: RefObject<number>;
  gestureRun: RefObject<number>;
  replayEntityAction: RefObject<(kind: string, code: string) => void>;
  setTransition: Dispatch<SetStateAction<AtlasTransition | null>>;
  setMapDisplaced: Dispatch<SetStateAction<boolean>>;
  setViewBoxState: Dispatch<SetStateAction<string | null>>;
}

/**
 * Le doigt pilote la carte : un pointeur glisse, deux pincent, un double appui
 * resserre. Le `viewBox` est écrit directement sur le SVG — aucun état React ne
 * bouge pendant un mouvement, seuls « la carte est déplacée » (à la fin d'un
 * geste) et le niveau (ailleurs) provoquent un rendu.
 *
 * La capture du clic est posée sur la racine : un glissement avale le clic
 * qu'un navigateur émet après un geste, pour qu'un département ne s'ouvre pas
 * parce qu'on a déplacé la carte. Un appui tactile sur une entité est en plus
 * différé de `TOUCH_TAP_DEFER_MS` : un second appui dans la fenêtre de double
 * appui annule le report et zoome, au lieu d'ouvrir le niveau au premier tap.
 * Un clic souris, lui, part immédiatement.
 */
export function useAtlasMapGesture({
  svgRef,
  baseViewBox,
  ready,
  zoomRun,
  gestureRun,
  replayEntityAction,
  setTransition,
  setMapDisplaced,
  setViewBoxState,
}: AtlasGestureOptions): void {
  useEffect(() => {
    const svg = svgRef.current;
    if (svg === null || !ready) return;
    // Un niveau s'ouvre sur son propre cadre : le déplacement ne le suit pas.
    setMapDisplaced(false);

    const base = viewBoxToBox(baseViewBox);
    if (base === null) return;
    const floor = minBoxWidth(base);

    const pointers = new Map<number, { x: number; y: number }>();
    let pan: { startX: number; startY: number; startBox: MapBox } | null = null;
    let pinch: { distance: number; midX: number; midY: number; startBox: MapBox } | null = null;
    let suppressClick = false;
    let moved = false;
    let lastTap: { at: number; x: number; y: number } | null = null;
    /** Type du dernier pointeur : un clic souris ne doit jamais être différé. */
    let lastPointerType = 'mouse';
    /** Le clic tactile en attente, et l'action qu'il rejouera s'il n'est pas annulé. */
    let pendingEntity: {
      timer: ReturnType<typeof setTimeout>;
      kind: string;
      code: string;
    } | null = null;

    const clearPendingEntity = (): void => {
      if (pendingEntity === null) return;
      clearTimeout(pendingEntity.timer);
      pendingEntity = null;
    };

    const currentBox = (): MapBox | null =>
      viewBoxToBox(svg.getAttribute('viewBox') ?? baseViewBox);

    const write = (box: MapBox): void => {
      const viewBox = boxToViewBox(box);
      if (viewBox !== '') svg.setAttribute('viewBox', viewBox);
    };

    const settle = (box: MapBox): void => {
      setMapDisplaced(boxToViewBox(box) !== boxToViewBox(base));
    };

    // Un geste commence : il coupe le recadrage en vol, sinon la boucle d'images
    // du niveau et le doigt écriraient le même attribut à tour de rôle.
    const beginGesture = (): void => {
      zoomRun.current += 1;
      gestureRun.current += 1;
      setTransition(null);
      const live = svg.getAttribute('viewBox');
      if (live !== null) setViewBoxState(live);
    };

    // La capture n'est posée qu'une fois le glissement avéré : prise dès
    // `pointerdown`, elle redirige aussi le clic de compatibilité vers le SVG
    // et la sélection d'une commune ne serait plus jamais atteinte.
    const capture = (pointerId: number): void => {
      try {
        svg.setPointerCapture(pointerId);
      } catch {
        // Un événement synthétique n'a pas de pointeur actif : la capture est un confort.
      }
    };

    const animateTo = (target: MapBox): void => {
      const from = currentBox();
      const targetViewBox = boxToViewBox(target);
      if (from === null || targetViewBox === '') return;
      const apply = (): void => {
        write(target);
        setViewBoxState(targetViewBox);
        settle(target);
      };
      if (prefersReducedMotion()) {
        apply();
        return;
      }
      const run = gestureRun.current + 1;
      gestureRun.current = run;
      const startedAt = performance.now();
      const fromTuple: [number, number, number, number] = [from.x, from.y, from.w, from.h];
      const toTuple: [number, number, number, number] = [target.x, target.y, target.w, target.h];
      const step = (now: number): void => {
        if (gestureRun.current !== run) return;
        const progress = Math.min(1, (now - startedAt) / ATLAS_ZOOM_MS);
        svg.setAttribute(
          'viewBox',
          interpolateViewBox(fromTuple, toTuple, 1 - (1 - progress) ** 3),
        );
        if (progress < 1) {
          requestAnimationFrame(step);
          return;
        }
        apply();
      };
      requestAnimationFrame(step);
    };

    const zoomAtPoint = (clientX: number, clientY: number): void => {
      const rect = svg.getBoundingClientRect();
      const box = currentBox();
      if (rect.width <= 0 || box === null) return;
      // Déjà au plus près : le second double appui ramène le cadre du niveau.
      if (box.w <= floor * 1.01) {
        animateTo(base);
        return;
      }
      const scale = box.w / rect.width;
      const anchorU = box.x + (clientX - rect.left) * scale;
      const anchorV = box.y + (clientY - rect.top) * scale;
      animateTo(zoomBoxAt(box, 0.5, anchorU, anchorV, base, floor));
    };

    /** Un second appui de la fenêtre de double appui annule le report en cours. */
    const cancelPendingOnSecondTap = (event: PointerEvent): void => {
      if (event.pointerType === 'mouse' || pendingEntity === null || lastTap === null) return;
      const recent = Date.now() - lastTap.at <= DOUBLE_TAP_MS;
      const close =
        Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) <= DOUBLE_TAP_DISTANCE;
      if (recent && close) clearPendingEntity();
    };

    /** Le premier doigt pose le glissement, sur le cadre affiché. */
    const startPan = (event: PointerEvent): void => {
      moved = false;
      suppressClick = false;
      pinch = null;
      beginGesture();
      const box = currentBox();
      pan = box === null ? null : { startX: event.clientX, startY: event.clientY, startBox: box };
    };

    /** Le second doigt pose le pincement, et déplace la carte à deux. */
    const startPinch = (): void => {
      const [first, second] = [...pointers.values()];
      if (first === undefined || second === undefined) return;
      const box = currentBox();
      if (box === null) return;
      for (const pointerId of pointers.keys()) capture(pointerId);
      pan = null;
      moved = true;
      suppressClick = true;
      pinch = {
        distance: Math.hypot(second.x - first.x, second.y - first.y),
        midX: (first.x + second.x) / 2,
        midY: (first.y + second.y) / 2,
        startBox: box,
      };
    };

    const onPointerDown = (event: PointerEvent): void => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      lastPointerType = event.pointerType;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      // Un second appui de la fenêtre de double appui annule le report en cours :
      // c'est lui qui zoome, jamais l'action du premier appui.
      cancelPendingOnSecondTap(event);
      if (pointers.size === 1) {
        startPan(event);
        return;
      }
      if (pointers.size === 2) startPinch();
    };

    /** Le pincement, s'il est en cours : il consomme le mouvement. */
    const trackPinch = (rect: DOMRect): boolean => {
      if (pinch === null || pointers.size < 2) return false;
      const [first, second] = [...pointers.values()];
      if (first === undefined || second === undefined) return false;
      const distance = Math.hypot(second.x - first.x, second.y - first.y);
      if (distance <= 0 || pinch.distance <= 0) return false;
      const midX = (first.x + second.x) / 2;
      const midY = (first.y + second.y) / 2;
      const scale = pinch.startBox.w / rect.width;
      const anchorU = pinch.startBox.x + (pinch.midX - rect.left) * scale;
      const anchorV = pinch.startBox.y + (pinch.midY - rect.top) * scale;
      const zoomed = zoomBoxAt(
        pinch.startBox,
        pinch.distance / distance,
        anchorU,
        anchorV,
        base,
        floor,
      );
      // Les deux doigts emportent aussi leur milieu : pincer et glisser ensemble.
      write(clampBox(panBox(zoomed, midX - pinch.midX, midY - pinch.midY, rect.width), base));
      return true;
    };

    /** Le glissement d'un seul doigt, une fois le seuil franchi. */
    const trackPan = (event: PointerEvent, rect: DOMRect): void => {
      if (pan === null) return;
      const dx = event.clientX - pan.startX;
      const dy = event.clientY - pan.startY;
      if (Math.hypot(dx, dy) > 8) {
        if (!moved) capture(event.pointerId);
        moved = true;
        suppressClick = true;
      }
      write(clampBox(panBox(pan.startBox, dx, dy, rect.width), base));
    };

    const onPointerMove = (event: PointerEvent): void => {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0) return;
      if (trackPinch(rect)) return;
      trackPan(event, rect);
    };

    /** Relâche la capture d'un pointeur, sans bruit pour un pointeur synthétique. */
    const releasePointer = (pointerId: number): void => {
      try {
        svg.releasePointerCapture(pointerId);
      } catch {
        // Idem : un pointeur synthétique n'a jamais été capturé.
      }
    };

    /** Un doigt reste : le glissement reprend depuis sa position. */
    const resumePan = (): void => {
      const remaining = [...pointers.values()][0];
      const box = currentBox();
      pinch = null;
      moved = true;
      suppressClick = true;
      pan =
        remaining === undefined || box === null
          ? null
          : { startX: remaining.x, startY: remaining.y, startBox: box };
    };

    /** Un appui simple : soit il prolonge un double appui (zoom), soit il l'ouvre. */
    const handleTap = (event: PointerEvent): void => {
      const now = Date.now();
      if (
        lastTap !== null &&
        now - lastTap.at <= DOUBLE_TAP_MS &&
        Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) <= DOUBLE_TAP_DISTANCE
      ) {
        lastTap = null;
        // Le second appui est un zoom : le report du premier appui est annulé, et
        // le clic de compatibilité de ce second appui est avalé au passage.
        clearPendingEntity();
        suppressClick = true;
        zoomAtPoint(event.clientX, event.clientY);
        return;
      }
      lastTap = { at: now, x: event.clientX, y: event.clientY };
    };

    const onPointerUp = (event: PointerEvent): void => {
      pointers.delete(event.pointerId);
      releasePointer(event.pointerId);

      if (pointers.size > 0) {
        if (pointers.size === 1) resumePan();
        return;
      }

      const box = currentBox();
      if (box !== null) settle(box);
      const isTap = pan !== null && !moved;
      pan = null;
      pinch = null;
      moved = false;
      if (!isTap) {
        lastTap = null;
        return;
      }
      handleTap(event);
    };

    /** L'entité que le clic tactile désigne, quand il en désigne une. */
    const entityFromClick = (event: MouseEvent): { kind: string; code: string } | null => {
      const target = event.target;
      if (!(target instanceof Element)) return null;
      // Un clic sur le fond de la carte n'a aucune entité : il ne se diffère pas.
      const entity = target.closest('[data-entity-kind]');
      if (entity === null) return null;
      const kind = entity.getAttribute('data-entity-kind');
      const code = entity.getAttribute('data-entity-code');
      if (kind === null || code === null) return null;
      return { kind, code };
    };

    /** Diffère l'action : un second appui peut encore arriver et zoomer. */
    const deferEntityAction = (event: MouseEvent, kind: string, code: string): void => {
      // Le clic de compatibilité est étouffé, puis l'action rejouée explicitement
      // si la fenêtre de double appui se referme sans lui.
      event.stopPropagation();
      event.preventDefault();
      clearPendingEntity();
      const timer = setTimeout(() => {
        pendingEntity = null;
        replayEntityAction.current(kind, code);
      }, TOUCH_TAP_DEFER_MS);
      pendingEntity = { timer, kind, code };
    };

    const onClickCapture = (event: MouseEvent): void => {
      if (suppressClick) {
        suppressClick = false;
        event.stopPropagation();
        event.preventDefault();
        return;
      }
      // Souris : le clic doit partir immédiatement, sans report ni latence ajoutée.
      if (lastPointerType === 'mouse') return;
      const entity = entityFromClick(event);
      if (entity === null) return;
      deferEntityAction(event, entity.kind, entity.code);
    };

    svg.addEventListener('pointerdown', onPointerDown);
    svg.addEventListener('pointermove', onPointerMove);
    svg.addEventListener('pointerup', onPointerUp);
    svg.addEventListener('pointercancel', onPointerUp);
    svg.addEventListener('click', onClickCapture, true);

    return () => {
      // Un niveau qui change annule le report : l'entité de l'ancien cadre ne doit
      // pas s'ouvrir après coup, et un démontage ne laisse aucun minuteur.
      clearPendingEntity();
      gestureRun.current += 1;
      svg.removeEventListener('pointerdown', onPointerDown);
      svg.removeEventListener('pointermove', onPointerMove);
      svg.removeEventListener('pointerup', onPointerUp);
      svg.removeEventListener('pointercancel', onPointerUp);
      svg.removeEventListener('click', onClickCapture, true);
    };
  }, [
    baseViewBox,
    ready,
    svgRef,
    zoomRun,
    gestureRun,
    replayEntityAction,
    setTransition,
    setMapDisplaced,
    setViewBoxState,
  ]);
}
