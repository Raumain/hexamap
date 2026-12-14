import { describe, expect, it } from 'bun:test';
import {
  badgePeriodLabel,
  PALMARES_BADGE_KEYS,
  PALMARES_BADGE_LABELS,
  PALMARES_PERIOD_KINDS,
} from '@hexamap/shared';

describe('Palmarès §4.4 — les trois métaux du podium', () => {
  it('Palmarès §4.4 — les clés sont or, argent, bronze, dans cet ordre', () => {
    expect([...PALMARES_BADGE_KEYS]).toEqual(['OR', 'ARGENT', 'BRONZE']);
  });

  it('Palmarès §4.4 — les libellés français sont exacts', () => {
    expect(PALMARES_BADGE_LABELS.OR).toBe('Or');
    expect(PALMARES_BADGE_LABELS.ARGENT).toBe('Argent');
    expect(PALMARES_BADGE_LABELS.BRONZE).toBe('Bronze');
    expect(Object.keys(PALMARES_BADGE_LABELS).sort()).toEqual([...PALMARES_BADGE_KEYS].sort());
  });

  it('Palmarès §4.4 — trois périodes : la semaine, le jour et le thème', () => {
    expect([...PALMARES_PERIOD_KINDS]).toEqual(['WEEK', 'DAY', 'THEME']);
  });
});

describe('Palmarès §4.4 — le libellé de période d’un badge', () => {
  it('Palmarès §4.4 — une semaine rend S12 2027', () => {
    expect(badgePeriodLabel('WEEK', '2027-W12')).toBe('S12 2027');
  });

  it('Palmarès §4.4 — un jour rend 04/12/2026', () => {
    expect(badgePeriodLabel('DAY', '2026-12-04')).toBe('04/12/2026');
  });

  it('Palmarès §4.4 — un thème rend Thème de la semaine S12 2027', () => {
    expect(badgePeriodLabel('THEME', '2027-W12')).toBe('Thème de la semaine S12 2027');
    expect(badgePeriodLabel('THEME', '2026-W01')).toBe('Thème de la semaine S01 2026');
  });

  it('Palmarès §4.4 — un thème malformé est rendu tel quel', () => {
    for (const label of ['', '2027-W1', '2027-W53', '2026-12-04']) {
      expect(() => badgePeriodLabel('THEME', label)).not.toThrow();
      expect(badgePeriodLabel('THEME', label)).toBe(label);
    }
  });

  it('Palmarès §4.4 — le zéro-padding est conservé des deux côtés', () => {
    expect(badgePeriodLabel('WEEK', '2027-W05')).toBe('S05 2027');
    expect(badgePeriodLabel('WEEK', '2026-W01')).toBe('S01 2026');
    expect(badgePeriodLabel('DAY', '2026-01-09')).toBe('09/01/2026');
  });

  it('Palmarès §4.4 — une entrée malformée est rendue telle quelle, sans exception', () => {
    for (const label of ['', 'pas-une-periode', '2027-W1', '2026-12-4', '2026-W12x']) {
      expect(() => badgePeriodLabel('WEEK', label)).not.toThrow();
      expect(badgePeriodLabel('WEEK', label)).toBe(label);
      expect(() => badgePeriodLabel('DAY', label)).not.toThrow();
      expect(badgePeriodLabel('DAY', label)).toBe(label);
    }
  });

  it('Palmarès §4.4 — une semaine inexistante n’est pas affichée', () => {
    expect(badgePeriodLabel('WEEK', '2027-W53')).toBe('2027-W53');
    expect(badgePeriodLabel('WEEK', '2026-W00')).toBe('2026-W00');
  });

  it('Palmarès §4.4 — une date qui n’existe pas n’est pas affichée', () => {
    expect(badgePeriodLabel('DAY', '2026-02-31')).toBe('2026-02-31');
    expect(badgePeriodLabel('DAY', '2026-13-01')).toBe('2026-13-01');
  });
});
