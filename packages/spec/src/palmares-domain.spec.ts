import { describe, expect, it } from 'bun:test';
import {
  addWeeks,
  compositionEligible,
  currentWeekLabel,
  isoWeekRange,
  utcDay,
  weekLabelAt,
} from '@hexamap/shared';

const MALFORMED_LABELS = [
  '',
  '2026-W5',
  '2026-05',
  'W47',
  '2026-W00',
  '2026-W54',
  'abcd-W12',
  '2026-W12x',
  '2026-W12 ',
  '2026W12',
];

describe('Palmarès §4.1 — les bornes ISO restent celles du GDD', () => {
  it('Archi §2.5 — le lundi 00:00:00.000 ouvre la semaine', () => {
    expect(weekLabelAt(new Date('2026-11-16T00:00:00.000Z'))).toBe('2026-W47');
  });

  it('Archi §2.5 — la milliseconde qui précède le lundi ferme la semaine d’avant', () => {
    expect(weekLabelAt(new Date('2026-11-15T23:59:59.999Z'))).toBe('2026-W46');
  });

  it('Archi §2.5 — un dimanche soir appartient encore à sa semaine', () => {
    expect(weekLabelAt(new Date('2026-11-22T23:30:00.000Z'))).toBe('2026-W47');
  });

  it('Archi §2.5 — l’année ISO est celle du jeudi, pas celle du calendrier', () => {
    expect(weekLabelAt(new Date('2027-01-01T12:00:00.000Z'))).toBe('2026-W53');
  });

  it('Archi §2.5 — 2027-W53 n’existe pas et reste refusée', () => {
    expect(isoWeekRange({ year: 2027, week: 53 })).toBeNull();
    expect(() => addWeeks('2027-W53', 1)).toThrow(RangeError);
    expect(() => addWeeks('2027-W53', 0)).toThrow(RangeError);
  });
});

describe('Palmarès §4.1 — l’arithmétique des semaines', () => {
  it('Palmarès §4.1 — W52 → W01 franchit l’année dans les deux sens', () => {
    expect(addWeeks('2025-W52', 1)).toBe('2026-W01');
    expect(addWeeks('2026-W01', -1)).toBe('2025-W52');
  });

  it('Palmarès §4.1 — zéro semaine est l’identité, sans renuméroter', () => {
    expect(addWeeks('2026-W47', 0)).toBe('2026-W47');
    expect(addWeeks('2026-W05', 0)).toBe('2026-W05');
  });

  it('Palmarès §4.1 — une année bissextile ne décale rien', () => {
    expect(weekLabelAt(new Date('2024-02-29T12:00:00.000Z'))).toBe('2024-W09');
    expect(addWeeks('2024-W09', 52)).toBe('2025-W09');
    expect(addWeeks('2025-W09', -52)).toBe('2024-W09');
  });

  it('Palmarès §4.1 — 26 semaines d’affilée ne produisent aucun libellé invalide', () => {
    let label = '2026-W45';
    for (let step = 0; step < 26; step += 1) {
      expect(label).toMatch(/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/);
      const [year, week] = label.split('-W').map(Number);
      expect(isoWeekRange({ year: year as number, week: week as number })).not.toBeNull();
      expect(addWeeks(label, 0)).toBe(label);
      label = addWeeks(label, 1);
    }
    expect(label).toBe('2027-W18');
  });

  it('Palmarès §4.1 — un libellé malformé est refusé, jamais replié', () => {
    for (const label of MALFORMED_LABELS) {
      expect(() => addWeeks(label, 1)).toThrow(RangeError);
    }
  });

  it('Palmarès §4.1 — un nombre de semaines non entier est refusé', () => {
    expect(() => addWeeks('2026-W47', 1.5)).toThrow(RangeError);
    expect(() => addWeeks('2026-W47', Number.NaN)).toThrow(RangeError);
    expect(() => addWeeks('2026-W47', Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('Palmarès §4.1 — un décalage hors du calendrier est refusé', () => {
    expect(() => addWeeks('2026-W47', Number.MAX_SAFE_INTEGER)).toThrow(RangeError);
  });

  it('Palmarès §4.1 — currentWeekLabel suit l’instant fourni', () => {
    const instant = new Date('2026-12-04T09:00:00.000Z');
    expect(currentWeekLabel(instant)).toBe(weekLabelAt(instant));
    expect(currentWeekLabel(instant)).toBe('2026-W49');
  });

  it('Palmarès §4.1 — currentWeekLabel sans argument rend un libellé ISO valide', () => {
    expect(currentWeekLabel()).toMatch(/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/);
  });
});

describe('Palmarès §4.1 — le verrou d’une composition', () => {
  it('Palmarès §4.1 — sans couronne, la composition est éligible et sans retour', () => {
    expect(compositionEligible(null, '2026-W49', 2)).toEqual({
      eligible: true,
      retryFromPeriod: null,
    });
  });

  it('Palmarès §4.1 — couronnée en S, inéligible en S et S+1, de retour en S+2', () => {
    const crowned = '2026-W10';
    const same = compositionEligible(crowned, '2026-W10', 2);
    const next = compositionEligible(crowned, '2026-W11', 2);
    const back = compositionEligible(crowned, '2026-W12', 2);

    expect(same).toEqual({ eligible: false, retryFromPeriod: '2026-W12' });
    expect(next).toEqual({ eligible: false, retryFromPeriod: '2026-W12' });
    expect(back).toEqual({ eligible: true, retryFromPeriod: '2026-W12' });
  });

  it('Palmarès §4.1 — un verrou de trois semaines ne rend la main qu’en S+3', () => {
    const crowned = '2026-W10';
    expect(compositionEligible(crowned, '2026-W12', 3)).toEqual({
      eligible: false,
      retryFromPeriod: '2026-W13',
    });
    expect(compositionEligible(crowned, '2026-W13', 3)).toEqual({
      eligible: true,
      retryFromPeriod: '2026-W13',
    });
  });

  it('Palmarès §4.1 — le verrou traverse le changement d’année', () => {
    expect(compositionEligible('2025-W52', '2026-W01', 2)).toEqual({
      eligible: false,
      retryFromPeriod: '2026-W02',
    });
    expect(compositionEligible('2025-W52', '2026-W02', 2)).toEqual({
      eligible: true,
      retryFromPeriod: '2026-W02',
    });
  });

  it('Palmarès §4.1 — une couronne ancienne reste éligible', () => {
    expect(compositionEligible('2026-W03', '2026-W49', 2)).toEqual({
      eligible: true,
      retryFromPeriod: '2026-W05',
    });
  });

  it('Palmarès §4.1 — moins de deux semaines de verrou est une erreur explicite', () => {
    expect(() => compositionEligible('2026-W10', '2026-W12', 1)).toThrow(RangeError);
    expect(() => compositionEligible('2026-W10', '2026-W12', 0)).toThrow(RangeError);
    expect(() => compositionEligible('2026-W10', '2026-W12', -3)).toThrow(RangeError);
    expect(() => compositionEligible(null, '2026-W12', 1)).toThrow(RangeError);
  });

  it('Palmarès §4.1 — un verrou non entier est refusé comme une config invalide', () => {
    expect(() => compositionEligible('2026-W10', '2026-W12', 2.5)).toThrow(RangeError);
  });

  it('Palmarès §4.1 — une semaine courante malformée ou inexistante est refusée', () => {
    expect(() => compositionEligible('2026-W10', '2026-W5', 2)).toThrow(RangeError);
    expect(() => compositionEligible('2026-W10', '2027-W53', 2)).toThrow(RangeError);
  });

  it('Palmarès §4.1 — une couronne malformée est refusée', () => {
    expect(() => compositionEligible('2026-W5', '2026-W12', 2)).toThrow(RangeError);
  });
});

describe('Palmarès §4.1 — le jour de clôture suit le minuit UTC, pas celui de Paris', () => {
  it('Palmarès §4.1 — en hiver, Paris a changé de jour avant la clôture UTC', () => {
    expect(utcDay(new Date('2026-01-15T23:30:00.000Z'))).toBe('2026-01-15');
    expect(utcDay(new Date('2026-01-16T00:00:00.000Z'))).toBe('2026-01-16');
  });

  it('Palmarès §4.1 — en été, Paris a changé de jour avant la clôture UTC', () => {
    expect(utcDay(new Date('2026-07-15T22:30:00.000Z'))).toBe('2026-07-15');
    expect(utcDay(new Date('2026-07-16T00:00:00.000Z'))).toBe('2026-07-16');
  });
});
