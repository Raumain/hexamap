/// <reference path="../types/opentype.d.ts" />
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type Font, parse } from 'opentype.js';

/**
 * Les quatre polices TTF du cabinet, chargées paresseusement et rendues en
 * chemins SVG via `opentype.js`. Aucune fontconfig n'est nécessaire : le
 * conteneur de production ne porte pas d'outillage système de polices.
 */
export interface OgFonts {
  display: Font;
  sans: Font;
  sansBold: Font;
  mono: Font;
}

const FONT_FILES = {
  display: 'Fraunces-SemiBold.ttf',
  sans: 'InstrumentSans-Regular.ttf',
  sansBold: 'InstrumentSans-SemiBold.ttf',
  mono: 'JetBrainsMono-Medium.ttf',
} as const;

/** Candidats couvrant les sources (dev) et le bundle (prod, `/app/assets`). */
function fontDirectories(): string[] {
  return [
    resolve(import.meta.dir, '../assets/fonts'),
    resolve(import.meta.dir, '../../assets/fonts'),
    resolve(process.cwd(), 'apps/api/assets/fonts'),
    resolve(process.cwd(), 'assets/fonts'),
  ];
}

function findFontDirectory(): string {
  for (const directory of fontDirectories()) {
    if (existsSync(resolve(directory, FONT_FILES.display))) return directory;
  }
  throw new Error('Polices Open Graph introuvables.');
}

function loadFont(directory: string, file: string): Font {
  const contents = readFileSync(resolve(directory, file));
  const buffer = new ArrayBuffer(contents.byteLength);
  new Uint8Array(buffer).set(contents);
  return parse(buffer);
}

let cachedFonts: OgFonts | null = null;

/** Charge les quatre polices une seule fois par processus. */
export function getOgFonts(): OgFonts {
  if (cachedFonts !== null) return cachedFonts;
  const directory = findFontDirectory();
  cachedFonts = {
    display: loadFont(directory, FONT_FILES.display),
    sans: loadFont(directory, FONT_FILES.sans),
    sansBold: loadFont(directory, FONT_FILES.sansBold),
    mono: loadFont(directory, FONT_FILES.mono),
  };
  return cachedFonts;
}

/** Remet le cache de polices à zéro : réservé aux spécifications. */
export function resetOgFonts(): void {
  cachedFonts = null;
}
