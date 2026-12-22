/**
 * Les Cercles de cartographes — règles pures.
 *
 * Limites, alphabet de code d'invitation, validations de nom et d'emblème,
 * début de semaine Europe/Paris et formes de réponse. Aucune dépendance à la
 * base, au réseau ou au runtime : le serveur et les specs appellent les mêmes
 * fonctions.
 */
import { parisDayKey } from './quests';
import { DAY_MS } from './time';

/**
 * Interrupteur de visibilité des Cercles (E43).
 *
 * Désactivé par défaut : la route `/cercles`, l'entrée de navigation, la carte
 * de règles, les notes de version et les tables SEO/clientes sont masquées. La
 * fonctionnalité reste intacte côté API, services, tables, migration et écran :
 * repasser cette constante à `true` suffit à la rouvrir.
 */
export const CIRCLES_ENABLED: boolean = false;

export const CIRCLE_MAX_MEMBERS = 10;

export const CIRCLE_TIER_IDS = ['ECLAIREUR', 'EXPLORATEUR', 'MAITRE'] as const;

export type CircleTierId = (typeof CIRCLE_TIER_IDS)[number];

export interface CircleTierDefinition {
  readonly id: CircleTierId;
  readonly label: string;
  readonly distinctCards: number;
  readonly epiques: number;
  readonly legendaires: number;
  readonly mythiques: number;
  readonly rewardEcus: number;
}

/**
 * Trois paliers hebdomadaires collectifs.
 * Les cartes différentes comptent une seule fois par `(category, ref_code)` ;
 * les raretés comptent chaque exemplaire acquis dans la semaine. Les monuments
 * sont exclus des deux comptages.
 */
export const CIRCLE_WEEKLY_TIERS: readonly CircleTierDefinition[] = [
  {
    id: 'ECLAIREUR',
    label: 'Éclaireurs',
    distinctCards: 150,
    epiques: 3,
    legendaires: 0,
    mythiques: 0,
    rewardEcus: 10,
  },
  {
    id: 'EXPLORATEUR',
    label: 'Explorateurs',
    distinctCards: 300,
    epiques: 8,
    legendaires: 1,
    mythiques: 0,
    rewardEcus: 20,
  },
  {
    id: 'MAITRE',
    label: 'Maîtres cartographes',
    distinctCards: 500,
    epiques: 15,
    legendaires: 3,
    mythiques: 1,
    rewardEcus: 30,
  },
] as const;

/** Dernier palier (compatibilité avec les consommateurs historiques). */
export const CIRCLE_WEEKLY_TARGET = 500;
/** Récompense de base du premier palier (compatibilité). */
export const CIRCLE_WEEKLY_REWARD_ECUS = 10;

/** Alphabet sans caractères ambigus : pas de I, O, 0 ni 1. */
export const CIRCLE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const CIRCLE_CODE_LENGTH = 6;

export const CIRCLE_NAME_MIN_LENGTH = 3;
export const CIRCLE_NAME_MAX_LENGTH = 30;

export const CIRCLE_EMBLEM_MIN_LENGTH = 1;
export const CIRCLE_EMBLEM_MAX_LENGTH = 8;

export type CircleRole = 'OWNER' | 'MEMBER';

export type CircleErrorCode =
  | 'CIRCLES_DISABLED'
  | 'CIRCLE_FULL'
  | 'CIRCLE_ALREADY_MEMBER'
  | 'CIRCLE_NOT_FOUND'
  | 'CIRCLE_CODE_NOT_FOUND'
  | 'CIRCLE_INVALID_NAME'
  | 'CIRCLE_INVALID_EMBLEM'
  | 'CIRCLE_GOAL_NOT_REACHED'
  | 'CIRCLE_REWARD_ALREADY_CLAIMED'
  | 'CIRCLE_WEEK_NOT_ACTIVE'
  | 'CIRCLE_TIER_UNKNOWN';

export interface CircleMemberState {
  id: string;
  pseudo: string | null;
  role: CircleRole;
  joinedAt: string;
}

export interface CircleRarityCounts {
  epiques: number;
  legendaires: number;
  mythiques: number;
}

export interface CircleTierProgress {
  id: CircleTierId;
  label: string;
  distinctCards: number;
  epiques: number;
  legendaires: number;
  mythiques: number;
  rewardEcus: number;
  reached: boolean;
  claimed: boolean;
  claimable: boolean;
}

export interface CircleWeeklyState {
  weekStart: string;
  distinctCards: number;
  rarityCounts: CircleRarityCounts;
  target: number;
  claimable: boolean;
  claimed: boolean;
  rewardEcus: number;
  tiers: CircleTierProgress[];
}

export interface CircleState {
  id: string;
  name: string;
  emblem: string;
  inviteCode: string;
  ownerId: string;
  members: CircleMemberState[];
  weekly: CircleWeeklyState;
}

export interface CircleLeaderboardEntry {
  rank: number;
  id: string;
  name: string;
  emblem: string;
  members: number;
  distinctCards: number;
  rarityCounts: CircleRarityCounts;
  tiersReached: number;
  target: number;
}

export interface CircleMyView {
  enabled: boolean;
  circle: CircleState | null;
  leaderboardRank: number | null;
  maxMembers: number;
}

export interface CircleLeaderboardView {
  enabled: boolean;
  circle: CircleLeaderboardEntry | null;
  leaderboard: CircleLeaderboardEntry[];
}

export interface CircleRewardView {
  claimed: true;
  tierId: CircleTierId;
  rewardEcus: number;
  balance: number;
}

export function isCircleTierId(value: unknown): value is CircleTierId {
  return typeof value === 'string' && (CIRCLE_TIER_IDS as readonly string[]).includes(value);
}

export function circleTierReached(
  tier: CircleTierDefinition,
  progress: { distinctCards: number; rarityCounts: CircleRarityCounts },
): boolean {
  return (
    progress.distinctCards >= tier.distinctCards &&
    progress.rarityCounts.epiques >= tier.epiques &&
    progress.rarityCounts.legendaires >= tier.legendaires &&
    progress.rarityCounts.mythiques >= tier.mythiques
  );
}

export function circleTiersReachedCount(progress: {
  distinctCards: number;
  rarityCounts: CircleRarityCounts;
}): number {
  return CIRCLE_WEEKLY_TIERS.filter((tier) => circleTierReached(tier, progress)).length;
}

export type CircleNameProblem = 'TOO_SHORT' | 'TOO_LONG';
export type CircleEmblemProblem = 'TOO_SHORT' | 'TOO_LONG';

export type CircleNameValidation =
  | { ok: true; name: string }
  | { ok: false; problem: CircleNameProblem };

export type CircleEmblemValidation =
  | { ok: true; emblem: string }
  | { ok: false; problem: CircleEmblemProblem };

/** Génère un code d'invitation de 6 caractères sur l'alphabet non ambigu. */
export function generateCircleCode(rng: () => number): string {
  let code = '';
  for (let index = 0; index < CIRCLE_CODE_LENGTH; index += 1) {
    const raw = rng();
    const bounded = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.9999999999999999) : 0;
    const position = Math.floor(bounded * CIRCLE_CODE_ALPHABET.length);
    code += CIRCLE_CODE_ALPHABET[position] ?? CIRCLE_CODE_ALPHABET[0];
  }
  return code;
}

/** Normalise un nom : espaces de début/fin retirés, espaces internes réduits à un seul. */
export function normalizeCircleName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

/** Valide un nom de cercle : 3 à 30 caractères après normalisation des espaces. */
export function validateCircleName(raw: string): CircleNameValidation {
  const name = normalizeCircleName(raw);
  const length = Array.from(name).length;
  if (length < CIRCLE_NAME_MIN_LENGTH) return { ok: false, problem: 'TOO_SHORT' };
  if (length > CIRCLE_NAME_MAX_LENGTH) return { ok: false, problem: 'TOO_LONG' };
  return { ok: true, name };
}

function graphemeLength(value: string): number {
  if (typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter('fr', { granularity: 'grapheme' });
    let count = 0;
    for (const _ of segmenter.segment(value)) count += 1;
    return count;
  }
  return Array.from(value).length;
}

/** Valide un emblème : 1 à 8 graphèmes après retrait des espaces de bord. */
export function validateCircleEmblem(raw: string): CircleEmblemValidation {
  const emblem = raw.trim();
  const length = graphemeLength(emblem);
  if (length < CIRCLE_EMBLEM_MIN_LENGTH) return { ok: false, problem: 'TOO_SHORT' };
  if (length > CIRCLE_EMBLEM_MAX_LENGTH) return { ok: false, problem: 'TOO_LONG' };
  return { ok: true, emblem };
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Date civile du lundi 00:00 Europe/Paris de la semaine de `date`, au format
 * `AAAA-MM-JJ`. Le calcul se fait sur la date civile parisienne puis en
 * arithmétique UTC : insensible aux changements d'heure.
 */
export function weekStartParis(date: Date): string {
  const [yearPart, monthPart, dayPart] = parisDayKey(date).split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);
  const day = Number(dayPart);

  const utc = Date.UTC(year, month - 1, day);
  const weekday = new Date(utc).getUTCDay(); // 0 dimanche … 6 samedi
  const daysSinceMonday = (weekday + 6) % 7;
  const monday = new Date(utc - daysSinceMonday * DAY_MS);

  return `${monday.getUTCFullYear()}-${pad2(monday.getUTCMonth() + 1)}-${pad2(monday.getUTCDate())}`;
}
