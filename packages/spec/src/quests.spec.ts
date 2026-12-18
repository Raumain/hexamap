import { describe, expect, it } from 'bun:test';
import {
  DAILY_QUEST_KEYS,
  DAILY_QUESTS,
  dailyQuestAvailable,
  dailyQuestDefinition,
  dailyQuestTarget,
  isDailyQuestKey,
  parisDayKey,
  streakAfter,
} from '@hexamap/shared';

describe('P0.2 — le catalogue des quêtes quotidiennes', () => {
  it('expose cinq quêtes dans un ordre fixe avec leurs bornes', () => {
    expect(DAILY_QUEST_KEYS).toEqual([
      'SCRATCH_TICKETS',
      'FIND_LEGENDAIRE',
      'FIND_EPIQUES',
      'SAVE_ONE_TABLEAU',
      'CRAFT_CARDS',
    ]);
    expect(DAILY_QUESTS.map((quest) => [quest.key, quest.minTarget, quest.maxTarget])).toEqual([
      ['SCRATCH_TICKETS', 3, 10],
      ['FIND_LEGENDAIRE', 1, 1],
      ['FIND_EPIQUES', 1, 3],
      ['SAVE_ONE_TABLEAU', 1, 1],
      ['CRAFT_CARDS', 1, 3],
    ]);
  });

  it('chaque quête porte un libellé et une description en français', () => {
    for (const quest of DAILY_QUESTS) {
      expect(quest.label.length).toBeGreaterThan(0);
      expect(quest.description.length).toBeGreaterThan(0);
      expect(quest.minTarget).toBeGreaterThanOrEqual(1);
      expect(quest.maxTarget).toBeGreaterThanOrEqual(quest.minTarget);
    }
  });

  it('résout une clé connue et refuse une clé inconnue', () => {
    expect(dailyQuestDefinition('SCRATCH_TICKETS')?.minTarget).toBe(3);
    expect(dailyQuestDefinition('NOPE')).toBeNull();
    expect(isDailyQuestKey('CRAFT_CARDS')).toBe(true);
    expect(isDailyQuestKey('NOPE')).toBe(false);
    expect(isDailyQuestKey(null)).toBe(false);
  });

  it('n’exige une carte REGION que pour Enregistrer un tableau', () => {
    const saveTableau = dailyQuestDefinition('SAVE_ONE_TABLEAU');
    if (!saveTableau) throw new Error('quête SAVE_ONE_TABLEAU attendue');
    expect(saveTableau.requiresCategory).toBe('REGION');
    expect(dailyQuestAvailable(saveTableau, new Set())).toBe(false);
    expect(dailyQuestAvailable(saveTableau, new Set(['COMMUNE', 'RUE']))).toBe(false);
    expect(dailyQuestAvailable(saveTableau, new Set(['REGION']))).toBe(true);

    for (const quest of DAILY_QUESTS) {
      if (quest.key === 'SAVE_ONE_TABLEAU') continue;
      expect(quest.requiresCategory).toBeUndefined();
      expect(dailyQuestAvailable(quest, new Set())).toBe(true);
    }
  });
});

describe('P0.2 — les cibles quotidiennes sont bornées et stables par jour', () => {
  it('reste dans les bornes de chaque quête sur une année', () => {
    const start = Date.UTC(2026, 0, 1);
    for (let offset = 0; offset < 365; offset += 1) {
      const day = new Date(start + offset * 86_400_000).toISOString().slice(0, 10);
      for (const quest of DAILY_QUESTS) {
        const target = dailyQuestTarget(quest.key, day);
        expect(Number.isInteger(target)).toBe(true);
        expect(target).toBeGreaterThanOrEqual(quest.minTarget);
        expect(target).toBeLessThanOrEqual(quest.maxTarget);
      }
    }
  });

  it('rend la même cible pour le même jour et la même clé', () => {
    for (const quest of DAILY_QUESTS) {
      expect(dailyQuestTarget(quest.key, '2026-12-15')).toBe(
        dailyQuestTarget(quest.key, '2026-12-15'),
      );
    }
  });

  it('fait varier les cibles variables d’un jour à l’autre', () => {
    const days = Array.from(
      { length: 30 },
      (_, index) => `2026-12-${String(index + 1).padStart(2, '0')}`,
    );
    for (const key of ['SCRATCH_TICKETS', 'FIND_EPIQUES', 'CRAFT_CARDS'] as const) {
      const targets = new Set(days.map((day) => dailyQuestTarget(key, day)));
      expect(targets.size).toBeGreaterThan(1);
    }
  });

  it('garde les cibles fixes à un et refuse un jour ou une clé invalides', () => {
    expect(dailyQuestTarget('FIND_LEGENDAIRE', '2026-12-15')).toBe(1);
    expect(dailyQuestTarget('SAVE_ONE_TABLEAU', '2026-12-15')).toBe(1);
    expect(() => dailyQuestTarget('NOPE' as never, '2026-12-15')).toThrow(RangeError);
    expect(() => dailyQuestTarget('SCRATCH_TICKETS', '2026-13-40')).toThrow(RangeError);
  });
});

describe('P0.2 — la journée d’une quête est la date civile de Paris', () => {
  it('bascule au minuit de Paris, pas à minuit UTC', () => {
    // 23:30 UTC le 14 = 00:30 le 15 à Paris (hiver, UTC+1).
    expect(parisDayKey(new Date('2026-12-14T23:30:00Z'))).toBe('2026-12-15');
    // 22:59 UTC le 14 = 23:59 le 14 à Paris.
    expect(parisDayKey(new Date('2026-12-14T22:59:59Z'))).toBe('2026-12-14');
  });

  it('tient compte de l’heure d’été (UTC+2)', () => {
    // 22:30 UTC le 1er juillet = 00:30 le 2 juillet à Paris.
    expect(parisDayKey(new Date('2026-07-01T22:30:00Z'))).toBe('2026-07-02');
    expect(parisDayKey(new Date('2026-07-01T21:59:59Z'))).toBe('2026-07-01');
  });
});

describe('P0.2 — la série quotidienne', () => {
  it('démarre à 1 sans jour précédent', () => {
    const result = streakAfter({ current: 0, lastActiveDay: null }, '2026-12-14');
    expect(result.current).toBe(1);
    expect(result.lastActiveDay).toBe('2026-12-14');
    expect(result.advanced).toBe(true);
    expect(result.milestoneReached).toBe(false);
  });

  it('le même jour ne fait pas avancer la série', () => {
    const result = streakAfter({ current: 3, lastActiveDay: '2026-12-14' }, '2026-12-14');
    expect(result.current).toBe(3);
    expect(result.advanced).toBe(false);
    expect(result.milestoneReached).toBe(false);
  });

  it('le lendemain incrémente de 1', () => {
    const result = streakAfter({ current: 2, lastActiveDay: '2026-12-14' }, '2026-12-15');
    expect(result.current).toBe(3);
    expect(result.advanced).toBe(true);
    expect(result.milestoneReached).toBe(false);
  });

  it('un jour manquant remet la série à 1', () => {
    const result = streakAfter({ current: 5, lastActiveDay: '2026-12-14' }, '2026-12-16');
    expect(result.current).toBe(1);
    expect(result.advanced).toBe(true);
    expect(result.milestoneReached).toBe(false);
  });

  it('atteint le palier au septième jour consécutif, et lui seul', () => {
    const seventh = streakAfter({ current: 6, lastActiveDay: '2026-12-14' }, '2026-12-15');
    expect(seventh.current).toBe(7);
    expect(seventh.milestoneReached).toBe(true);

    const eighth = streakAfter({ current: 7, lastActiveDay: '2026-12-15' }, '2026-12-16');
    expect(eighth.current).toBe(8);
    expect(eighth.milestoneReached).toBe(false);
  });
});
