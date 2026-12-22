import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

// C32 — Plancher de contraste, de typographie et de cibles tactiles.
//
// Ce banc lit les jetons réels de `styles.css` et le code des composants : il
// n'invente aucun ratio et fige la règle d'accessibilité pour les phases UI
// suivantes.

const repoRoot = path.resolve(import.meta.dir, '..', '..', '..');
const stylesPath = path.join(repoRoot, 'apps/web/src/styles.css');
const webSrc = path.join(repoRoot, 'apps/web/src');
const stylesSource = readFileSync(stylesPath, 'utf8');

function readTokens(): Record<string, string> {
  const tokens: Record<string, string> = {};
  for (const match of stylesSource.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    const name = match[1];
    const value = match[2];
    if (name && value) tokens[name] = value;
  }
  return tokens;
}

function relativeLuminance(hex: string): number {
  const value = hex.replace('#', '');
  const channels = [0, 2, 4].map((offset) => {
    const channel = Number.parseInt(value.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const [r, g, b] = channels as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(first: string, second: string): number {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Mélange sRGB d'un premier plan opaque sur un fond, comme un alpha Tailwind. */
function blend(foreground: string, background: string, alpha: number): string {
  const fg = foreground.replace('#', '');
  const bg = background.replace('#', '');
  const channels = [0, 2, 4].map((offset) => {
    const f = Number.parseInt(fg.slice(offset, offset + 2), 16);
    const b = Number.parseInt(bg.slice(offset, offset + 2), 16);
    return Math.round(f * alpha + b * (1 - alpha))
      .toString(16)
      .padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

function listSourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return listSourceFiles(fullPath);
    return entry.isFile() && /\.(ts|tsx)$/.test(entry.name) ? [fullPath] : [];
  });
}

const sourceFiles = [
  ...listSourceFiles(path.join(webSrc, 'components')),
  ...listSourceFiles(path.join(webSrc, 'routes')),
];

function readWebFile(relativePath: string): string {
  return readFileSync(path.join(webSrc, relativePath), 'utf8');
}

describe('C32 — contrastes WCAG AA des jetons', () => {
  const tokens = readTokens();

  it('la cire de danger reste lisible sur la pièce et sur son propre fond teinté', () => {
    expect(tokens.danger).toBeDefined();
    expect(tokens['danger-deep']).toBeDefined();
    const danger = tokens.danger;
    const deep = tokens['danger-deep'];
    if (!danger || !deep) return;

    const onCabinet = contrast(danger, tokens.cabinet ?? '');
    const onRaised = contrast(danger, tokens['cabinet-raised'] ?? '');
    const onTinted = contrast(danger, blend(danger, tokens['cabinet-raised'] ?? '', 0.15));
    expect(onCabinet).toBeGreaterThanOrEqual(4.5);
    expect(onRaised).toBeGreaterThanOrEqual(4.5);
    expect(onTinted).toBeGreaterThanOrEqual(4.5);

    const deepOnVellum = contrast(deep, tokens.vellum ?? '');
    const deepOnVellum2 = contrast(deep, tokens['vellum-2'] ?? '');
    const deepOnTinted = contrast(deep, blend(danger, tokens.vellum ?? '', 0.15));
    expect(deepOnVellum).toBeGreaterThanOrEqual(4.5);
    expect(deepOnVellum2).toBeGreaterThanOrEqual(4.5);
    expect(deepOnTinted).toBeGreaterThanOrEqual(4.5);
  });

  it('le texte oxide et le texte verdigris restent lisibles sur les fonds sombres', () => {
    const oxideText = tokens['oxide-text'];
    const verdigrisText = tokens['verdigris-text'];
    expect(oxideText).toBeDefined();
    expect(verdigrisText).toBeDefined();
    if (!oxideText || !verdigrisText) return;

    for (const background of ['cabinet', 'cabinet-raised'] as const) {
      expect(contrast(oxideText, tokens[background] ?? '')).toBeGreaterThanOrEqual(4.5);
      expect(contrast(verdigrisText, tokens[background] ?? '')).toBeGreaterThanOrEqual(4.5);
    }
    expect(
      contrast(oxideText, blend(tokens.oxide ?? '', tokens['cabinet-raised'] ?? '', 0.15)),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrast(verdigrisText, blend(tokens.verdigris ?? '', tokens['cabinet-raised'] ?? '', 0.1)),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('le laiton profond et l’encre pâle passent sur le vélin', () => {
    const brassDeep = tokens['brass-deep'];
    const inkFaint = tokens['ink-faint'];
    const vellum = tokens.vellum;
    const vellum2 = tokens['vellum-2'];
    expect(brassDeep).toBeDefined();
    expect(inkFaint).toBeDefined();
    expect(vellum).toBeDefined();
    expect(vellum2).toBeDefined();
    if (!brassDeep || !inkFaint || !vellum || !vellum2) return;

    expect(contrast(brassDeep, vellum)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(brassDeep, vellum2)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(brassDeep, blend(vellum2, vellum, 0.4))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(inkFaint, vellum)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(inkFaint, vellum2)).toBeGreaterThanOrEqual(4.5);
  });

  it('le bouton secondaire bascule le laiton profond et sa bordure sur le vélin', () => {
    const brass = tokens.brass;
    const brassDeep = tokens['brass-deep'];
    const vellum = tokens.vellum;
    const vellum2 = tokens['vellum-2'];
    const oxide = tokens.oxide;
    expect(brass).toBeDefined();
    expect(brassDeep).toBeDefined();
    expect(vellum).toBeDefined();
    expect(vellum2).toBeDefined();
    expect(oxide).toBeDefined();
    if (!brass || !brassDeep || !vellum || !vellum2 || !oxide) return;

    const textRemap = stylesSource.match(/\.vellum\s+\.text-brass\s*\{[^}]*\}/)?.[0] ?? '';
    expect(textRemap).toContain('var(--color-brass-deep)');
    const borderRemap =
      stylesSource.match(/\.vellum\s+\.border-brass\\\/45\s*\{[^}]*\}/)?.[0] ?? '';
    expect(borderRemap).toMatch(
      /color-mix\(in oklab,\s*var\(--color-brass-deep\)\s+75%,\s*transparent\)/,
    );

    const secondary = readWebFile('components/button.tsx').match(/secondary:\s*'[^']*'/)?.[0] ?? '';
    expect(secondary).toContain('text-brass');
    expect(secondary).toContain('border-brass/45');

    expect(contrast(brassDeep, vellum)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(brassDeep, vellum2)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(brassDeep, blend(brass, vellum, 0.1))).toBeGreaterThanOrEqual(4.5);
    const oxideTint = blend(oxide, vellum, 0.05);
    expect(contrast(brassDeep, oxideTint)).toBeGreaterThanOrEqual(4.5);

    const border = blend(brassDeep, vellum, 0.75);
    expect(contrast(border, vellum)).toBeGreaterThanOrEqual(3);
    expect(contrast(border, oxideTint)).toBeGreaterThanOrEqual(3);
  });

  it('le bouton son adapte son laiton à la surface et garde 3:1 sur les états', () => {
    const brass = tokens.brass;
    const brassDeep = tokens['brass-deep'];
    const vellum = tokens.vellum;
    const vellum2 = tokens['vellum-2'];
    const cabinet = tokens.cabinet;
    expect(brass).toBeDefined();
    expect(brassDeep).toBeDefined();
    expect(vellum).toBeDefined();
    expect(vellum2).toBeDefined();
    expect(cabinet).toBeDefined();
    if (!brass || !brassDeep || !vellum || !vellum2 || !cabinet) return;

    const toggle = readWebFile('components/sound-toggle.tsx');
    expect(toggle).toContain('border-brass-deep');
    expect(toggle).toContain('text-brass-deep');
    expect(toggle).toContain('ring-brass-deep');
    expect(toggle).toContain('ring-offset-vellum');
    expect(toggle).toContain('ring-offset-cabinet');
    expect(toggle).toContain('border-brass-deep/75');
    expect(toggle).toContain('border-brass/35');

    const ticketsRoute = readWebFile('routes/tickets.$ticketId.tsx');
    expect(ticketsRoute).toMatch(/<SoundToggle[\s\S]*?tone="paper"[\s\S]*?\/>/);

    expect(contrast(brassDeep, vellum)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(brassDeep, vellum2)).toBeGreaterThanOrEqual(4.5);
    const inactiveBorder = blend(brassDeep, vellum, 0.75);
    expect(contrast(inactiveBorder, vellum)).toBeGreaterThanOrEqual(3);
    expect(contrast(brass, cabinet)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(brass, tokens['cabinet-raised'] ?? '')).toBeGreaterThanOrEqual(4.5);
  });

  it('aucun texte vellum sous 55 % d’opacité n’est utilisé', () => {
    const tooFaint = /(?:text|placeholder:text)-vellum\/(?:35|40|45|50)\b/g;
    const offenders = sourceFiles.flatMap((file) => {
      const relative = path.relative(webSrc, file);
      const matches = [...readFileSync(file, 'utf8').matchAll(tooFaint)];
      return matches.map((match) => `${relative}: ${match[0]}`);
    });
    expect(offenders).toEqual([]);

    const tokens = readTokens();
    const vellum = tokens.vellum;
    const cabinet = tokens.cabinet;
    if (!vellum || !cabinet) return;
    for (const alpha of [0.55, 0.6, 0.65]) {
      expect(contrast(blend(vellum, cabinet, alpha), cabinet)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('C32 — plancher typographique', () => {
  it('pose un plancher de 10 px et garde le sur-titre décoratif `.salon-eyebrow` à 10 px', () => {
    const tooSmall = /text-\[(?:8|9)px\]/g;
    const offenders = sourceFiles.flatMap((file) => {
      const relative = path.relative(webSrc, file);
      const matches = [...readFileSync(file, 'utf8').matchAll(tooSmall)];
      return matches.map((match) => `${relative}: ${match[0]}`);
    });
    expect(offenders).toEqual([]);

    const eyebrow = stylesSource.match(/\.salon-eyebrow\s*\{[^}]*\}/)?.[0] ?? '';
    expect(eyebrow).toContain('font-size: 10px');
    expect(eyebrow).toContain('text-transform: uppercase');

    const tableauActions = readWebFile('routes/tableau.tsx');
    expect(tableauActions.match(/text-\[10px\]/g)).toHaveLength(2);
  });

  it('garde les micro-typographies proportionnelles des planches à 9 px minimum', () => {
    const smallClamp = /text-\[clamp\((\d+(?:\.\d+)?)px,/g;
    const offenders = sourceFiles.flatMap((file) => {
      const relative = path.relative(webSrc, file);
      const matches = [...readFileSync(file, 'utf8').matchAll(smallClamp)].filter(
        (match) => Number.parseFloat(match[1] ?? '0') < 9,
      );
      return matches.map((match) => `${relative}: ${match[0]}`);
    });
    expect(offenders).toEqual([]);
  });

  it('pose les métadonnées à 11 px minimum et les libellés interactifs à 12 px', () => {
    expect(readWebFile('components/layout/bottom-tab-bar.tsx')).toContain('text-xs');
    expect(readWebFile('components/ui/button-classes.ts')).toContain('text-xs');
    expect(readWebFile('components/layout/app-shell.tsx')).toContain('text-xs');
  });
});

describe('C32 — cibles tactiles du quotidien ≥ 44 px', () => {
  it('porte la cloche, l’invitation PWA, les filtres, le marché, la collection et les liens de tête à 44 px', () => {
    expect(readWebFile('components/layout/notification-bell.tsx')).toContain('h-11 w-11');
    expect(readWebFile('components/layout/pwa-update-prompt.tsx')).toMatch(
      /<button[\s\S]*?min-h-11[\s\S]*?<\/button>[\s\S]*?<button[\s\S]*?min-h-11/,
    );
    expect(readWebFile('routes/collection.tsx')).toMatch(
      /outlineButtonClass\s*=\s*[\s\S]*?min-h-11/,
    );
    expect(readWebFile('routes/collection.tsx')).toMatch(/chipClass\s*=\s*[\s\S]*?min-h-11/);
    expect(readWebFile('components/market/market-filters-bar.tsx')).toMatch(
      /outlineButtonClass\s*=\s*[\s\S]*?min-h-11/,
    );
    expect(readWebFile('routes/market.index.tsx')).toMatch(/buyButtonClass\s*=\s*[\s\S]*?min-h-11/);
    expect(readWebFile('components/ui/button-classes.ts')).toMatch(/min-h-11/);
    expect(readWebFile('components/market/market-form-classes.ts')).toMatch(/min-h-11/);
    expect(readWebFile('components/market/sell-form.tsx')).toContain('outlineButtonClass');
    expect(readWebFile('components/market/auction-form.tsx')).toContain('primaryButtonClass');
    expect(readWebFile('components/market/my-auctions.tsx')).toContain('outlineButtonClass');
    expect(readWebFile('components/layout/app-shell.tsx')).toMatch(/to="\/login"[\s\S]*?min-h-11/);
    expect(readWebFile('routes/decouverte.tsx')).toMatch(/to="\/login"[\s\S]*?min-h-11/);
    expect(readWebFile('routes/releve.tsx')).toMatch(/to="\/collection"[\s\S]*?min-h-11/);
    expect(readWebFile('routes/releve.tsx')).toMatch(/to="\/atlas"[\s\S]*?min-h-11/);
    expect(readWebFile('routes/releve.tsx')).toMatch(/to="\/quetes"[\s\S]*?min-h-11/);
  });
});

describe('C32 — nom accessible constant des bascules aria-pressed', () => {
  it('la bascule son garde un aria-label constant et porte l’état par aria-pressed', () => {
    const toggle = readWebFile('components/sound-toggle.tsx');
    expect(toggle).toContain('aria-label={label}');
    expect(toggle).toContain('aria-pressed={enabled}');
    expect(toggle).not.toMatch(/aria-label=\{enabled\s*\?/);

    for (const file of [
      'content/tickets.ts',
      'content/decouverte.ts',
      'content/account.ts',
    ] as const) {
      const content = readWebFile(file);
      expect(content).toContain("soundLabel: 'Retours sonores'");
    }
    expect(readWebFile('content/tickets.ts')).not.toMatch(/soundOn|soundOff/);
    expect(readWebFile('content/decouverte.ts')).not.toMatch(/soundOn|soundOff/);
    expect(readWebFile('content/account.ts')).not.toMatch(/soundOn|soundOff/);
  });

  it('l’overlay de la bascule Monument garde un aria-label constant et porte l’état par aria-pressed', () => {
    const toggle = readWebFile('components/ui/monument-mode-toggle.tsx');
    expect(toggle).toContain('aria-label={PATRIMOINE.mode.toggleLabel}');
    expect(toggle).not.toMatch(/aria-label=\{mode\s*===\s*'day'/);

    const content = readWebFile('content/patrimoine.ts');
    expect(content).toContain("toggleLabel: 'Affichage jour/nuit'");
    expect(content).not.toMatch(/toDay|toNight/);
  });
});
