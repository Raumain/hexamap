import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

// Jeton de rayon `rounded-sheet` (`--radius-sheet: 2px`) : le rayon des
// feuilles et des cartes ne doit plus être écrit en valeur arbitraire dans le web.

const repoRoot = path.resolve(import.meta.dir, '..', '..', '..');
const webSrc = path.join(repoRoot, 'apps/web/src');
const stylesPath = path.join(webSrc, 'styles.css');

const arbitrarySheetRadius = 'rounded-[2px]';

function listSourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return listSourceFiles(fullPath);
    return entry.isFile() && /\.(ts|tsx)$/.test(entry.name) ? [fullPath] : [];
  });
}

describe('jeton de rayon rounded-sheet', () => {
  it('aucun fichier source web ne réintroduit le rayon arbitraire de 2 px', () => {
    const offenders = listSourceFiles(webSrc).flatMap((file) => {
      const relative = path.relative(webSrc, file);
      return readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, index) =>
          line.includes(arbitrarySheetRadius)
            ? [`${relative}:${index + 1} contient ${arbitrarySheetRadius}`]
            : [],
        );
    });
    expect(offenders).toEqual([]);
  });

  it('styles.css déclare le jeton --radius-sheet à 2px', () => {
    const stylesSource = readFileSync(stylesPath, 'utf8');
    expect(stylesSource).toContain('--radius-sheet: 2px;');
  });

  it('au moins un fichier source web utilise le jeton rounded-sheet', () => {
    const usages = listSourceFiles(webSrc).filter((file) =>
      readFileSync(file, 'utf8').includes('rounded-sheet'),
    );
    expect(usages.length).toBeGreaterThan(0);
  });
});
