import { describe, expect, it } from 'bun:test';
import {
  checkAnswers,
  createQuestionSet,
  dailyReward,
  type GeoChallengeQuestion,
  type GeoCommunePoolEntry,
  hashGeoSeed,
  toGeoQuestionPublic,
  validateAnswers,
} from '@hexamap/shared';

/**
 * Les Défis du Cadastre — domaine pur (`phase-1`, GDD §2.12 / §4.2).
 *
 * Le tirage est déterministe pour un même seed et un même pool ; la forme
 * publique ne porte jamais la bonne réponse ; le barème verse 0, 5, 5, 10.
 */

function buildPool(): GeoCommunePoolEntry[] {
  const departments = [
    { code: 'D1', nom: 'Département Un' },
    { code: 'D2', nom: 'Département Deux' },
    { code: 'D3', nom: 'Département Trois' },
    { code: 'D4', nom: 'Département Quatre' },
  ];
  const pool: GeoCommunePoolEntry[] = [];
  for (const [deptIndex, department] of departments.entries()) {
    for (let index = 0; index < 3; index += 1) {
      const serial = deptIndex * 3 + index + 1;
      pool.push({
        codeInsee: `C${String(serial).padStart(2, '0')}`,
        nom: `Commune ${serial}`,
        codeDepartement: department.code,
        codeDepartementNom: department.nom,
        population: 1_000 * serial + serial * 37,
      });
    }
  }
  return pool;
}

function correctAnswersOf(questions: GeoChallengeQuestion[]) {
  return questions.map((question) => ({
    questionId: question.id,
    optionId: question.correctOptionId,
  }));
}

function wrongOptionId(question: GeoChallengeQuestion): string {
  return question.options.find((option) => option.id !== question.correctOptionId)?.id ?? 'z';
}

describe('Défis du Cadastre — questions déterministes', () => {
  it('produit exactement trois questions DEPARTEMENT, POPULATION et COMPARE', () => {
    const pool = buildPool();
    const questions = createQuestionSet('2026-12-15', pool);

    expect(questions).toHaveLength(3);
    expect(questions.map((question) => question.kind)).toEqual([
      'DEPARTEMENT',
      'POPULATION',
      'COMPARE',
    ]);
    expect(questions[0]?.options).toHaveLength(4);
    expect(questions[1]?.options).toHaveLength(4);
    expect(questions[2]?.options).toHaveLength(2);
  });

  it('est déterministe pour un même seed et un même pool', () => {
    const pool = buildPool();
    const first = createQuestionSet('2026-12-15', pool);
    const second = createQuestionSet('2026-12-15', [...pool].reverse());

    expect(second).toEqual(first);
    expect(hashGeoSeed('2026-12-15')).toBe(hashGeoSeed('2026-12-15'));
    expect(hashGeoSeed('2026-12-15')).not.toBe(hashGeoSeed('2026-12-16'));
  });

  it('change de tirage quand le seed change', () => {
    const pool = buildPool();
    const first = JSON.stringify(createQuestionSet('2026-12-15', pool));
    const second = JSON.stringify(createQuestionSet('2026-12-16', pool));
    expect(second).not.toBe(first);
  });

  it('ne laisse fuir aucune réponse dans la forme publique', () => {
    const pool = buildPool();
    const questions = createQuestionSet('2026-12-15', pool);
    const publics = questions.map(toGeoQuestionPublic);

    for (const question of publics) {
      expect(Object.keys(question).sort()).toEqual(['id', 'kind', 'options', 'prompt']);
      expect('correctOptionId' in question).toBe(false);
      for (const option of question.options) {
        expect(Object.keys(option).sort()).toEqual(['id', 'label']);
        expect(option.id).toMatch(/^[a-z]$/);
      }
    }

    const serialized = JSON.stringify(publics);
    expect(serialized).not.toContain('correctOptionId');
    expect(serialized).not.toContain('correctAnswers');
  });

  it('les options ont des ids stables et uniques dans chaque question', () => {
    const pool = buildPool();
    const questions = createQuestionSet('2026-12-15', pool);
    for (const question of questions) {
      const ids = question.options.map((option) => option.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(question.options.some((option) => option.id === question.correctOptionId)).toBe(true);
    }
  });
});

describe('Défis du Cadastre — vérification des réponses', () => {
  it('compte les bonnes réponses et expose la clé de correction', () => {
    const questions = createQuestionSet('2026-12-15', buildPool());
    const answers = correctAnswersOf(questions);

    expect(checkAnswers(questions, answers)).toBe(3);

    const validation = validateAnswers(questions, answers);
    expect(validation).not.toBeNull();
    expect(validation?.correctCount).toBe(3);
    expect(Object.keys(validation?.correctAnswers ?? {})).toEqual(['q1', 'q2', 'q3']);
  });

  it('compte deux puis zéro bonne réponse', () => {
    const questions = createQuestionSet('2026-12-15', buildPool());
    const nearly = answersWithOneWrong(questions);
    expect(checkAnswers(questions, nearly)).toBe(2);

    const none = questions.map((question) => ({
      questionId: question.id,
      optionId: wrongOptionId(question),
    }));
    expect(checkAnswers(questions, none)).toBe(0);
  });

  it('rejette une question inconnue, une option invalide ou une réponse manquante', () => {
    const questions = createQuestionSet('2026-12-15', buildPool());
    const valid = correctAnswersOf(questions);

    expect(validateAnswers(questions, valid.slice(0, 2))).toBeNull();
    expect(
      validateAnswers(questions, [{ questionId: 'inconnue', optionId: 'a' }, ...valid.slice(1)]),
    ).toBeNull();
    expect(
      validateAnswers(questions, [
        { questionId: valid[0]?.questionId ?? 'q1', optionId: 'z' },
        ...valid.slice(1),
      ]),
    ).toBeNull();
  });
});

function answersWithOneWrong(questions: GeoChallengeQuestion[]) {
  return questions.map((question, index) => ({
    questionId: question.id,
    optionId: index === 2 ? wrongOptionId(question) : question.correctOptionId,
  }));
}

describe('Défis du Cadastre — barème', () => {
  it('verse 0, 5, 5, 10 selon le nombre de bonnes réponses', () => {
    const config = { partialEcus: 5, fullEcus: 10 };
    expect(dailyReward(0, config)).toBe(0);
    expect(dailyReward(1, config)).toBe(0);
    expect(dailyReward(2, config)).toBe(5);
    expect(dailyReward(3, config)).toBe(10);
  });
});
