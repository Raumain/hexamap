import type { Category } from './rarity';
import { DAY_MS } from './time';

/**
 * Les quêtes quotidiennes et la série.
 *
 * Le catalogue est fermé et versionné ; les montants vivent dans `game_config`
 * et jamais ici. Aucune dépendance à la base : les règles pures se testent seules.
 * Les cibles variables sont tirées de façon déterministe par jour et par quête,
 * dans les bornes déclarées ici : tous les joueurs voient la même quête du jour,
 * et un rechargement ne change jamais sa cible.
 */
export const DAILY_QUEST_KEYS = [
  'SCRATCH_TICKETS',
  'FIND_LEGENDAIRE',
  'FIND_EPIQUES',
  'SAVE_ONE_TABLEAU',
  'CRAFT_CARDS',
] as const;

export type DailyQuestKey = (typeof DAILY_QUEST_KEYS)[number];

const DAILY_QUEST_KEY_SET: ReadonlySet<string> = new Set(DAILY_QUEST_KEYS);

export function isDailyQuestKey(value: unknown): value is DailyQuestKey {
  return typeof value === 'string' && DAILY_QUEST_KEY_SET.has(value);
}

export interface DailyQuestDefinition {
  key: DailyQuestKey;
  /** Borne basse de la cible quotidienne. */
  minTarget: number;
  /** Borne haute de la cible quotidienne, toujours atteignable dans la journée. */
  maxTarget: number;
  label: string;
  description: string;
  /** Catégorie de carte requise pour que la quête soit disponible, si besoin. */
  requiresCategory?: Category;
  /**
   * Ancienneté minimale du compte, en jours civils Europe/Paris, pour que la
   * quête soit disponible (`0` le jour de l'inscription, `7` à J+7).
   */
  minAccountDays?: number;
}

export const DAILY_QUESTS: readonly DailyQuestDefinition[] = [
  {
    key: 'SCRATCH_TICKETS',
    minTarget: 3,
    maxTarget: 10,
    label: 'Gratter des tickets',
    description: 'Grattez des tickets aujourd’hui.',
  },
  {
    key: 'FIND_LEGENDAIRE',
    minTarget: 1,
    maxTarget: 1,
    label: 'Obtenir une légendaire',
    description: 'Obtenez une carte légendaire aujourd’hui.',
  },
  {
    key: 'FIND_EPIQUES',
    minTarget: 1,
    maxTarget: 3,
    label: 'Obtenir des épiques',
    description: 'Obtenez des cartes épiques aujourd’hui.',
  },
  {
    key: 'SAVE_ONE_TABLEAU',
    minTarget: 1,
    maxTarget: 1,
    label: 'Enregistrer un tableau',
    description: 'Enregistrez un tableau aujourd’hui.',
    requiresCategory: 'REGION',
  },
  {
    key: 'CRAFT_CARDS',
    minTarget: 1,
    maxTarget: 3,
    label: 'Fusionner des cartes',
    description: 'Fusionnez des cartes à L’Atelier aujourd’hui.',
    // Optionnelle la première semaine : masquée jusqu’au 8e jour civil (J+7).
    minAccountDays: 7,
  },
];

export function dailyQuestDefinition(key: string): DailyQuestDefinition | null {
  return DAILY_QUESTS.find((quest) => quest.key === key) ?? null;
}

export interface DailyQuestAvailabilityContext {
  /** Date d'inscription du compte, pour l'ancienneté exigée par la quête. */
  createdAt: Date;
  /** Instant de référence, comparé en jours civils Europe/Paris. */
  now: Date;
}

/**
 * Vrai si l'ancienneté du compte satisfait la condition de la quête. Une quête
 * sans ancienneté minimale est toujours éligible.
 */
export function dailyQuestAgeAvailable(
  definition: DailyQuestDefinition,
  createdAt: Date,
  now: Date,
): boolean {
  if (definition.minAccountDays === undefined) return true;
  return parisDayDifference(createdAt, now) >= definition.minAccountDays;
}

/**
 * Vrai si le joueur possède la catégorie éventuellement exigée par la quête et
 * si son compte a l'ancienneté requise. Sans contexte d'ancienneté, une quête
 * qui en exige une reste indisponible (refus par défaut).
 */
export function dailyQuestAvailable(
  definition: DailyQuestDefinition,
  ownedCategories: ReadonlySet<Category>,
  context?: DailyQuestAvailabilityContext,
): boolean {
  if (definition.requiresCategory && !ownedCategories.has(definition.requiresCategory)) {
    return false;
  }
  if (definition.minAccountDays === undefined) return true;
  if (!context) return false;
  return dailyQuestAgeAvailable(definition, context.createdAt, context.now);
}

export const STREAK_MILESTONE_DAY = 7;

const PARIS_DATE = new Intl.DateTimeFormat('fr-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Date civile `AAAA-MM-JJ` à Europe/Paris — la journée de référence des quêtes. */
export function parisDayKey(date: Date): string {
  const parts = PARIS_DATE.formatToParts(date);
  let year = '';
  let month = '';
  let day = '';
  for (const part of parts) {
    if (part.type === 'year') year = part.value;
    else if (part.type === 'month') month = part.value;
    else if (part.type === 'day') day = part.value;
  }
  return `${year}-${month}-${day}`;
}

/**
 * Écart en jours civils Europe/Paris entre deux instants : `0` le même jour,
 * `7` à J+7 après le changement de journée de Paris. Le passage à l'heure
 * d'été ou d'hiver ne décale jamais le compte.
 */
export function parisDayDifference(from: Date, to: Date): number {
  const fromNumber = dayNumber(parisDayKey(from));
  const toNumber = dayNumber(parisDayKey(to));
  if (fromNumber === null || toNumber === null) {
    throw new RangeError('Date invalide pour le calcul de l’ancienneté.');
  }
  return toNumber - fromNumber;
}

export interface StreakState {
  current: number;
  lastActiveDay: string | null;
}

export interface StreakAdvance {
  current: number;
  lastActiveDay: string;
  advanced: boolean;
  milestoneReached: boolean;
}

function dayNumber(day: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const ms = Date.UTC(year, month - 1, date);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== date
  ) {
    return null;
  }
  return Math.round(ms / DAY_MS);
}

/** Empreinte FNV-1a 32 bits : stable, sans dépendance ni hasard d'exécution. */
function dailySeed(input: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Cible du jour pour une quête : nulle si la définition est fixe, sinon tirée
 * dans `[minTarget, maxTarget]` à partir du jour civil et de la clé. Même jour,
 * même cible ; jour suivant, nouveau tirage.
 */
export function dailyQuestTarget(key: DailyQuestKey, day: string): number {
  const definition = dailyQuestDefinition(key);
  if (!definition) {
    throw new RangeError(`Quête quotidienne inconnue : ${String(key)}`);
  }
  if (dayNumber(day) === null) {
    throw new RangeError(`Jour de quête invalide : ${day}`);
  }
  const span = definition.maxTarget - definition.minTarget + 1;
  if (span <= 1) return definition.minTarget;
  return definition.minTarget + (dailySeed(`${day}:${key}`) % span);
}

/**
 * Série après une activité le jour `today`. Le même jour ne change rien ; le
 * lendemain incrémente ; un jour manquant repart à 1 ; le septième jour
 * consécutif signale le palier.
 */
export function streakAfter(previous: StreakState, today: string): StreakAdvance {
  const current = Number.isFinite(previous.current) ? Math.max(0, Math.trunc(previous.current)) : 0;
  const lastActiveDay = previous.lastActiveDay;

  if (lastActiveDay === today) {
    return { current, lastActiveDay: today, advanced: false, milestoneReached: false };
  }

  const todayNumber = dayNumber(today);
  const previousNumber = lastActiveDay === null ? null : dayNumber(lastActiveDay);

  // Une horloge qui recule ne casse pas la série : elle ne l'avance pas.
  if (todayNumber !== null && previousNumber !== null && todayNumber < previousNumber) {
    return {
      current,
      lastActiveDay: lastActiveDay ?? today,
      advanced: false,
      milestoneReached: false,
    };
  }

  let next: number;
  if (previousNumber !== null && todayNumber !== null && todayNumber - previousNumber === 1) {
    next = current + 1;
  } else {
    next = 1;
  }

  return {
    current: next,
    lastActiveDay: today,
    advanced: true,
    milestoneReached: next === STREAK_MILESTONE_DAY,
  };
}
