/**
 * Le thème hebdomadaire du Palmarès — logique pure, sans base ni aléa système.
 *
 * Un thème contraint **deux types distincts** parmi `REGION`, `DEPARTEMENT` et `COMMUNE`
 * (les rues ne jouent jamais), chacun portant une initiale normalisée `A`–`Z`. Une contrainte
 * ajoute une unique lettre de secours — jamais plus de deux — quand le vivier de la première
 * est sous le seuil de son type, et le binôme atteint alors ce seuil.
 *
 * Seuils de vivier : région **2**, département **3**, commune **30**. Une lettre est dite
 * « faisable » si son compte atteint le seuil, ou s'il existe une autre lettre non nulle du
 * même type dont la somme avec elle atteint le seuil. Un type sans aucune lettre faisable est
 * écarté ; s'il reste moins de deux types faisables, il n'y a pas de thème (`null`).
 *
 * La génération est **déterministe** : le libellé de semaine ISO (`YYYY-Www`) est haché en
 * FNV-1a 32 bits et alimente un PRNG mulberry32 local. Aucun `Math.random`, aucune horloge,
 * aucune dépendance : mêmes libellés et mêmes comptes rendent toujours le même thème.
 *
 * Le stockage JSONB `palmares_themes.constraints` porte le tableau nu
 * `PalmaresThemeConstraint[]` ; `parsePalmaresTheme` le relit et rend `{ constraints }`, ou
 * `null` si la forme ne respecte pas le contrat.
 */

export const PALMARES_THEME_SLOTS = ['REGION', 'DEPARTEMENT', 'COMMUNE'] as const;

export type PalmaresThemeSlot = (typeof PALMARES_THEME_SLOTS)[number];

/** Seuils de vivier par type : un compte inférieur déclenche une unique lettre de secours. */
export const PALMARES_THEME_THRESHOLDS = {
  REGION: 2,
  DEPARTEMENT: 3,
  COMMUNE: 30,
} as const;

export interface PalmaresThemeConstraint {
  slot: PalmaresThemeSlot;
  /** Une ou deux initiales distinctes, normalisées `A`–`Z`. */
  letters: string[];
}

export interface PalmaresTheme {
  constraints: PalmaresThemeConstraint[];
}

/**
 * Comptes d'initiales par type. Chaque type accepte une `Map` ou un objet simple ; les clés
 * sont normalisées (casse, accents, ligatures) et les comptes nuls ou négatifs ignorés.
 */
export type PalmaresThemeCounts = Record<
  PalmaresThemeSlot,
  ReadonlyMap<string, number> | Readonly<Record<string, number>>
>;

const COMBINING_MARKS = /[\u0300-\u036f]/g;
const LETTER = /^[A-Z]$/;
const SLOT_SET: ReadonlySet<string> = new Set<string>(PALMARES_THEME_SLOTS);

/** Replie ligatures courantes et diacritiques, sans toucher à la casse. */
function foldLetters(value: string): string {
  return value
    .replace(/œ/gi, 'o')
    .replace(/æ/gi, 'a')
    .replace(/ß/gi, 's')
    .normalize('NFD')
    .replace(COMBINING_MARKS, '');
}

/**
 * Première lettre normalisée `A`–`Z` d'un nom ; `null` si le premier caractère n'est pas une
 * lettre (chiffre, ponctuation, chaîne vide). Exemples : `Île-de-France` → `I`,
 * `Côtes-d'Armor` → `C`, `Évry` → `E`, `Œuvre` → `O`.
 */
export function palmaresThemeInitialOfName(name: string): string | null {
  const normalized = foldLetters(name.trim()).trimStart().toUpperCase();
  const first = normalized.charAt(0);
  return LETTER.test(first) ? first : null;
}

/** Compte les initiales non nulles d'une collection de noms. */
export function countPalmaresThemeInitials(names: Iterable<string>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const name of names) {
    const initial = palmaresThemeInitialOfName(name);
    if (initial === null) continue;
    counts.set(initial, (counts.get(initial) ?? 0) + 1);
  }
  return counts;
}

/** FNV-1a 32 bits sur les unités UTF-16 du libellé : stable sur tous les moteurs JS. */
function hashWeekLabel(label: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < label.length; index += 1) {
    hash ^= label.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** mulberry32 : petit PRNG déterministe, état 32 bits, rend un réel dans `[0, 1)`. */
function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function pickLetter(letters: readonly string[], next: () => number): string {
  const index = Math.min(letters.length - 1, Math.floor(next() * letters.length));
  const picked = letters[index];
  if (picked === undefined) {
    throw new Error('palmares-theme: tirage sur une liste de lettres vide');
  }
  return picked;
}

/** Normalise les clés d'un type et ne garde que les comptes strictement positifs. */
function readSlotCounts(counts: PalmaresThemeCounts, slot: PalmaresThemeSlot): Map<string, number> {
  const result = new Map<string, number>();
  const source = counts[slot];
  if (source === undefined) return result;

  const entries: Iterable<readonly [string, number]> =
    source instanceof Map ? source.entries() : Object.entries(source);

  for (const [rawLetter, rawCount] of entries) {
    const letter = palmaresThemeInitialOfName(rawLetter);
    if (letter === null) continue;
    const count = Number(rawCount);
    if (!Number.isFinite(count) || count <= 0) continue;
    result.set(letter, (result.get(letter) ?? 0) + count);
  }
  return result;
}

function feasibleLetters(slotCounts: ReadonlyMap<string, number>, threshold: number): string[] {
  const letters = [...slotCounts.keys()].sort();
  return letters.filter((letter) => {
    const own = slotCounts.get(letter) ?? 0;
    if (own >= threshold) return true;
    return letters.some((other) => {
      if (other === letter) return false;
      const count = slotCounts.get(other) ?? 0;
      return count > 0 && own + count >= threshold;
    });
  });
}

function rescueLetters(
  slotCounts: ReadonlyMap<string, number>,
  threshold: number,
  first: string,
): string[] {
  const own = slotCounts.get(first) ?? 0;
  return [...slotCounts.keys()]
    .filter((letter) => {
      if (letter === first) return false;
      const count = slotCounts.get(letter) ?? 0;
      return count > 0 && own + count >= threshold;
    })
    .sort();
}

const SLOT_PAIRS: ReadonlyArray<readonly [PalmaresThemeSlot, PalmaresThemeSlot]> = [
  ['REGION', 'DEPARTEMENT'],
  ['REGION', 'COMMUNE'],
  ['DEPARTEMENT', 'COMMUNE'],
];

/**
 * Construit le thème déterministe d'une semaine.
 *
 * Retient les paires de types dont les deux slots ont au moins une lettre faisable, en tire une
 * par PRNG, puis tire pour chaque slot une première lettre parmi les faisables triées, et une
 * unique lettre de secours si son compte est sous le seuil. Rend `null` si moins de deux types
 * sont faisables.
 */
export function buildPalmaresTheme(
  weekLabel: string,
  counts: PalmaresThemeCounts,
): PalmaresTheme | null {
  const next = createPrng(hashWeekLabel(weekLabel));

  const slotStates = new Map<
    PalmaresThemeSlot,
    { counts: Map<string, number>; feasible: string[] }
  >();
  for (const slot of PALMARES_THEME_SLOTS) {
    const slotCounts = readSlotCounts(counts, slot);
    const feasible = feasibleLetters(slotCounts, PALMARES_THEME_THRESHOLDS[slot]);
    slotStates.set(slot, { counts: slotCounts, feasible });
  }

  const eligiblePairs = SLOT_PAIRS.filter(([first, second]) => {
    const firstFeasible = slotStates.get(first)?.feasible.length ?? 0;
    const secondFeasible = slotStates.get(second)?.feasible.length ?? 0;
    return firstFeasible > 0 && secondFeasible > 0;
  });
  if (eligiblePairs.length === 0) return null;

  const pair =
    eligiblePairs[Math.min(eligiblePairs.length - 1, Math.floor(next() * eligiblePairs.length))];
  if (pair === undefined) return null;

  const constraints: PalmaresThemeConstraint[] = [];
  for (const slot of pair) {
    const state = slotStates.get(slot);
    if (state === undefined || state.feasible.length === 0) return null;

    const threshold = PALMARES_THEME_THRESHOLDS[slot];
    const first = pickLetter(state.feasible, next);
    const own = state.counts.get(first) ?? 0;

    if (own >= threshold) {
      constraints.push({ slot, letters: [first] });
      continue;
    }

    const rescue = rescueLetters(state.counts, threshold, first);
    if (rescue.length === 0) return null;
    const second = pickLetter(rescue, next);
    constraints.push({ slot, letters: [first, second] });
  }

  return { constraints };
}

/** Une contrainte est satisfaite si l'initiale appartient à ses lettres (OR, insensible casse/accents). */
export function palmaresThemeConstraintMatches(
  constraint: PalmaresThemeConstraint,
  initial: string | null | undefined,
): boolean {
  if (typeof initial !== 'string') return false;
  const normalized = palmaresThemeInitialOfName(initial);
  if (normalized === null) return false;
  return constraint.letters.some((letter) => palmaresThemeInitialOfName(letter) === normalized);
}

/**
 * Un tableau qualifie si chaque contrainte du thème est satisfaite par l'initiale fournie pour
 * son type (AND entre contraintes, OR entre lettres). Un type manquant ou non lettre échoue.
 */
export function qualifiesForPalmaresTheme(
  theme: PalmaresTheme,
  initialsBySlot: Partial<Record<string, string | null | undefined>>,
): boolean {
  if (theme.constraints.length === 0) return false;
  return theme.constraints.every((constraint) =>
    palmaresThemeConstraintMatches(constraint, initialsBySlot[constraint.slot]),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Vrai si la valeur est un type admis par un thème (jamais `MONUMENT`). */
export function isPalmaresThemeSlot(value: unknown): value is PalmaresThemeSlot {
  return typeof value === 'string' && SLOT_SET.has(value);
}

/**
 * Type de thème porté par une catégorie de carte, ou `null` quand elle n'entre
 * pas dans un thème (rue et monument).
 */
export function palmaresThemeSlotOf(category: string): PalmaresThemeSlot | null {
  return isPalmaresThemeSlot(category) ? category : null;
}

function parseConstraint(value: unknown): PalmaresThemeConstraint | null {
  if (!isRecord(value)) return null;
  const { slot, letters } = value;
  if (!isPalmaresThemeSlot(slot)) return null;
  if (!Array.isArray(letters) || letters.length < 1 || letters.length > 2) return null;

  const parsed: string[] = [];
  for (const letter of letters) {
    if (typeof letter !== 'string' || !LETTER.test(letter)) return null;
    if (parsed.includes(letter)) return null;
    parsed.push(letter);
  }
  return { slot, letters: parsed };
}

/**
 * Valide le JSONB stocké (`PalmaresThemeConstraint[]`) et rend le thème, ou `null` si sa forme
 * est invalide : exactement deux contraintes sur des types distincts parmi les trois, chacune
 * portant une ou deux lettres distinctes `A`–`Z`.
 */
export function parsePalmaresTheme(value: unknown): PalmaresTheme | null {
  if (!Array.isArray(value) || value.length !== 2) return null;

  const constraints: PalmaresThemeConstraint[] = [];
  const seenSlots = new Set<PalmaresThemeSlot>();
  for (const raw of value) {
    const constraint = parseConstraint(raw);
    if (constraint === null || seenSlots.has(constraint.slot)) return null;
    seenSlots.add(constraint.slot);
    constraints.push(constraint);
  }
  return { constraints };
}
