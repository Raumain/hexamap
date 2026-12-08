/**
 * La vue communale : une silhouette de village dessinée de façon déterministe
 * à partir du code INSEE. Deux communes ne produisent jamais la même vue
 * (DESIGN_SYSTEM.md §7.2).
 *
 * Aucun état, aucun aléatoire non seedé, aucun accès réseau : le rendu est une
 * fonction pure du code. La vue porte désormais de quoi graver : neuf à douze
 * bâtiments avec toits, cheminées et fenêtres, un clocher, trois arbres, une
 * rivière à deux rives, des champs labourés, deux oiseaux.
 */

export interface CommuneBuilding {
  x: number;
  w: number;
  h: number;
  /** Hauteur du toit ; `0` pour un toit plat. */
  roof: number;
  chimney: boolean;
  windows: number;
}

export interface CommuneTree {
  x: number;
  r: number;
}

export interface CommuneVignette {
  /** Crête lointaine, fermée sur la ligne de sol. */
  ridges: string;
  /** Colline médiane, entre la crête et le village. */
  hills: string;
  /** Toits et murs du village, agrégés (compatibilité). */
  roofline: string;
  buildings: CommuneBuilding[];
  /** Clocher : position et hauteur. */
  steeple: { x: number; height: number; width: number };
  trees: CommuneTree[];
  /** Lit de la rivière, puis sa rive éloignée. */
  river: string;
  riverBank: string;
  /** Sillons des champs du premier plan. */
  fields: string[];
  /** Deux oiseaux, déjà tracés. */
  birds: string[];
  /** Astre : disque ou croissant. */
  orb: { cx: number; cy: number; r: number };
  /** Orientation de la lumière (0–1). */
  light: number;
}

const WIDTH = 100;
const HEIGHT = 66;
const GROUND = 54;

function hashCode(code: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < code.length; index += 1) {
    hash ^= code.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function ridge(rand: () => number, base: number, amplitude: number): string {
  const steps = 5;
  const step = WIDTH / steps;
  let path = `M0 ${GROUND} L0 ${base.toFixed(1)}`;
  for (let index = 0; index < steps; index += 1) {
    const startX = index * step;
    const peakX = startX + step * (0.35 + rand() * 0.3);
    const peakY = base - amplitude * (0.4 + rand() * 0.6);
    const endY = base - amplitude * rand() * 0.25;
    path += ` Q ${peakX.toFixed(1)} ${peakY.toFixed(1)} ${(startX + step).toFixed(1)} ${endY.toFixed(1)}`;
  }
  return `${path} L${WIDTH} ${GROUND} Z`;
}

function village(rand: () => number): CommuneBuilding[] {
  const count = 9 + Math.floor(rand() * 4);
  const slot = 88 / count;
  const buildings: CommuneBuilding[] = [];
  for (let index = 0; index < count; index += 1) {
    const x = 2 + index * slot + rand() * slot * 0.22;
    const w = Math.min(slot * 0.72, 4.6 + rand() * 3.4);
    const h = 5 + rand() * 8.5;
    const roof = rand() > 0.28 ? 1.8 + rand() * 2.8 : 0;
    buildings.push({
      x,
      w,
      h,
      roof,
      chimney: rand() > 0.52,
      windows: 1 + Math.floor(rand() * 2),
    });
  }
  return buildings;
}

function roofline(buildings: CommuneBuilding[]): string {
  return buildings
    .map((building) => {
      const right = building.x + building.w;
      const top = GROUND - building.h;
      return building.roof
        ? `M${building.x.toFixed(1)} ${GROUND} L${building.x.toFixed(1)} ${top.toFixed(
            1,
          )} L${(building.x + building.w / 2).toFixed(1)} ${(top - building.roof).toFixed(
            1,
          )} L${right.toFixed(1)} ${top.toFixed(1)} L${right.toFixed(1)} ${GROUND} Z`
        : `M${building.x.toFixed(1)} ${GROUND} L${building.x.toFixed(1)} ${top.toFixed(
            1,
          )} L${right.toFixed(1)} ${top.toFixed(1)} L${right.toFixed(1)} ${GROUND} Z`;
    })
    .join(' ');
}

export function communeVignette(codeInsee: string): CommuneVignette {
  const rand = mulberry32(hashCode(codeInsee));

  const orbX = 12 + rand() * 70;
  const orbY = 10 + rand() * 13;
  const light = rand();

  const ridges = ridge(rand, 36 + rand() * 5, 8 + rand() * 5);
  const hills = ridge(rand, 45 + rand() * 3, 4 + rand() * 4);

  const buildings = village(rand);
  const steeple = {
    x: 12 + rand() * 62,
    height: 17 + rand() * 11,
    width: 4 + rand() * 1.8,
  };

  // Le clocher ne doit pas traverser une maison : on écarte celles qu'il couvre.
  const visible = buildings.filter(
    (building) =>
      building.x + building.w < steeple.x - 1.5 || building.x > steeple.x + steeple.width + 1.5,
  );

  const trees: CommuneTree[] = [0, 1, 2].map(() => ({
    x: 4 + rand() * 90,
    r: 2.1 + rand() * 1.3,
  }));

  const riverY = 58.5 + rand() * 1.4;
  const river = `M-2 ${riverY.toFixed(2)} C 16 ${(riverY - 2.6).toFixed(2)}, 32 ${(
    riverY + 2.4
  ).toFixed(2)}, 50 ${riverY.toFixed(2)} S 80 ${(riverY - 3).toFixed(2)}, 102 ${(
    riverY + 0.8
  ).toFixed(2)}`;
  const riverBank = `M-2 ${(riverY + 2.4).toFixed(2)} C 16 ${(riverY - 0.2).toFixed(
    2,
  )}, 32 ${(riverY + 4.8).toFixed(2)}, 50 ${(riverY + 2.4).toFixed(2)} S 80 ${(
    riverY - 0.6
  ).toFixed(2)}, 102 ${(riverY + 3.2).toFixed(2)}`;

  const fields = [0, 1, 2, 3, 4].map((index) => {
    const y = 56 + index * 1.9;
    return `M0 ${y.toFixed(1)} Q 24 ${(y - 1.2).toFixed(1)}, 48 ${(y + 0.4).toFixed(
      1,
    )} T 100 ${(y - 0.6).toFixed(1)}`;
  });

  const birds = [0, 1].map(() => {
    const x = 10 + rand() * 64;
    const y = 8 + rand() * 9;
    return `M${x.toFixed(1)} ${y.toFixed(1)} q2 -2 4 0 q2 -2 4 0`;
  });

  return {
    ridges,
    hills,
    roofline: roofline(visible),
    buildings: visible,
    steeple,
    trees,
    river,
    riverBank,
    fields,
    birds,
    orb: {
      cx: orbX,
      cy: orbY,
      r: 3.4 + rand() * 2.4,
    },
    light,
  };
}

export const COMMUNE_VIGNETTE_BOX = { width: WIDTH, height: HEIGHT, ground: GROUND };
