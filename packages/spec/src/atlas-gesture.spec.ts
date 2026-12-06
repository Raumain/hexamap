import { describe, expect, it } from 'bun:test';
import {
  ATLAS_MAX_ZOOM,
  boxToViewBox,
  clampBox,
  type MapBox,
  minBoxWidth,
  panBox,
  viewBoxToBox,
  zoomBoxAt,
} from '../../../apps/web/src/lib/atlas-gesture';

const FRANCE: MapBox = { x: 0, y: 0, w: 1000, h: 1000 };

function isSquare(box: MapBox): boolean {
  return (
    Number.isFinite(box.x) &&
    Number.isFinite(box.y) &&
    Number.isFinite(box.w) &&
    Number.isFinite(box.h) &&
    box.w > 0 &&
    Math.abs(box.w - box.h) < 1e-9
  );
}

function insideFrame(box: MapBox, frame: MapBox): boolean {
  const epsilon = 1e-6;
  return (
    box.x >= frame.x - epsilon &&
    box.y >= frame.y - epsilon &&
    box.x + box.w <= frame.x + frame.w + epsilon &&
    box.y + box.h <= frame.y + frame.h + epsilon
  );
}

describe('Atlas gestes §1 — la boîte et son écriture', () => {
  it('Atlas gestes §1 — un viewBox se relit et se réécrit à l’identique', () => {
    const box = viewBoxToBox('120 340 512 512');
    expect(box).toEqual({ x: 120, y: 340, w: 512, h: 512 });
    expect(boxToViewBox(box as MapBox)).toBe('120 340 512 512');
  });

  it('Atlas gestes §1 — l’écriture arrondit au dix-millième', () => {
    const box = viewBoxToBox('0.12345 0 1000 1000');
    expect(boxToViewBox(box as MapBox)).toBe('0.1235 0 1000 1000');
  });

  it('Atlas gestes §1 — un viewBox illisible rend `null`', () => {
    for (const value of ['', 'nope', '1 2 3', '0 0 0 100', '0 0 100 -100', '1 2 3 NaN']) {
      expect(viewBoxToBox(value), `Valeur lue pour « ${value} »`).toBeNull();
    }
  });

  it('Atlas gestes §1 — une boîte non finie ne produit aucun viewBox', () => {
    expect(boxToViewBox({ x: Number.NaN, y: 0, w: 100, h: 100 })).toBe('');
    expect(boxToViewBox({ x: 0, y: 0, w: 0, h: 100 })).toBe('');
  });
});

describe('Atlas gestes §2 — le zoom', () => {
  it('Atlas gestes §2 — zoomer resserre la largeur', () => {
    const zoomed = zoomBoxAt(FRANCE, 0.5, 500, 500, FRANCE, minBoxWidth(FRANCE));
    expect(zoomed.w).toBe(500);
    expect(zoomed.x).toBe(250);
    expect(zoomed.y).toBe(250);
  });

  it('Atlas gestes §2 — dézoomer ne dépasse jamais le cadre de référence', () => {
    const inner: MapBox = { x: 250, y: 250, w: 500, h: 500 };
    const out = zoomBoxAt(inner, 8, 500, 500, FRANCE, minBoxWidth(FRANCE));
    expect(out).toEqual(FRANCE);
  });

  it('Atlas gestes §2 — le point d’ancrage reste fixe sous le zoom', () => {
    const inner: MapBox = { x: 250, y: 250, w: 500, h: 500 };
    const anchor = { u: 620, v: 380 };
    const zoomed = zoomBoxAt(inner, 0.5, anchor.u, anchor.v, FRANCE, minBoxWidth(FRANCE));
    const beforeU = (anchor.u - inner.x) / inner.w;
    const afterU = (anchor.u - zoomed.x) / zoomed.w;
    const beforeV = (anchor.v - inner.y) / inner.h;
    const afterV = (anchor.v - zoomed.y) / zoomed.h;
    expect(afterU).toBeCloseTo(beforeU, 9);
    expect(afterV).toBeCloseTo(beforeV, 9);
  });

  it('Atlas gestes §2 — le zoom s’arrête à la largeur plancher', () => {
    let box: MapBox = FRANCE;
    const floor = minBoxWidth(FRANCE);
    for (let index = 0; index < 40; index += 1) {
      box = zoomBoxAt(box, 0.5, 500, 500, FRANCE, floor);
    }
    expect(floor).toBe(FRANCE.w / ATLAS_MAX_ZOOM);
    expect(box.w).toBeCloseTo(floor, 9);
    expect(box.w).toBeLessThan(FRANCE.w);
  });
});

describe('Atlas gestes §3 — le glissement', () => {
  it('Atlas gestes §3 — un glissement nul ne déplace rien', () => {
    const inner: MapBox = { x: 250, y: 250, w: 500, h: 500 };
    expect(panBox(inner, 0, 0, 1000)).toEqual(inner);
  });

  it('Atlas gestes §3 — les pixels d’écran deviennent des unités de carte', () => {
    const inner: MapBox = { x: 250, y: 250, w: 500, h: 500 };
    // 500 unités étalées sur 1000 px : tirer 100 px à droite découvre 50 unités.
    expect(panBox(inner, 100, 0, 1000)).toEqual({ x: 200, y: 250, w: 500, h: 500 });
  });

  it('Atlas gestes §3 — le cadre borne le glissement à chaque bord', () => {
    const inner: MapBox = { x: 250, y: 250, w: 500, h: 500 };
    const left = clampBox(panBox(inner, 5000, 0, 1000), FRANCE);
    const right = clampBox(panBox(inner, -5000, 0, 1000), FRANCE);
    const top = clampBox(panBox(inner, 0, 5000, 1000), FRANCE);
    const bottom = clampBox(panBox(inner, 0, -5000, 1000), FRANCE);
    expect(left).toEqual({ x: 0, y: 250, w: 500, h: 500 });
    expect(right).toEqual({ x: 500, y: 250, w: 500, h: 500 });
    expect(top).toEqual({ x: 250, y: 0, w: 500, h: 500 });
    expect(bottom).toEqual({ x: 250, y: 500, w: 500, h: 500 });
  });
});

describe('Atlas gestes §4 — les invariants tiennent sous n’importe quelle suite', () => {
  it('Atlas gestes §4 — clouer une boîte déjà contenue ne la déplace pas', () => {
    const inner: MapBox = { x: 250, y: 250, w: 500, h: 500 };
    expect(clampBox(inner, FRANCE)).toEqual(inner);
    expect(clampBox(FRANCE, FRANCE)).toEqual(FRANCE);
  });

  it('Atlas gestes §4 — carré, dans le cadre, après chaque opération', () => {
    const factors = [0.2, 0.5, 0.9, 1, 1.4, 3, 12];
    const anchors = [
      [0, 0],
      [500, 500],
      [1000, 1000],
      [1300, -200],
    ] as const;
    let box: MapBox = FRANCE;
    for (const factor of factors) {
      for (const [u, v] of anchors) {
        box = zoomBoxAt(box, factor, u, v, FRANCE, minBoxWidth(FRANCE));
        expect(isSquare(box), `Carré rompu pour ${factor} × (${u}, ${v})`).toBe(true);
        expect(insideFrame(box, FRANCE), `Cadre dépassé pour ${factor} × (${u}, ${v})`).toBe(true);
      }
      box = clampBox(panBox(box, 313, -87, 1000), FRANCE);
      expect(isSquare(box)).toBe(true);
      expect(insideFrame(box, FRANCE)).toBe(true);
    }
  });

  it('Atlas gestes §4 — une entrée non finie rend une boîte saine', () => {
    const broken: MapBox = { x: Number.NaN, y: 0, w: 100, h: 100 };
    for (const box of [
      panBox(broken, 10, 10, 1000),
      panBox(FRANCE, Number.NaN, 0, 1000),
      panBox(FRANCE, 0, 0, 0),
      clampBox(broken, FRANCE),
      zoomBoxAt(FRANCE, Number.NaN, 500, 500, FRANCE, 100),
      zoomBoxAt(FRANCE, 0.5, Number.NaN, Number.NaN, FRANCE, 100),
      clampBox(FRANCE, broken),
    ]) {
      expect(isSquare(box)).toBe(true);
      expect(Number.isFinite(box.x) && Number.isFinite(box.y)).toBe(true);
    }
  });
});
