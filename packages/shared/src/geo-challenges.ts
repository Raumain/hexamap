/**
 * Les Défis du Cadastre — questions déterministes et barème purs
 * (`.docs/02-database.md` §4.23).
 *
 * Le tirage ne dépend que du seed (la date civile pour le défi du jour, un
 * identifiant aléatoire pour un duel) et du pool de communes. Aucune dépendance
 * à la base, au réseau ou au runtime : le serveur et les specs appellent la même
 * fonction. La forme publique ne porte jamais la bonne réponse ; seul le
 * serveur manipule `GeoChallengeQuestion.correctOptionId`.
 */

export const GEO_CHALLENGE_QUESTION_COUNT = 3;

export const GEO_QUESTION_KINDS = ['DEPARTEMENT', 'POPULATION', 'COMPARE'] as const;

export type GeoQuestionKind = (typeof GEO_QUESTION_KINDS)[number];

export interface GeoQuestionOption {
  id: string;
  label: string;
}

export interface GeoQuestionPublic {
  id: string;
  kind: GeoQuestionKind;
  prompt: string;
  options: GeoQuestionOption[];
}

/** Une réponse soumise : l'identifiant de la question et celui de l'option choisie. */
export interface GeoQuestionAnswer {
  questionId: string;
  optionId: string;
}

/** Question complète côté serveur : la bonne réponse n'en sort jamais telle quelle. */
export interface GeoChallengeQuestion extends GeoQuestionPublic {
  correctOptionId: string;
}

export interface GeoChallengeScore {
  correctCount: number;
  score: number;
  rewardEcus: number;
}

export interface GeoChallengeRewardConfig {
  partialEcus: number;
  fullEcus: number;
}

/** Une commune du pool de tirage, telle que `loadChallengeCommunes` la charge. */
export interface GeoCommunePoolEntry {
  codeInsee: string;
  nom: string;
  codeDepartement: string;
  codeDepartementNom: string;
  population: number;
}

export interface GeoAnswerValidation {
  correctCount: number;
  correctAnswers: Record<string, string>;
}

/** Hash FNV-1a 32 bits : un seed textuel (date, uuid) devient un entier stable. */
export function hashGeoSeed(seed: string): number {
  let hash = 2_166_136_261 >>> 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

/**
 * PRNG mulberry32, identique à `apps/api/src/services/rng.ts` : même suite de
 * nombres pour un même seed, sans dépendance serveur.
 */
export function createGeoRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function pickIndex(length: number, rng: () => number): number {
  return Math.floor(rng() * length);
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const otherIndex = Math.floor(rng() * (index + 1));
    const current = result[index];
    const other = result[otherIndex];
    if (current === undefined || other === undefined) continue;
    result[index] = other;
    result[otherIndex] = current;
  }
  return result;
}

function optionId(index: number): string {
  return String.fromCharCode('a'.charCodeAt(0) + index);
}

function withOptionIds(
  entries: ReadonlyArray<{ label: string; correct: boolean }>,
  rng: () => number,
): { options: GeoQuestionOption[]; correctOptionId: string } {
  const shuffled = shuffle(entries, rng);
  const options: GeoQuestionOption[] = [];
  let correctOptionId = '';

  for (const [index, entry] of shuffled.entries()) {
    const id = optionId(index);
    options.push({ id, label: entry.label });
    if (entry.correct) correctOptionId = id;
  }

  return { options, correctOptionId };
}

function formatPopulation(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function buildDepartmentQuestion(
  pool: GeoCommunePoolEntry[],
  rng: () => number,
): GeoChallengeQuestion {
  const departments = new Map<string, string>();
  for (const commune of pool) {
    if (!departments.has(commune.codeDepartement)) {
      departments.set(commune.codeDepartement, commune.codeDepartementNom);
    }
  }
  if (departments.size < 4) {
    throw new RangeError('Le pool doit couvrir au moins quatre départements.');
  }

  const chosen = pool[pickIndex(pool.length, rng)];
  if (!chosen) throw new RangeError('Pool de communes vide.');

  const wrongDepartments = shuffle(
    [...departments.entries()].filter(([code]) => code !== chosen.codeDepartement),
    rng,
  ).slice(0, 3);
  if (wrongDepartments.length < 3) {
    throw new RangeError('Départements distracteurs insuffisants.');
  }

  const { options, correctOptionId } = withOptionIds(
    [
      {
        label:
          chosen.codeDepartementNom ||
          departments.get(chosen.codeDepartement) ||
          chosen.codeDepartement,
        correct: true,
      },
      ...wrongDepartments.map(([code, nom]) => ({ label: nom || code, correct: false })),
    ],
    rng,
  );

  return {
    id: 'q1',
    kind: 'DEPARTEMENT',
    prompt: `Dans quel département se situe ${chosen.nom} ?`,
    options,
    correctOptionId,
  };
}

function buildPopulationQuestion(
  pool: GeoCommunePoolEntry[],
  rng: () => number,
): GeoChallengeQuestion {
  const chosen = pool[pickIndex(pool.length, rng)];
  if (!chosen) throw new RangeError('Pool de communes vide.');

  const poolValues = new Set<number>();
  for (const commune of pool) {
    if (commune.population !== chosen.population) poolValues.add(commune.population);
  }
  const wrongValues = shuffle([...poolValues], rng).slice(0, 3);
  if (wrongValues.length < 3) {
    throw new RangeError('Le pool doit offrir au moins quatre populations distinctes.');
  }

  const { options, correctOptionId } = withOptionIds(
    [
      { label: `${formatPopulation(chosen.population)} habitants`, correct: true },
      ...wrongValues.map((value) => ({
        label: `${formatPopulation(value)} habitants`,
        correct: false,
      })),
    ],
    rng,
  );

  return {
    id: 'q2',
    kind: 'POPULATION',
    prompt: `Combien d’habitants compte ${chosen.nom} ?`,
    options,
    correctOptionId,
  };
}

function buildCompareQuestion(
  pool: GeoCommunePoolEntry[],
  rng: () => number,
): GeoChallengeQuestion {
  const first = pool[pickIndex(pool.length, rng)];
  if (!first) throw new RangeError('Pool de communes vide.');

  const candidates = pool.filter(
    (commune) => commune.codeInsee !== first.codeInsee && commune.population !== first.population,
  );
  if (candidates.length === 0) {
    throw new RangeError('Le pool doit offrir deux populations distinctes pour comparer.');
  }
  const second = candidates[pickIndex(candidates.length, rng)];
  if (!second) throw new RangeError('Pool de communes vide.');

  const firstIsLarger = first.population > second.population;
  const { options, correctOptionId } = withOptionIds(
    [
      { label: `${first.nom} est plus peuplée`, correct: firstIsLarger },
      { label: `${second.nom} est plus peuplée`, correct: !firstIsLarger },
    ],
    rng,
  );

  return {
    id: 'q3',
    kind: 'COMPARE',
    prompt: 'Laquelle de ces deux communes est la plus peuplée ?',
    options,
    correctOptionId,
  };
}

/**
 * Tire les trois questions d'un défi. Le pool est copié et trié par code INSEE :
 * l'ordre d'entrée ne change jamais le résultat pour un même seed.
 */
export function createQuestionSet(
  seed: string,
  pool: readonly GeoCommunePoolEntry[],
): GeoChallengeQuestion[] {
  if (pool.length < 4) {
    throw new RangeError('Le pool doit contenir au moins quatre communes.');
  }
  const ordered = [...pool].sort((a, b) => a.codeInsee.localeCompare(b.codeInsee));
  const rng = createGeoRng(hashGeoSeed(seed));

  return [
    buildDepartmentQuestion(ordered, rng),
    buildPopulationQuestion(ordered, rng),
    buildCompareQuestion(ordered, rng),
  ];
}

/** Retire la bonne réponse : c'est la seule forme qui travers le réseau. */
export function toGeoQuestionPublic(question: GeoChallengeQuestion): GeoQuestionPublic {
  return {
    id: question.id,
    kind: question.kind,
    prompt: question.prompt,
    options: question.options.map((option) => ({ id: option.id, label: option.label })),
  };
}

/**
 * Valide un jeu de réponses contre les questions du jour ou d'un duel.
 * Rend `null` si une question est inconnue, dupliquée, sans réponse ou si une
 * option n'appartient pas à la question.
 */
export function validateAnswers(
  questions: readonly GeoChallengeQuestion[],
  answers: readonly GeoQuestionAnswer[],
): GeoAnswerValidation | null {
  if (answers.length !== questions.length) return null;

  const byId = new Map(questions.map((question) => [question.id, question]));
  const seen = new Set<string>();
  const correctAnswers: Record<string, string> = {};
  let correctCount = 0;

  for (const question of questions) {
    correctAnswers[question.id] = question.correctOptionId;
  }

  for (const answer of answers) {
    const question = byId.get(answer.questionId);
    if (!question || seen.has(answer.questionId)) return null;
    if (!question.options.some((option) => option.id === answer.optionId)) return null;
    seen.add(answer.questionId);
    if (answer.optionId === question.correctOptionId) correctCount += 1;
  }

  if (seen.size !== questions.length) return null;
  return { correctCount, correctAnswers };
}

/** Nombre de bonnes réponses ; zéro si le jeu de réponses est invalide. */
export function checkAnswers(
  questions: readonly GeoChallengeQuestion[],
  answers: readonly GeoQuestionAnswer[],
): number {
  return validateAnswers(questions, answers)?.correctCount ?? 0;
}

/** Barème du défi quotidien : 0 ou 1 bonne réponse → 0, 2 → partiel, 3 → complet. */
export function dailyReward(correctCount: number, config: GeoChallengeRewardConfig): number {
  if (correctCount >= GEO_CHALLENGE_QUESTION_COUNT) return config.fullEcus;
  if (correctCount === 2) return config.partialEcus;
  return 0;
}

export function geoChallengeScore(
  correctCount: number,
  config: GeoChallengeRewardConfig,
): GeoChallengeScore {
  return {
    correctCount,
    score: correctCount,
    rewardEcus: dailyReward(correctCount, config),
  };
}
