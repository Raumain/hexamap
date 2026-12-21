import { describe, expect, it } from 'bun:test';
import {
  createBodyScrollLock,
  createDialogStack,
  planTabMove,
} from '../../../apps/web/src/lib/dialog-behavior';

describe('planTabMove', () => {
  it('laisse le navigateur Taber au milieu du dialogue dans les deux sens', () => {
    expect(planTabMove(1, 3, false)).toBe('native');
    expect(planTabMove(1, 3, true)).toBe('native');
  });

  it('boucle du dernier au premier avec Tab', () => {
    expect(planTabMove(2, 3, false)).toBe('focus-first');
  });

  it('boucle du premier au dernier avec Shift+Tab', () => {
    expect(planTabMove(0, 3, true)).toBe('focus-last');
  });

  it('entre dans le dialogue quand le focus est dehors', () => {
    expect(planTabMove(-1, 3, false)).toBe('focus-first');
    expect(planTabMove(-1, 3, true)).toBe('focus-last');
  });

  it('replie le focus sur le dialogue sans aucun élément focusable', () => {
    expect(planTabMove(0, 0, false)).toBe('focus-dialog');
    expect(planTabMove(-1, 0, true)).toBe('focus-dialog');
  });
});

describe('createDialogStack', () => {
  it('désigne le dernier dialogue poussé comme sommet de la pile', () => {
    const stack = createDialogStack();
    const outer = Symbol('outer');
    const inner = Symbol('inner');

    stack.push(outer);
    stack.push(inner);

    expect(stack.isTop(inner)).toBe(true);
    expect(stack.isTop(outer)).toBe(false);

    stack.remove(inner);
    expect(stack.isTop(outer)).toBe(true);

    stack.remove(outer);
    expect(stack.isTop(outer)).toBe(false);
  });
});

describe('createBodyScrollLock', () => {
  it('verrouille au premier détenteur et rend le défilement au dernier départ', () => {
    const body = { style: { overflow: '' } };
    const lock = createBodyScrollLock(body);

    const releaseOuter = lock.acquire();
    expect(body.style.overflow).toBe('hidden');

    const releaseInner = lock.acquire();
    expect(body.style.overflow).toBe('hidden');

    releaseInner();
    expect(body.style.overflow).toBe('hidden');

    releaseOuter();
    expect(body.style.overflow).toBe('');
  });

  it("restaure la valeur d'origine du style", () => {
    const body = { style: { overflow: 'scroll' } };
    const lock = createBodyScrollLock(body);

    const release = lock.acquire();
    expect(body.style.overflow).toBe('hidden');

    release();
    expect(body.style.overflow).toBe('scroll');
  });

  it('ignore une seconde libération du même détenteur', () => {
    const body = { style: { overflow: '' } };
    const lock = createBodyScrollLock(body);

    const releaseOuter = lock.acquire();
    const releaseInner = lock.acquire();

    releaseInner();
    releaseInner();
    expect(body.style.overflow).toBe('hidden');

    releaseOuter();
    expect(body.style.overflow).toBe('');
  });

  it('reste verrouillé si le détenteur extérieur se libère avant le détenteur intérieur', () => {
    const body = { style: { overflow: 'auto' } };
    const lock = createBodyScrollLock(body);

    const releaseOuter = lock.acquire();
    const releaseInner = lock.acquire();

    releaseOuter();
    expect(body.style.overflow).toBe('hidden');

    releaseInner();
    expect(body.style.overflow).toBe('auto');
  });
});
