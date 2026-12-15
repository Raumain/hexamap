/**
 * Le parrainage côté navigateur : mémoriser le `?ref=` d’arrivée, le réclamer
 * après l’inscription, et lire le résumé du joueur.
 *
 * La réclamation est **silencieuse par dessein** : une invitation ratée ne doit
 * jamais bloquer une inscription réussie. Le code mémorisé n’est effacé qu’après
 * une réponse aboutie, pour qu’un nouvel essai reste possible.
 */
import { normalizeReferralCode, referralLink } from '@hexamap/shared';
import { type QueryClient, queryOptions } from '@tanstack/react-query';
import { REFERRAL_ROOM } from '../content/referral';
import { api } from './api';
import { isApiErrorValue } from './tickets';

/** Clé de session : elle appartient à l’onglet, pas au joueur connecté. */
const REFERRAL_STORAGE_KEY = 'hexamap.referral.code';

/** Le résumé rendu par `GET /api/v1/referral`. */
export interface ReferralSummary {
  readonly code: string;
  readonly invited: number;
  readonly qualified: number;
  readonly rewarded: number;
  readonly rewardedThisMonth: number;
  readonly remainingThisMonth: number;
  readonly rewardEcus: number;
  readonly bonusCharges: number;
  readonly minTickets: number;
  readonly payoutsEnabled: boolean;
}

/**
 * Le plafond mensuel n’est pas rendu tel quel : il se relit depuis les deux
 * compteurs, qui sont exacts par construction (`remaining = cap − rewarded`).
 */
export function referralMonthlyCap(summary: ReferralSummary): number {
  return Math.max(0, summary.rewardedThisMonth + summary.remainingThisMonth);
}

type ReferralMilestoneKey = 'FIRST_TABLEAU' | 'STREAK_7';

type ReferralMilestoneRewardKind = 'ECUS' | 'CHARGES';

/** Un palier du parrainage progressif, tel que le serveur le décrit. */
export interface ReferralMilestoneDefinition {
  readonly key: ReferralMilestoneKey;
  readonly label: string;
  readonly description: string;
  readonly rewardKind: ReferralMilestoneRewardKind;
  readonly rewardAmount: number;
}

interface ReferralMilestoneState {
  readonly key: ReferralMilestoneKey;
  readonly reached: boolean;
  readonly awardedAt: string | null;
}

/** La progression d’un filleul qualifié, palier par palier. */
export interface ReferralMilestoneFollower {
  readonly referredId: string;
  readonly pseudo: string;
  readonly milestones: readonly ReferralMilestoneState[];
}

/** La vue rendue par `GET /api/v1/referral/milestones`. */
export interface ReferralMilestonesView {
  readonly enabled: boolean;
  readonly milestones: readonly ReferralMilestoneDefinition[];
  readonly followers: readonly ReferralMilestoneFollower[];
}

function isMilestoneKey(value: string): value is ReferralMilestoneKey {
  return value === 'FIRST_TABLEAU' || value === 'STREAK_7';
}

function storage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * Lit le `?ref=` d’une chaîne de recherche, mémorise le code canonique et le
 * rend. Un code absent ou mal formé ne mémorise rien et rend `null`.
 */
export function rememberReferralCode(search: string): string | null {
  const code = normalizeReferralCode(new URLSearchParams(search).get('ref'));
  if (code === null) return null;

  const store = storage();
  try {
    store?.setItem(REFERRAL_STORAGE_KEY, code);
  } catch {
    // Un stockage refusé (mode privé strict) laisse simplement l’invitation de côté.
  }
  return code;
}

/** Le code mémorisé à l’arrivée, s’il y en a un et qu’il est encore valide. */
export function pendingReferralCode(): string | null {
  const store = storage();
  if (store === null) return null;
  try {
    return normalizeReferralCode(store.getItem(REFERRAL_STORAGE_KEY));
  } catch {
    return null;
  }
}

function clearPendingReferralCode(): void {
  const store = storage();
  try {
    store?.removeItem(REFERRAL_STORAGE_KEY);
  } catch {
    // Rien à effacer si le stockage est inaccessible.
  }
}

/**
 * Réclame l’invitation mémorisée, si elle existe. Aucune erreur ne remonte :
 * le parcours d’inscription prime sur la prime de parrainage.
 */
export async function claimPendingReferral(): Promise<void> {
  const code = pendingReferralCode();
  if (code === null) return;

  try {
    const { error } = await api.api.v1.referral.claim.post({ code });
    // Un refus (code inconnu, compte trop ancien, auto-parrainage) garde le code :
    // l’inscription reste valide et rien ne doit être affiché.
    if (error) return;
    clearPendingReferralCode();
  } catch {
    // Une réclamation ratée ne bloque jamais l’inscription.
  }
}

function throwReferralError(value: unknown, fallback: string = REFERRAL_ROOM.error): never {
  // Eden renvoie `error` sous la forme `{ status, value }` ; l’extraction suit.
  if (typeof value === 'object' && value !== null && 'value' in value) {
    const body: unknown = value.value;
    if (isApiErrorValue(body)) throw new Error(body.message);
  }
  if (isApiErrorValue(value)) throw new Error(value.message);
  throw new Error(fallback);
}

const referralQueryKey = ['referral'] as const;

const referralMilestonesQueryKey = ['referral', 'milestones'] as const;

async function fetchReferral(): Promise<ReferralSummary> {
  const { data, error } = await api.api.v1.referral.get();
  if (error) throwReferralError(error);
  if (data && typeof data === 'object' && 'code' in data && 'remainingThisMonth' in data) {
    return data;
  }
  throwReferralError(data);
}

function parseMilestones(
  items: readonly {
    readonly key: string;
    readonly label: string;
    readonly description: string;
    readonly rewardKind: ReferralMilestoneRewardKind;
    readonly rewardAmount: number;
  }[],
): ReferralMilestoneDefinition[] {
  const definitions: ReferralMilestoneDefinition[] = [];
  for (const item of items) {
    if (!isMilestoneKey(item.key)) continue;
    definitions.push({
      key: item.key,
      label: item.label,
      description: item.description,
      rewardKind: item.rewardKind,
      rewardAmount: item.rewardAmount,
    });
  }
  return definitions;
}

function parseFollowers(
  items: readonly {
    readonly referredId: string;
    readonly pseudo: string;
    readonly milestones: readonly {
      readonly key: string;
      readonly reached: boolean;
      readonly awardedAt: string | null;
    }[];
  }[],
): ReferralMilestoneFollower[] {
  const followers: ReferralMilestoneFollower[] = [];
  for (const follower of items) {
    const states: ReferralMilestoneState[] = [];
    for (const state of follower.milestones) {
      if (!isMilestoneKey(state.key)) continue;
      states.push({ key: state.key, reached: state.reached, awardedAt: state.awardedAt });
    }
    followers.push({
      referredId: follower.referredId,
      pseudo: follower.pseudo,
      milestones: states,
    });
  }
  return followers;
}

async function fetchReferralMilestones(): Promise<ReferralMilestonesView> {
  const { data, error } = await api.api.v1.referral.milestones.get();
  if (error) throwReferralError(error, REFERRAL_ROOM.milestones.error);
  if (
    data &&
    typeof data === 'object' &&
    'enabled' in data &&
    'milestones' in data &&
    'followers' in data &&
    Array.isArray(data.milestones) &&
    Array.isArray(data.followers)
  ) {
    return {
      enabled: data.enabled,
      milestones: parseMilestones(data.milestones),
      followers: parseFollowers(data.followers),
    };
  }
  throwReferralError(data, REFERRAL_ROOM.milestones.error);
}

export function referralQueryOptions() {
  return queryOptions({
    queryKey: referralQueryKey,
    queryFn: fetchReferral,
    staleTime: 60_000,
    retry: false,
  });
}

export function referralMilestonesQueryOptions() {
  return queryOptions({
    queryKey: referralMilestonesQueryKey,
    queryFn: fetchReferralMilestones,
    staleTime: 60_000,
    retry: false,
  });
}

/**
 * Le lien à partager, résolu au geste et jamais au montage : ouvrir la page
 * d'une carte ne crée pas de code de parrainage pour chaque visite. Un échec de
 * la route, ou un code absent, rend l'origine nue — sans annonce, sans erreur,
 * et sans jamais bloquer le partage.
 */
export async function referralShareUrl(queryClient: QueryClient, origin: string): Promise<string> {
  try {
    const summary = await queryClient.fetchQuery(referralQueryOptions());
    return referralLink(origin, summary.code);
  } catch {
    return origin;
  }
}
