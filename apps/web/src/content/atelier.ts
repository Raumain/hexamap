import {
  CRAFT_BONUS_RATIO,
  CRAFT_THRESHOLD,
  EDITION_SCORE,
  MELT_DAILY_CAP_DEFAULT,
  MELT_SIZE,
  nextCraftRarity,
  RARITY,
  RARITY_LABELS,
  type Rarity,
} from '@hexamap/shared';
import { SESSION } from './session';

const numberFormatter = new Intl.NumberFormat('fr-FR');
const percentFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  maximumFractionDigits: 1,
});

const FIRST_RARITY: Rarity = RARITY[0];

/** La chaîne des paliers de `COMMUNE` jusqu'à ce que `CRAFT_TRANSITIONS` s'arrête. */
const CRAFT_CHAIN: readonly Rarity[] = (() => {
  const chain: Rarity[] = [FIRST_RARITY];
  let next = nextCraftRarity(FIRST_RARITY);
  while (next !== null) {
    chain.push(next);
    next = nextCraftRarity(next);
  }
  return chain;
})();

function lastOf(rarities: readonly Rarity[]): Rarity {
  return rarities[rarities.length - 1] ?? FIRST_RARITY;
}

/** Le dernier palier produit par une fusion. */
const CRAFT_CEILING: Rarity = lastOf(CRAFT_CHAIN);

/** Le palier que la fusion ne produit jamais. */
const CRAFT_PROTECTED: Rarity = lastOf(RARITY);

export const ATELIER = {
  eyebrow: "SALLE X · L'ATELIER",
  title: "L'Atelier",
  subtitle: `${CRAFT_THRESHOLD} exemplaires identiques fusionnent en une édition supérieure. Le barème paie le palier, la fusion paie ce qui a été détruit.`,
  loadingSession: SESSION.loading,
  loading: 'Chargement des grappes…',
  errorTitle: 'Impossible de lire vos grappes.',
  retry: 'Réessayer',
  groupsTitle: 'Vos grappes',
  previewLabel: 'Carte produite',
} as const;

export const ATELIER_RULE = {
  title: 'La règle',
  threshold: `${CRAFT_THRESHOLD} exemplaires identiques — même catégorie, même référence, même rareté — donnent une édition supérieure. Chaque fusion en consomme exactement ${CRAFT_THRESHOLD}.`,
  ladder: CRAFT_CHAIN.map(
    (rarity) => `${RARITY_LABELS[rarity]} ${numberFormatter.format(EDITION_SCORE[rarity])}`,
  ).join(' → '),
  bonus: `La carte produite vaut le barème de son palier plus ${percentFormatter.format(CRAFT_BONUS_RATIO)} de la moyenne des scores détruits.`,
  ceiling: `${RARITY_LABELS[CRAFT_CEILING]} est le plafond : ${RARITY_LABELS[CRAFT_PROTECTED]} n’est jamais produit.`,
  free: 'Seules les copies libres sont fusionnées : une carte en vente ou engagée dans un troc est écartée.',
} as const;

export type CraftStatus = 'READY' | 'NEAR' | 'BLOCKED';

export const CRAFT_STATUS_LABELS: Record<CraftStatus, string> = {
  READY: 'Prête à fusionner',
  NEAR: 'Incomplète',
  BLOCKED: 'Retenue',
};

export interface CraftHoldCounts {
  readonly listed: number;
  readonly traded: number;
  readonly tabled: number;
}

/** Ce qui retient une copie, la salle qui le tient, et le lien pour y aller. */
export const CRAFT_HOLDS = {
  listed: { label: 'en vente', room: 'Le Comptoir', to: '/market', search: { tab: 'mine' } },
  traded: { label: 'dans un troc', room: 'Les Amis', to: '/friends' },
  tabled: { label: 'dans un tableau', room: 'La Planche', to: '/tableau' },
} as const;

export type CraftHoldKey = keyof typeof CRAFT_HOLDS;

/**
 * Les seules copies qui retiennent réellement la fusion. Une copie posée dans un
 * tableau est consommable : la fusion l'élève, elle ne l'écarte pas.
 */
export const CRAFT_HOLD_KEYS: readonly CraftHoldKey[] = ['listed', 'traded'];

export function missingLabel(missing: number): string {
  return missing === 1 ? 'Il manque 1 exemplaire.' : `Il manque ${missing} exemplaires.`;
}

function holdsPhrase(blocked: CraftHoldCounts): string {
  return CRAFT_HOLD_KEYS.filter((key) => blocked[key] > 0)
    .map((key) => `${blocked[key]} ${CRAFT_HOLDS[key].label}`)
    .join(', ');
}

export function blockedReasonLabel(blocked: CraftHoldCounts, missing: number): string {
  const held = holdsPhrase(blocked);
  const required = `Il faut ${CRAFT_THRESHOLD} copies libres.`;
  const gap = missing > 0 ? ` ${missingLabel(missing)}` : '';
  return held.length > 0
    ? `Aucune fusion possible : ${held}. ${required}${gap}`
    : `Aucune fusion possible. ${required}${gap}`;
}

/** Une copie posée dans un tableau ne bloque pas la fusion : elle en sort élevée. */
export function elevatedLabel(tabled: number): string {
  if (tabled === 1) {
    return 'Une copie posée dans un tableau sera élevée par la fusion.';
  }
  return `${tabled} copies posées dans un tableau seront élevées par la fusion.`;
}

export interface CraftedTableauUpdate {
  readonly id: string;
  readonly previousScore: number;
  readonly score: number;
}

function isCraftedTableauUpdate(value: unknown): value is CraftedTableauUpdate {
  if (typeof value !== 'object' || value === null) return false;
  if (!('id' in value) || !('previousScore' in value) || !('score' in value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.previousScore === 'number' &&
    typeof value.score === 'number'
  );
}

/**
 * Lit le champ `tableaux` du résultat de fusion sans dépendre de la version du
 * contrat : si le serveur ne le rend pas encore, la garde rend un tableau vide.
 */
export function readCraftedTableaux(result: unknown): readonly CraftedTableauUpdate[] {
  if (typeof result !== 'object' || result === null || !('tableaux' in result)) return [];
  const updates: unknown = result.tableaux;
  if (!Array.isArray(updates)) return [];
  return updates.filter(isCraftedTableauUpdate);
}

export function tableauxUpdateMessage(updates: readonly CraftedTableauUpdate[]): string | null {
  if (updates.length === 0) return null;
  const head =
    updates.length === 1 ? '1 tableau mis à jour' : `${updates.length} tableaux mis à jour`;
  const scores = updates
    .map(
      (update) =>
        `${numberFormatter.format(update.previousScore)} → ${numberFormatter.format(update.score)} pts`,
    )
    .join(', ');
  return `${head} · ${scores}`;
}

export const ATELIER_ACTIONS = {
  craft: 'Fusionner',
  confirm: 'Confirmer',
  cancel: 'Annuler',
  crafting: 'Fusion en cours…',
} as const;

export function craftActionLabel(nom: string): string {
  return `Fusionner ${CRAFT_THRESHOLD} exemplaires de ${nom}`;
}

export function confirmActionLabel(nom: string, targetLabel: string): string {
  return `Confirmer la fusion de ${nom} en ${targetLabel}`;
}

export function craftSuccessMessage(crafted: {
  readonly nom: string;
  readonly rarity: Rarity;
  readonly score: number;
  readonly bonus: number;
}): string {
  return `Fusion réussie : une carte ${RARITY_LABELS[crafted.rarity]} de ${crafted.nom}, ${numberFormatter.format(crafted.score)} pts dont ${numberFormatter.format(crafted.bonus)} de fusion.`;
}

export const ATELIER_EMPTY = {
  title: 'Aucune grappe à fusionner.',
  description: 'Aucune de vos cartes n’a de jumeau.',
  hint: 'Un second exemplaire suffit à faire apparaître la grappe, avec ce qu’il manque pour la fusionner.',
  action: 'Ouvrir Le Cadastre',
} as const;

/* ── Fonte des doublons (P1.4) ───────────────────────────────────────────── */

export const ATELIER_MELT = {
  title: 'Fondre les doublons',
  rule: `${MELT_SIZE} exemplaires libres d’une même rareté — au-delà du premier exemplaire de chaque référence — se fondent en une charge bonus, dans la limite de ${MELT_DAILY_CAP_DEFAULT} fontes par jour.`,
  exclusions:
    'Sont ignorées : les cartes verrouillées, posées dans un tableau, en vente, en troc ou aux enchères. Le premier exemplaire libre de chaque référence est protégé.',
  loading: 'Chargement de la fonte des doublons…',
  errorTitle: 'Impossible de lire la fonte des doublons.',
  retry: 'Réessayer',
  disabledTitle: 'La fonte des doublons est désactivée.',
  disabledDescription: 'Cette opération n’est pas ouverte pour le moment. Revenez plus tard.',
  capReached: 'Limite du jour atteinte : revenez demain.',
  confirmNote: `Les ${MELT_SIZE} exemplaires éligibles les plus anciens seront détruits. Cette action est irréversible.`,
  confirm: 'Confirmer',
  cancel: 'Annuler',
  melting: 'Fonte en cours…',
} as const;

export const MELT_ACTIONS = {
  melt: `Fondre ${MELT_SIZE} doubles → 1 charge`,
} as const;

export function meltActionLabel(rarityLabel: string): string {
  return `Fonte de ${MELT_SIZE} doubles ${rarityLabel} → 1 charge`;
}

export function meltEligibleLabel(eligible: number, required: number): string {
  const noun = eligible > 1 ? 'éligibles' : 'éligible';
  return `${numberFormatter.format(eligible)} ${noun} / ${required} requis`;
}

export function meltMissingLabel(eligible: number, required: number): string {
  const missing = Math.max(0, required - eligible);
  return missing === 1
    ? 'Il manque 1 exemplaire éligible.'
    : `Il manque ${missing} exemplaires éligibles.`;
}

export function meltDailyCounter(usedToday: number, dailyCap: number): string {
  return `Aujourd’hui : ${usedToday} fonte${usedToday === 1 ? '' : 's'} / ${dailyCap}`;
}

export function meltConfirmMessage(rarityLabel: string): string {
  return `Fondre ${MELT_SIZE} doubles ${rarityLabel} en 1 charge bonus ?`;
}

export function meltConfirmLabel(rarityLabel: string): string {
  return `Confirmer la fonte de ${MELT_SIZE} doubles ${rarityLabel} en 1 charge`;
}

export function meltSuccessMessage(
  rarityLabel: string,
  melted: number,
  chargesGranted: number,
): string {
  const chargeNoun = chargesGranted === 1 ? 'charge' : 'charges';
  return `Fonte réussie : ${melted} doubles ${rarityLabel} fondus, +${chargesGranted} ${chargeNoun} bonus créditée${chargesGranted === 1 ? '' : 's'}.`;
}

const MELT_ERRORS = {
  MELT_NOT_ENOUGH: `Il faut ${MELT_SIZE} exemplaires éligibles pour fondre des doublons.`,
  MELT_DAILY_CAP: `Vous avez atteint la limite de ${MELT_DAILY_CAP_DEFAULT} fontes pour aujourd’hui.`,
  MELT_INVALID_RARITY: 'Cette rareté ne peut pas être fondue.',
  DUPLICATE_MELT_DISABLED: 'La fonte des doublons est désactivée.',
} as const;

export function meltErrorText(code: string | null, fallback: string): string {
  // Le message du serveur porte les chiffres réels (seuil et plafond lus en base) :
  // il prime sur les libellés statiques, qui ne servent qu'en l'absence de message.
  if (fallback.trim().length > 0) return fallback;
  if (code !== null && code in MELT_ERRORS) {
    return MELT_ERRORS[code as keyof typeof MELT_ERRORS];
  }
  return fallback;
}
