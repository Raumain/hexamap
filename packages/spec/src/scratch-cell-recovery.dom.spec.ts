import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Root } from 'react-dom/client';

interface ContextStats {
  fillRectCount: () => number;
  drawImageCount: () => number;
  destinationOutDraws: () => number;
}

interface ScratchTestHarness {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  createElement: typeof import('react').createElement;
  createRoot: typeof import('react-dom/client').createRoot;
  ScratchCell: typeof import('../../../apps/web/src/components/scratch-cell').ScratchCell;
}

type MatchMedia = typeof window.matchMedia;

const statsByCanvas = new WeakMap<HTMLCanvasElement, ContextStats>();
const contextByCanvas = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();
let harness: ScratchTestHarness;
const roots: Root[] = [];
const containers: HTMLElement[] = [];
let originalMatchMedia: MatchMedia | null = null;
let originalVibrate: PropertyDescriptor | undefined;
let currentReducedMotion = false;

GlobalRegistrator.register({ url: 'http://localhost/' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

function fakeMatchMedia(query: string): MediaQueryList {
  const matches = query.includes('prefers-reduced-motion') && currentReducedMotion;
  return {
    matches,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  } as unknown as MediaQueryList;
}

function createFakeContext(): { context: CanvasRenderingContext2D; stats: ContextStats } {
  const gradient = { addColorStop: () => undefined };
  let composite = 'source-over';
  let fillRects = 0;
  let drawImages = 0;
  let destinationOut = 0;

  const context: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    textAlign: 'start',
    textBaseline: 'alphabetic',
    font: '',
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createImageData: (width: number, height: number) => ({
      data: new Uint8ClampedArray(width * height * 4),
      width,
      height,
    }),
    createPattern: () => ({}),
    putImageData: () => undefined,
    fillRect: () => {
      fillRects += 1;
    },
    drawImage: () => {
      drawImages += 1;
      if (composite === 'destination-out') destinationOut += 1;
    },
    save: () => undefined,
    restore: () => undefined,
    translate: () => undefined,
    rotate: () => undefined,
    fill: () => undefined,
    beginPath: () => undefined,
    arc: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    stroke: () => undefined,
    fillText: () => undefined,
    setTransform: () => undefined,
    clearRect: () => undefined,
    getImageData: (_x: number, _y: number, width: number, height: number) => {
      const data = new Uint8ClampedArray(width * height * 4);
      for (let i = 3; i < data.length; i += 4) data[i] = 255;
      return { data, width, height };
    },
  };
  Object.defineProperty(context, 'globalCompositeOperation', {
    enumerable: true,
    get: () => composite,
    set: (value: string) => {
      composite = value;
    },
  });

  return {
    context: context as unknown as CanvasRenderingContext2D,
    stats: {
      fillRectCount: () => fillRects,
      drawImageCount: () => drawImages,
      destinationOutDraws: () => destinationOut,
    },
  };
}

function installCanvasStubs(): void {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value(this: HTMLCanvasElement): CanvasRenderingContext2D | null {
      const existing = contextByCanvas.get(this);
      if (existing) return existing;
      const created = createFakeContext();
      contextByCanvas.set(this, created.context);
      statsByCanvas.set(this, created.stats);
      return created.context;
    },
  });
  Object.defineProperty(HTMLCanvasElement.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({
      x: 0,
      y: 0,
      width: 100,
      height: 160,
      top: 0,
      left: 0,
      right: 100,
      bottom: 160,
      toJSON: () => ({}),
    }),
  });
}

beforeAll(async () => {
  const react = await import('react');
  const reactDomClient = await import('react-dom/client');
  const component = await import('../../../apps/web/src/components/scratch-cell');
  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
    ScratchCell: component.ScratchCell,
  };
  originalMatchMedia = window.matchMedia.bind(window);
  window.matchMedia = ((query: string) => fakeMatchMedia(query)) as MatchMedia;
  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    writable: true,
    value: class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  });
  installCanvasStubs();
  originalVibrate = Object.getOwnPropertyDescriptor(navigator, 'vibrate');
});

afterEach(async () => {
  for (const root of roots.splice(0)) {
    await harness.act(() => root.unmount());
  }
  for (const container of containers.splice(0)) container.remove();
  if (originalVibrate) {
    Object.defineProperty(navigator, 'vibrate', originalVibrate);
  } else {
    delete (navigator as { vibrate?: unknown }).vibrate;
  }
  currentReducedMotion = false;
});

afterAll(() => {
  if (originalMatchMedia) window.matchMedia = originalMatchMedia;
  GlobalRegistrator.unregister();
});

function setReducedMotion(reduced: boolean): void {
  currentReducedMotion = reduced;
}

function renderCell(options: { onReveal: (index: number) => void; resetSignal?: number }) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  containers.push(container);
  const root = harness.createRoot(container);
  roots.push(root);

  const draw = async (resetSignal = 0) => {
    await harness.act(() => {
      root.render(
        harness.createElement(harness.ScratchCell, {
          index: 2,
          resetSignal,
          onReveal: options.onReveal,
          sound: false,
        }),
      );
    });
  };

  return { container, draw };
}

function dispatchKey(button: HTMLButtonElement, key: string): Promise<void> {
  return harness.act(() => {
    button.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
}

function dispatchPointerDown(canvas: HTMLCanvasElement): Promise<void> {
  return harness.act(() => {
    const event = new MouseEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      clientX: 50,
      clientY: 80,
    });
    Object.defineProperties(event, {
      pointerId: { value: 7 },
      pressure: { value: 0.5 },
    });
    canvas.dispatchEvent(event);
  });
}

describe('B12 — ScratchCell réarmée après échec de grattage', () => {
  it('restaure le canvas, réautorise clavier et pointeur, sans double appel', async () => {
    setReducedMotion(false);
    let reveals = 0;
    const view = renderCell({
      onReveal: () => {
        reveals += 1;
      },
    });
    await view.draw(0);
    const button = view.container.querySelector('button');
    const canvases = view.container.querySelectorAll('canvas');
    const canvas = canvases[0];
    const debris = canvases[1];
    expect(button).not.toBeNull();
    expect(canvas).toBeDefined();
    expect(debris).toBeDefined();
    if (!button || !canvas || !debris) return;
    const stats = statsByCanvas.get(canvas);
    expect(stats).toBeDefined();
    const paintedInitially = stats?.fillRectCount() ?? 0;
    expect(paintedInitially).toBeGreaterThan(0);

    await dispatchKey(button, 'Enter');
    expect(reveals).toBe(1);
    expect(canvas.style.opacity).toBe('0');

    await view.draw(1);
    expect(reveals).toBe(1);
    expect(canvas.style.opacity).toBe('1');
    expect(canvas.style.transition).toContain('opacity');
    expect(debris.style.opacity).toBe('1');
    expect(stats?.fillRectCount() ?? 0).toBeGreaterThan(paintedInitially);

    await dispatchKey(button, 'Enter');
    expect(reveals).toBe(2);

    await view.draw(2);
    expect(reveals).toBe(2);
    await dispatchKey(button, ' ');
    expect(reveals).toBe(3);

    await view.draw(3);
    expect(reveals).toBe(3);
    const drawsBeforePointer = stats?.drawImageCount() ?? 0;
    await dispatchPointerDown(canvas);
    expect(reveals).toBe(3);
    expect(stats?.drawImageCount() ?? 0).toBeGreaterThan(drawsBeforePointer);
    expect(stats?.destinationOutDraws() ?? 0).toBeGreaterThan(0);
  });

  it('respecte prefers-reduced-motion : restauration instantanée sans fondu', async () => {
    setReducedMotion(true);
    let reveals = 0;
    const view = renderCell({
      onReveal: () => {
        reveals += 1;
      },
    });
    await view.draw(0);
    const button = view.container.querySelector('button');
    const canvases = view.container.querySelectorAll('canvas');
    const canvas = canvases[0];
    const debris = canvases[1];
    if (!button || !canvas || !debris) throw new Error('ScratchCell non rendue');
    const stats = statsByCanvas.get(canvas);
    const paintedInitially = stats?.fillRectCount() ?? 0;

    await dispatchKey(button, 'Enter');
    expect(reveals).toBe(1);
    expect(canvas.style.opacity).toBe('0');

    await view.draw(1);
    expect(reveals).toBe(1);
    expect(canvas.style.transition).toBe('');
    expect(canvas.style.opacity).toBe('');
    expect(debris.style.transition).toBe('');
    expect(debris.style.opacity).toBe('');
    expect(stats?.fillRectCount() ?? 0).toBeGreaterThan(paintedInitially);

    await dispatchKey(button, ' ');
    expect(reveals).toBe(2);
  });
});

describe('C24 — ScratchCell : retour haptique et repli visuel', () => {
  it('sans navigator.vibrate, le premier trait pulse le badge', async () => {
    setReducedMotion(false);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: undefined });
    const view = renderCell({ onReveal: () => undefined });
    await view.draw(0);
    const canvas = view.container.querySelector('canvas');
    const badge = view.container.querySelector('[data-haptic-badge]');
    expect(canvas).not.toBeNull();
    expect(badge).not.toBeNull();
    if (!canvas || !badge) return;
    expect(badge.classList.contains('scratch-haptic-pulse')).toBe(false);

    await dispatchPointerDown(canvas);
    expect(badge.classList.contains('scratch-haptic-pulse')).toBe(true);
  });

  it('sous mouvement réduit et sans vibration, le badge ne pulse pas', async () => {
    setReducedMotion(true);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: undefined });
    const view = renderCell({ onReveal: () => undefined });
    await view.draw(0);
    const canvas = view.container.querySelector('canvas');
    const badge = view.container.querySelector('[data-haptic-badge]');
    if (!canvas || !badge) throw new Error('ScratchCell non rendue');

    await dispatchPointerDown(canvas);
    expect(badge.classList.contains('scratch-haptic-pulse')).toBe(false);
  });

  it('avec navigator.vibrate, vibre(8) et le badge ne pulse pas', async () => {
    setReducedMotion(false);
    const calls: Array<number | number[]> = [];
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: (pattern: number | number[]) => {
        calls.push(pattern);
        return true;
      },
    });
    const view = renderCell({ onReveal: () => undefined });
    await view.draw(0);
    const canvas = view.container.querySelector('canvas');
    const badge = view.container.querySelector('[data-haptic-badge]');
    if (!canvas || !badge) throw new Error('ScratchCell non rendue');

    await dispatchPointerDown(canvas);
    expect(calls).toEqual([8]);
    expect(badge.classList.contains('scratch-haptic-pulse')).toBe(false);
  });
});
