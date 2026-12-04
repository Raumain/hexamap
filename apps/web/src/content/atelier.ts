import {
  CRAFT_BONUS_RATIO,
  CRAFT_THRESHOLD,
  EDITION_SCORE,
  nextCraftRarity,
  RARITY,
  RARITY_LABELS,
  type Rarity,
} from '@hexamap/shared';

const numberFormatter = new Intl.NumberFormat('fr-FR');
const percentFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  maximumFractionDigits: 1,
});

const FIRST_RARITY: Rarity = RARITY[0];

/** La chaîne des paliers de `COMMUNE` jusqu'à ce que `CRAFT_TRANSITIONS` s'arrête. */
export const CRAFT_CHAIN: readonly Rarity[] = (() => {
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

/** Le dernier palier produit par une fonte. */
export const CRAFT_CEILING: Rarity = lastOf(CRAFT_CHAIN);

/** Le palier que la fonte ne produit jamais. */
export const CRAFT_PROTECTED: Rarity = lastOf(RARITY);

export const ATELIER = {
  eyebrow: 'La fonte des exemplaires',
  title: "L'Atelier",
  subtitle:
    'Trois exemplaires identiques fondent en une édition supérieure. Le barème paie le palier, la fonte paie ce qui a été détruit.',
  loadingSession: 'Chargement de votre session…',
  loading: 'Chargement des grappes…',
  errorTitle: 'Impossible de lire vos grappes.',
  retry: 'Réessayer',
  groupsTitle: 'Vos grappes',
  previewLabel: 'Carte produite',
  truncated: 'Seules les cent premières grappes sont affichées.',
} as const;

export const ATELIER_RULE = {
  title: 'La règle',
  threshold: `${CRAFT_THRESHOLD} exemplaires identiques — même catégorie, même référence, même rareté — donnent une édition supérieure. Chaque fonte en consomme exactement ${CRAFT_THRESHOLD}.`,
  ladder: CRAFT_CHAIN.map(
    (rarity) => `${RARITY_LABELS[rarity]} ${numberFormatter.format(EDITION_SCORE[rarity])}`,
  ).join(' → '),
  bonus: `La carte produite vaut le barème de son palier plus ${percentFormatter.format(CRAFT_BONUS_RATIO)} de la moyenne des scores détruits.`,
  ceiling: `${RARITY_LABELS[CRAFT_CEILING]} est le plafond : ${RARITY_LABELS[CRAFT_PROTECTED]} n’est jamais produit.`,
  free: 'Seules les copies libres sont fondues : une carte en vente ou engagée dans un troc est écartée. Une copie posée dans un tableau est consommable — la fonte élève son emplacement et réécrit le score du tableau.',
} as const;

export type CraftStatus = 'READY' | 'NEAR' | 'BLOCKED';

export const CRAFT_STATUS_LABELS: Record<CraftStatus, string> = {
  READY: 'Prête à fondre',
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
  listed: { label: 'en vente', room: 'Mes Offres', to: '/market/mine' },
  traded: { label: 'dans un troc', room: 'Les Amis', to: '/friends' },
  tabled: { label: 'dans un tableau', room: 'La Planche', to: '/tableau' },
} as const;

export type CraftHoldKey = keyof typeof CRAFT_HOLDS;

/**
 * Les seules copies qui retiennent réellement la fonte. Une copie posée dans un
 * tableau est consommable : la fonte l'élève, elle ne l'écarte pas.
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
    ? `Aucune fonte possible : ${held}. ${required}${gap}`
    : `Aucune fonte possible. ${required}${gap}`;
}

/** Une copie posée dans un tableau ne bloque pas la fonte : elle en sort élevée. */
export function elevatedLabel(tabled: number): string {
  if (tabled === 1) {
    return 'Une copie posée dans un tableau sera élevée par la fonte.';
  }
  return `${tabled} copies posées dans un tableau seront élevées par la fonte.`;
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
 * Lit le champ `tableaux` du résultat de fonte sans dépendre de la version du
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
  craft: 'Fondre',
  confirm: 'Confirmer',
  cancel: 'Annuler',
  crafting: 'Fonte en cours…',
} as const;

export function craftActionLabel(nom: string): string {
  return `Fondre ${CRAFT_THRESHOLD} exemplaires de ${nom}`;
}

export function confirmActionLabel(nom: string, targetLabel: string): string {
  return `Confirmer la fonte de ${nom} en ${targetLabel}`;
}

export function craftSuccessMessage(crafted: {
  readonly nom: string;
  readonly rarity: Rarity;
  readonly score: number;
  readonly bonus: number;
}): string {
  return `Fusion réussie : une carte ${RARITY_LABELS[crafted.rarity]} de ${crafted.nom}, ${numberFormatter.format(crafted.score)} pts dont ${numberFormatter.format(crafted.bonus)} de fonte.`;
}

export const ATELIER_EMPTY = {
  title: 'Aucune grappe à fondre.',
  description: `Il faut ${CRAFT_THRESHOLD} exemplaires identiques — même catégorie, même référence, même rareté — pour ouvrir une fonte.`,
  hint: 'Un second exemplaire suffit à faire apparaître la grappe ici, avec ce qu’il manque pour la fondre.',
  action: 'Ouvrir Le Cadastre',
} as const;
