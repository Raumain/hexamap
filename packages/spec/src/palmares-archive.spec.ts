import { describe, expect, it } from 'bun:test';
import {
  isPalmaresDayLabel,
  isPalmaresWeekLabel,
  PALMARES_ARCHIVE_LIMIT,
  PALMARES_ARCHIVES_PATH,
  palmaresArchiveDescription,
  palmaresArchiveKind,
  palmaresArchivePath,
  palmaresArchiveTitle,
  palmaresDayTitle,
  palmaresWeekTitle,
} from '@hexamap/shared';

describe('Palmarès archives §B — les libellés de période', () => {
  it('une semaine ISO a la bonne forme', () => {
    expect(isPalmaresWeekLabel('2026-W49')).toBe(true);
    expect(isPalmaresWeekLabel('2026-W01')).toBe(true);
    expect(isPalmaresWeekLabel('2027-W53')).toBe(true); // la forme ; l’existence est autre chose
  });

  it('une semaine mal formée est refusée', () => {
    for (const value of ['2026-W54', '2026-W00', '2026-49', '26-W49', '', '2026-W4']) {
      expect(isPalmaresWeekLabel(value)).toBe(false);
    }
  });

  it('un jour ISO a la bonne forme', () => {
    expect(isPalmaresDayLabel('2026-12-04')).toBe(true);
    expect(isPalmaresDayLabel('2026-01-31')).toBe(true);
  });

  it('un jour mal formé est refusé', () => {
    for (const value of ['2026-13-01', '2026-12-32', '2026-12-00', '2026-12', '']) {
      expect(isPalmaresDayLabel(value)).toBe(false);
    }
  });

  it('l’échelle se déduit du libellé, jamais d’un paramètre', () => {
    expect(palmaresArchiveKind('2026-W49')).toBe('WEEK');
    expect(palmaresArchiveKind('2026-12-04')).toBe('DAY');
    expect(palmaresArchiveKind('2026-W54')).toBeNull();
    expect(palmaresArchiveKind('hier')).toBeNull();
  });
});

describe('Palmarès archives §B — une seule URL par période', () => {
  it('le chemin dérive du libellé, sans doublon de forme', () => {
    expect(palmaresArchivePath('2026-W49')).toBe('/archives/palmares/2026-W49');
    expect(palmaresArchivePath('2026-12-04')).toBe('/archives/palmares/2026-12-04');
    expect(PALMARES_ARCHIVES_PATH).toBe('/archives/palmares');
  });

  it('la saison bornée reste une constante', () => {
    expect(PALMARES_ARCHIVE_LIMIT).toBe(104);
  });
});

describe('Palmarès archives §B — les titres se lisent en français', () => {
  it('une semaine nomme son numéro et son année', () => {
    expect(palmaresWeekTitle('2026-W49')).toBe('Le Palmarès — semaine 49 de 2026');
    expect(palmaresArchiveTitle('2026-W49')).toBe('Le Palmarès — semaine 49 de 2026');
  });

  it('un jour nomme sa date, sans fuseau', () => {
    expect(palmaresDayTitle('2026-12-04')).toBe('Le Palmarès — le 4 décembre 2026');
    expect(palmaresDayTitle('2026-01-01')).toBe('Le Palmarès — le 1 janvier 2026');
    expect(palmaresArchiveTitle('2026-12-04')).toBe('Le Palmarès — le 4 décembre 2026');
  });

  it('un libellé invalide ne produit ni titre ni description', () => {
    expect(palmaresArchiveTitle('2026-W54')).toBeNull();
    expect(palmaresArchiveDescription('2026-W54')).toBeNull();
    expect(palmaresArchiveTitle('')).toBeNull();
  });

  it('la description dit ce que la page contient', () => {
    expect(palmaresArchiveDescription('2026-W49')).toContain('semaine 49');
    expect(palmaresArchiveDescription('2026-W49')).toContain('2026');
    expect(palmaresArchiveDescription('2026-12-04')).toContain('4 décembre 2026');
  });
});
