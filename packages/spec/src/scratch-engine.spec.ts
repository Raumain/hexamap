import { describe, expect, it } from 'bun:test';
import { mesurerCouvertureGrattee } from '../../../apps/web/src/lib/scratch-canvas';
import {
  avancerLesGravats,
  type DebrisParticle,
  MAX_DEBRIS,
  mulberry32,
  semerLesGravats,
} from '../../../apps/web/src/lib/scratch-particles';

const PALETTE = { hi: '#fff', mid: '#aaa', deep: '#333' };

function particule(overrides: Partial<DebrisParticle> = {}): DebrisParticle {
  return {
    x: 10,
    y: 10,
    vx: 1,
    vy: 0,
    life: 300,
    size: 1,
    colour: '#aaa',
    ...overrides,
  };
}

function fauxContexte(alphaParPixel: ReadonlyArray<number>, width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    data[pixel * 4 + 3] = alphaParPixel[pixel] ?? 255;
  }
  return {
    getImageData: () => ({ data }),
  };
}

describe('D36 — moteur pur des gravats du grattoir', () => {
  it('mulberry32 est déterministe pour une même graine', () => {
    const first = mulberry32(42);
    const second = mulberry32(42);
    const values = Array.from({ length: 8 }, () => first());
    expect(Array.from({ length: 8 }, () => second())).toEqual(values);
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(mulberry32(43)()).not.toBe(values[0]);
  });

  it('sème des éclats sans muter la liste et sans dépasser le plafond', () => {
    const existing = Array.from({ length: MAX_DEBRIS }, (_, index) =>
      particule({ x: index, life: 50 }),
    );
    const snapshot = existing.map((particle) => ({ ...particle }));
    const next = semerLesGravats(
      existing,
      PALETTE,
      5,
      { x: 20, y: 30, dirX: 3, dirY: 4, len: 5 },
      mulberry32(7),
    );

    expect(existing).toEqual(snapshot);
    expect(next).toHaveLength(MAX_DEBRIS);
    const semes = next.slice(-5);
    expect(semes.every((particle) => particle.x === 20 && particle.y === 30)).toBe(true);
    expect(semes.every((particle) => particle.life >= 300 && particle.life <= 500)).toBe(true);
    expect(semes.every((particle) => particle.size >= 0.8 && particle.size <= 2.2)).toBe(true);
    expect(semes.some((particle) => particle.colour !== '#aaa')).toBe(true);
  });

  it('sème un nombre d’éclats borné au dépassement sans perdre le plafond', () => {
    const next = semerLesGravats(
      [particule()],
      PALETTE,
      3,
      { x: 0, y: 0, dirX: 0, dirY: 0, len: 0 },
      mulberry32(1),
      2,
    );
    expect(next).toHaveLength(2);
  });

  it('avance les gravats sous gravité sans muter l’entrée', () => {
    const initial = particule({ x: 10, y: 10, vx: 2, vy: 0, life: 300 });
    const input = [initial];
    const snapshot = { ...initial };

    const next = avancerLesGravats(input, 16, { w: 100, h: 100 });

    expect(input[0]).toEqual(snapshot);
    expect(next).toHaveLength(1);
    expect(next[0]?.x).toBe(12);
    expect(next[0]?.y).toBeCloseTo(10.35, 5);
    expect(next[0]?.vy).toBeCloseTo(0.35, 5);
    expect(next[0]?.life).toBe(284);
  });

  it('retire les gravats éteints ou sortis du cadre', () => {
    const next = avancerLesGravats(
      [
        particule({ life: 10 }),
        particule({ x: 99, vx: 10 }),
        particule({ y: -1, vy: -10 }),
        particule({ x: 20, y: 20 }),
      ],
      16,
      { w: 100, h: 100 },
    );
    expect(next).toHaveLength(1);
    expect(next[0]?.x).toBe(21);
  });

  it('rend une liste vide pour un canvas sans surface', () => {
    expect(avancerLesGravats([particule()], 16, { w: 0, h: 100 })).toEqual([]);
    expect(avancerLesGravats([particule()], 16, { w: 100, h: 0 })).toEqual([]);
  });
});

describe('D36 — mesure de couverture grattée', () => {
  it('compte les échantillons à alpha < 128 sur la grille', () => {
    // Grille 4 × 4, stride 2 : les quatre coins échantillonnés sont (0,0), (2,0), (0,2), (2,2).
    const alphas = new Array<number>(16).fill(255);
    alphas[0] = 0;
    alphas[2] = 127;
    const ctx = fauxContexte(alphas, 4, 4);
    expect(mesurerCouvertureGrattee(ctx, 4, 4)).toBe(0.5);
  });

  it('rend zéro pour une surface vide ou opaque', () => {
    const opaque = fauxContexte(new Array<number>(16).fill(255), 4, 4);
    expect(mesurerCouvertureGrattee(opaque, 4, 4)).toBe(0);
    expect(mesurerCouvertureGrattee(opaque, 0, 4)).toBe(0);
    expect(mesurerCouvertureGrattee(opaque, 4, 0)).toBe(0);
  });
});
