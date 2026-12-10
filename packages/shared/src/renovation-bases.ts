import { communeRarity, RARITY, type Rarity, rueRarity } from './rarity';
import { communeScore, rueScore } from './scoring';

/**
 * Barème inversé — quel(s) palier(s) un score peut-il avoir pour base ?
 *
 * Une carte rénovée porte le score de son lieu **plus** le différentiel du
 * barème d'édition : son score est donc resté celui du palier **inférieur**.
 * Quand la base du référentiel a bougé depuis l'octroi, on ne peut plus
 * comparer à `score_base` ; le barème, lui, est inversible.
 *
 * Aucune base, aucun temps : une fonction pure, verrouillée par la spec.
 */

export type ScoreBaseMatch =
  | { kind: 'BASE'; rarity: Rarity }
  | { kind: 'AMBIGUOUS'; rarities: [Rarity, Rarity] }
  | { kind: 'NONE' };

/** Plages plausibles d'un score de lieu (bornes de la spec, jamais devinées). */
const COMMUNE_SCORE_MIN = 100;
const COMMUNE_SCORE_MAX = 4_000;
const RUE_SCORE_MIN = 400;
const RUE_SCORE_MAX = 3_000;

/**
 * Largeur maximale de l'intervalle d'entiers parcouru. Au-delà, la décision est
 * rendue ambiguë sans boucler : aux très grands `N` (score de rue ≈ 400), deux
 * points voisins sont séparés de plusieurs millions d'entiers.
 */
const MAX_INTERVAL_WIDTH = 100_000;

/** Trie deux paliers dans l'ordre du domaine (`COMMUNE` → `MYTHIQUE`). */
function ordered(a: Rarity, b: Rarity): [Rarity, Rarity] {
  return RARITY.indexOf(a) <= RARITY.indexOf(b) ? [a, b] : [b, a];
}

/**
 * Cas dégénéré (aux très grands `N`, le score de rue ≈ 400) : on ne parcourt
 * pas, on évalue les deux bornes puis on **déduplique** les paliers. Un seul
 * palier distinct est une base sûre (`rue 400` : les deux bornes sont COMMUNE) ;
 * deux paliers ne s'arbitrent pas et restent ambigus.
 */
function scanWideInterval(lo: number, hi: number, rarityOf: (x: number) => Rarity): ScoreBaseMatch {
  const lowRarity = rarityOf(lo);
  const highRarity = rarityOf(hi);
  if (lowRarity === highRarity) {
    return { kind: 'BASE', rarity: lowRarity };
  }
  const [first, second] = ordered(lowRarity, highRarity);
  return { kind: 'AMBIGUOUS', rarities: [first, second] };
}

/**
 * Traduit les paliers rencontrés en décision. La fonction est monotone : au plus
 * deux paliers voisins sont atteints.
 */
function matchFromFound(found: Rarity[]): ScoreBaseMatch {
  if (found.length === 0) {
    return { kind: 'NONE' };
  }
  if (found.length === 1) {
    const only = found[0];
    return only === undefined ? { kind: 'NONE' } : { kind: 'BASE', rarity: only };
  }

  found.sort((a, b) => RARITY.indexOf(a) - RARITY.indexOf(b));
  const [first, second] = found;
  return first === undefined || second === undefined
    ? { kind: 'NONE' }
    : { kind: 'AMBIGUOUS', rarities: [first, second] };
}

/**
 * Parcourt `[lo, hi]`, ne garde que les `x` dont l'arrondi vaut exactement
 * `score` (les intervalles se chevauchent aux bornes et le barème a des trous),
 * puis rend les paliers distincts rencontrés.
 */
function scanInterval(
  score: number,
  lo: number,
  hi: number,
  scoreOf: (x: number) => number,
  rarityOf: (x: number) => Rarity,
): ScoreBaseMatch {
  if (hi < lo) {
    return { kind: 'NONE' };
  }

  if (hi - lo + 1 > MAX_INTERVAL_WIDTH) {
    return scanWideInterval(lo, hi, rarityOf);
  }

  const found: Rarity[] = [];
  for (let x = lo; x <= hi; x += 1) {
    if (scoreOf(x) === score) {
      const rarity = rarityOf(x);
      if (!found.includes(rarity)) {
        found.push(rarity);
      }
    }
  }

  return matchFromFound(found);
}

/**
 * Rend le palier (ou les deux paliers au mieux) dont `score` peut être la base,
 * pour une COMMUNE (`ScoreCommune = round(100 × log10(max(P, 10))²)`) ou une
 * RUE (`ScoreRue = round(3000 / (1 + log10(max(N, 1))))`).
 *
 * Un score peut n'être la base d'aucun palier (`NONE`) : `Math.round` n'est pas
 * surjectif, et le barème a des trous (aucune rue ne vaut 1 305).
 */
export function scoreBaseMatch(category: 'COMMUNE' | 'RUE', score: number): ScoreBaseMatch {
  if (category === 'COMMUNE') {
    if (score < COMMUNE_SCORE_MIN || score > COMMUNE_SCORE_MAX) {
      return { kind: 'NONE' };
    }
    // round(f(P)) = score  ⇔  score − 0,5 ≤ f(P) < score + 0,5
    const lo = Math.max(10, Math.ceil(10 ** Math.sqrt((score - 0.5) / 100)));
    const hi = Math.floor(10 ** Math.sqrt((score + 0.5) / 100));
    return scanInterval(score, lo, hi, communeScore, communeRarity);
  }

  if (score < RUE_SCORE_MIN || score > RUE_SCORE_MAX) {
    return { kind: 'NONE' };
  }
  // f décroissante en N : la borne basse vient de score + 0,5, la haute de score − 0,5.
  const lo = Math.max(1, Math.ceil(10 ** (3000 / (score + 0.5) - 1)));
  const hi = Math.floor(10 ** (3000 / (score - 0.5) - 1));
  return scanInterval(score, lo, hi, rueScore, rueRarity);
}
