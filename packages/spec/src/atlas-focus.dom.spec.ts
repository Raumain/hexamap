import { afterAll, afterEach, describe, expect, it, mock } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { focusLevelTitle } from '../../../apps/web/src/lib/atlas-view';

// E40 — le titre de niveau reprend le focus sans remonter le viewport.

GlobalRegistrator.register({ url: 'http://localhost/' });

const originalScrollX = Object.getOwnPropertyDescriptor(window, 'scrollX');
const originalScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY');
const originalScrollTo = Object.getOwnPropertyDescriptor(window, 'scrollTo');

afterEach(() => {
  if (originalScrollX !== undefined) {
    Object.defineProperty(window, 'scrollX', originalScrollX);
  }
  if (originalScrollY !== undefined) {
    Object.defineProperty(window, 'scrollY', originalScrollY);
  }
  if (originalScrollTo !== undefined) {
    Object.defineProperty(window, 'scrollTo', originalScrollTo);
  }
});

afterAll(() => {
  GlobalRegistrator.unregister();
});

function heading(): HTMLHeadingElement {
  return document.createElement('h2');
}

describe('E40 — le focus du titre de niveau ne remonte pas la page', () => {
  it('demande le focus avec `preventScroll`', () => {
    const element = heading();
    const focus = mock((_options?: FocusOptions) => undefined);
    Object.defineProperty(element, 'focus', { configurable: true, value: focus });

    focusLevelTitle(element);

    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('ne fait rien sans titre', () => {
    expect(() => focusLevelTitle(null)).not.toThrow();
  });

  it('rétablit la position quand le navigateur ignore `preventScroll` (Safari iOS)', () => {
    let currentY = 480;
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => currentY });
    Object.defineProperty(window, 'scrollX', { configurable: true, get: () => 0 });
    const scrollTo = mock((_x: number, y: number) => {
      currentY = y;
    });
    Object.defineProperty(window, 'scrollTo', { configurable: true, value: scrollTo });

    const element = heading();
    Object.defineProperty(element, 'focus', {
      configurable: true,
      value: () => {
        // Comportement fautif : le focus remonte la page en haut.
        currentY = 0;
      },
    });

    focusLevelTitle(element);

    expect(scrollTo).toHaveBeenCalledWith(0, 480);
    expect(window.scrollY).toBe(480);
  });

  it('ne touche pas au défilement quand le focus respecte déjà `preventScroll`', () => {
    let currentY = 320;
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => currentY });
    Object.defineProperty(window, 'scrollX', { configurable: true, get: () => 0 });
    const scrollTo = mock((_x: number, y: number) => {
      currentY = y;
    });
    Object.defineProperty(window, 'scrollTo', { configurable: true, value: scrollTo });

    const element = heading();
    document.body.appendChild(element);

    focusLevelTitle(element);

    expect(document.activeElement).toBe(element);
    expect(scrollTo).not.toHaveBeenCalled();
    expect(currentY).toBe(320);
    element.remove();
  });
});
