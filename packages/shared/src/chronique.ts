/**
 * La « Chronique du lieu » — le contrat §4.16 de `.docs/02-database.md`.
 *
 * Le résumé vient d'un article Wikipédia FR (CC BY-SA 4.0, attribution et lien
 * obligatoires) ; les repères chiffrés viennent de Wikidata (CC0). Ce module ne
 * fait aucun appel réseau : le pipeline d'import l'alimente, l'API et le Cartel
 * ne font que lire et formater.
 */

/** Les trois niveaux couverts. Les odonymes n'ont pas de chronique. */
export const CHRONIQUE_REF_TYPES = ['REGION', 'DEPARTEMENT', 'COMMUNE'] as const;

export type ChroniqueRefType = (typeof CHRONIQUE_REF_TYPES)[number];

/** Trois phrases, 600 caractères : la coupe tombe sur une phrase complète. */
export const CHRONIQUE_MAX_RESUME_LENGTH = 600;

/** En dessous, l'entité n'a pas d'article utile : aucune chronique n'est publiée. */
export const CHRONIQUE_MIN_RESUME_LENGTH = 80;

/** Superficie, altitude, gentilé — dans cet ordre, jamais davantage. */
export const CHRONIQUE_MAX_FAITS = 3;

/** La licence du texte, figée : le crédit affiché et la colonne `licence` la lisent ici. */
export const CHRONIQUE_LICENCE = 'CC BY-SA 4.0';

export interface ChroniqueFait {
  label: string;
  valeur: string;
}

/**
 * La forme exposée par `GET /cards/:id`. `fetched_at` et `wikidata_id` restent
 * internes au pipeline : ils ne sortent jamais.
 */
export interface Chronique {
  resume: string;
  faits: ChroniqueFait[];
  sourceTitre: string | null;
  sourceUrl: string;
  licence: string;
}

/** Le crédit du texte, avec son lien porté séparément par l'appelant. */
export function chroniqueCredit(): string {
  return `Source : Wikipédia · ${CHRONIQUE_LICENCE}`;
}

/** Le crédit des repères chiffrés, distinct de celui du texte. */
export function wikidataCredit(): string {
  return 'Repères : Wikidata · CC0';
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** Un repère n'est publié que si ses deux colonnes sont du texte non vide. */
export function isChroniqueFait(value: unknown): value is ChroniqueFait {
  const record = asRecord(value);
  return (
    record !== null &&
    typeof record.label === 'string' &&
    record.label.trim() !== '' &&
    typeof record.valeur === 'string' &&
    record.valeur.trim() !== ''
  );
}

/**
 * Lit la colonne `jsonb` : une entrée malformée est écartée, jamais exposée.
 * La borne de trois repères est appliquée ici aussi, en défense de l'API.
 *
 * Selon le driver, `jsonb` arrive en tableau déjà parsé ou en texte JSON :
 * les deux formes sont acceptées, sans jamais laisser fuiter d'exception.
 */
export function parseChroniqueFaits(value: unknown): ChroniqueFait[] {
  const source = typeof value === 'string' ? parseJsonQuietly(value) : value;

  return asArray(source)
    .filter(isChroniqueFait)
    .slice(0, CHRONIQUE_MAX_FAITS)
    .map((fait) => ({ label: fait.label, valeur: fait.valeur }));
}

function parseJsonQuietly(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** Retire les appels de note (`[1]`) et normalise les espaces d'un extrait Wikipédia. */
export function cleanChroniqueExtract(raw: string): string {
  return raw
    .replace(/\[\d+\]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;])/g, '$1')
    .trim();
}

/** Index du dernier point, point d'exclamation ou d'interrogation qui termine une phrase. */
function lastSentenceEnd(text: string): number {
  let end = -1;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];
    if ((char === '.' || char === '!' || char === '?') && (next === undefined || next === ' ')) {
      end = index + 1;
    }
  }

  return end;
}

/**
 * Coupe à la dernière phrase complète sous `max` caractères.
 *
 * Rend `null` quand aucune phrase entière ne tient, ou quand le texte restant
 * est plus court que `CHRONIQUE_MIN_RESUME_LENGTH` : une entité sans article
 * utile ne reçoit pas de chronique tronquée au milieu d'un mot.
 */
export function truncateChroniqueResume(
  raw: string,
  max: number = CHRONIQUE_MAX_RESUME_LENGTH,
): string | null {
  const text = cleanChroniqueExtract(raw).slice(0, max);
  const end = lastSentenceEnd(text);
  if (end <= 0) return null;

  const resume = text.slice(0, end).trim();
  return resume.length >= CHRONIQUE_MIN_RESUME_LENGTH ? resume : null;
}

const decimalFormatter = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const integerFormatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

const WIKIDATA_SUPERFICIE = 'P2046';
const WIKIDATA_ALTITUDE = 'P2044';
const WIKIDATA_GENTILE = 'P1549';

function rankOrder(claim: unknown): number {
  const rank = asRecord(claim)?.rank;
  if (rank === 'preferred') return 0;
  if (rank === 'normal') return 1;
  return 2;
}

/** Les déclarations utilisables d'une propriété, les rangs préférés d'abord. */
function rankedClaims(claims: Record<string, unknown> | null, property: string): unknown[] {
  if (claims === null) return [];
  return asArray(claims[property])
    .filter((claim) => asRecord(claim)?.rank !== 'deprecated')
    .sort((left, right) => rankOrder(left) - rankOrder(right));
}

function quantityAmount(claim: unknown): number | null {
  const mainsnak = asRecord(asRecord(claim)?.mainsnak);
  const dataValue = asRecord(mainsnak?.datavalue);
  const amount = asRecord(dataValue?.value)?.amount;
  if (typeof amount !== 'string') return null;

  const parsed = Number.parseFloat(amount);
  return Number.isFinite(parsed) ? parsed : null;
}

function firstQuantity(claims: Record<string, unknown> | null, property: string): number | null {
  for (const claim of rankedClaims(claims, property)) {
    const amount = quantityAmount(claim);
    if (amount !== null) return amount;
  }
  return null;
}

function firstFrenchText(claims: Record<string, unknown> | null, property: string): string | null {
  for (const claim of rankedClaims(claims, property)) {
    const mainsnak = asRecord(asRecord(claim)?.mainsnak);
    const dataValue = asRecord(mainsnak?.datavalue);
    const value = asRecord(dataValue?.value);
    const text = value?.text;
    const language = value?.language;
    if (typeof text !== 'string') continue;
    if (language !== undefined && language !== 'fr') continue;

    const trimmed = text.trim();
    if (trimmed !== '') return trimmed;
  }
  return null;
}

/**
 * Extrait les trois repères d'une entité Wikidata, dans l'ordre fixe
 * superficie → altitude → gentilé. Une propriété absente ou nulle ne laisse
 * aucune entrée : jamais de « — » dans `faits`.
 */
export function extractChroniqueFaits(claims: unknown): ChroniqueFait[] {
  const bag = asRecord(claims);
  const faits: ChroniqueFait[] = [];

  const superficie = firstQuantity(bag, WIKIDATA_SUPERFICIE);
  if (superficie !== null) {
    faits.push({ label: 'Superficie', valeur: `${decimalFormatter.format(superficie)} km²` });
  }

  const altitude = firstQuantity(bag, WIKIDATA_ALTITUDE);
  if (altitude !== null) {
    faits.push({ label: 'Altitude', valeur: `${integerFormatter.format(Math.round(altitude))} m` });
  }

  const gentile = firstFrenchText(bag, WIKIDATA_GENTILE);
  if (gentile !== null) {
    faits.push({ label: 'Gentilé', valeur: gentile });
  }

  return faits.slice(0, CHRONIQUE_MAX_FAITS);
}
