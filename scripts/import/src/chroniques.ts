/**
 * Les chroniques de lieu — articles Wikipédia FR et repères Wikidata.
 *
 * Le pipeline importe **avant** l'étape atlas : une chronique ne dépend que du
 * référentiel (`ref_regions`, `ref_departements`, `ref_communes`), jamais d'une
 * géométrie. Aucun appel externe ne part du runtime : ce module est le seul à
 * parler à `query.wikidata.org`, `fr.wikipedia.org` et `www.wikidata.org`.
 *
 * Conventions reprises de `blasons.ts` : agent utilisateur unique, espacement
 * global des requêtes, retry borné (408/425/429/5xx et réseau, `Retry-After`
 * honoré), lecture JSON défensive, échec non bloquant ventilé par cause.
 */

import type { ChroniqueRefType, Database } from '@hexamap/db';
import {
  CHRONIQUE_LICENCE,
  type ChroniqueFait,
  extractChroniqueFaits,
  parseChroniqueFaits,
  truncateChroniqueResume,
} from '@hexamap/shared';
import { type Kysely, sql } from 'kysely';
import { chunkArray } from './normalize';
import type { ImportProgressWriter } from './progress';

const WIKIDATA_SPARQL = 'https://query.wikidata.org/sparql';
const WIKIPEDIA_API = 'https://fr.wikipedia.org/w/api.php';
const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';
const USER_AGENT = 'HexamapImport/0.1 (https://github.com/hexamap)';

const SPARQL_PAGE_SIZE = 5_000;
/**
 * `prop=extracts` plafonne à 20 titres par requête (non-bot), même avec
 * `exlimit=max` : demander 50 rendrait 30 extraits silencieusement absents.
 * `wbgetentities` accepte davantage, mais chaque lot reste couplé à ses extraits.
 */
const EXTRACT_BATCH_SIZE = 20;
const UPSERT_CHUNK_SIZE = 500;

const RETRY_ATTEMPTS = 6;
const RETRY_BACKOFF_BASE_MS = [500, 1_000, 2_000, 4_000, 8_000];
const RETRY_BACKOFF_JITTER_MIN = 0.7;
const RETRY_BACKOFF_JITTER_MAX = 1.3;
const RETRY_AFTER_MAX_MS = 30_000;
const REQUEST_MIN_INTERVAL_MS = 100;
const BODY_PREVIEW_LENGTH = 120;

export type ChroniqueLevel = 'regions' | 'departements' | 'communes';

export interface ChroniqueOptions {
  only?: ChroniqueLevel;
  limit?: number;
  /** Réécrit les chroniques déjà présentes au lieu de les ignorer. */
  force?: boolean;
  /**
   * Sans effet : la sous-commande écrit toujours en upsert
   * (`on conflict (ref_type, ref_code) do update set`). Accepté pour que les
   * invocations du pipeline principal, qui portent `--merge`, restent valides.
   */
  merge?: boolean;
  /** Suivi d'avancement optionnel, partagé avec le fichier d'état de l'API. */
  progress?: ImportProgressWriter;
}

export interface ChroniqueLevelReport {
  written: number;
  skipped: number;
  failed: number;
  /**
   * Entités du niveau qu'une borne a empêchées d'être **essayées** : pagination
   * SPARQL arrêtée sur `maxRows` (`--limit`) avant épuisement, ou articles
   * résolus au-delà de la limite. Elles ne sont ni écrites ni en échec.
   */
  nonTraitees: number;
  /**
   * Entités que SPARQL n'a pas rendues parce que la pagination s'est
   * interrompue après les tentatives (5xx, réseau). Distinctes de `nonTraitees`
   * (borne `--limit`) et des échecs : leur statut reste inconnu, pas « pas
   * d'article ».
   */
  nonTraiteesSparql: number;
  reasons: Record<string, number>;
}

export interface ChroniqueReport {
  regions: ChroniqueLevelReport;
  departements: ChroniqueLevelReport;
  communes: ChroniqueLevelReport;
  durationMs: number;
}

/** Ré-export de la surface pure, pour que les tests n'aient qu'un point d'entrée. */
export { extractChroniqueFaits, parseChroniqueFaits, truncateChroniqueResume };

const LEVEL_REF_TYPE: Record<ChroniqueLevel, ChroniqueRefType> = {
  regions: 'REGION',
  departements: 'DEPARTEMENT',
  communes: 'COMMUNE',
};

const LEVEL_LABELS: Record<ChroniqueLevel, string> = {
  regions: 'Chroniques des régions',
  departements: 'Chroniques des départements',
  communes: 'Chroniques des communes',
};

// `P374` est le code INSEE des communes ; départements et régions ont les leurs.
const LEVEL_CODE_PROPERTY: Record<ChroniqueLevel, string> = {
  regions: 'P2585',
  departements: 'P2586',
  communes: 'P374',
};

function emptyLevel(): ChroniqueLevelReport {
  return { written: 0, skipped: 0, failed: 0, nonTraitees: 0, nonTraiteesSparql: 0, reasons: {} };
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Erreur de téléchargement typée, pour ventiler les causes d'échec dans le rapport. */
class DownloadError extends Error {
  readonly reason: string;

  constructor(reason: string, message: string) {
    super(message);
    this.name = 'DownloadError';
    this.reason = reason;
  }
}

function httpReason(status: number): string {
  if (status === 404) return 'HTTP 404';
  if (status === 403) return 'HTTP 403';
  if (status === 408) return 'HTTP 408';
  if (status === 425) return 'HTTP 425';
  if (status === 429) return 'HTTP 429';
  if (status >= 500) return 'HTTP 5xx';
  return `HTTP ${status}`;
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || (status >= 500 && status < 600);
}

function isNetworkError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  if (error instanceof Error) {
    return /ECONNRESET|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|network|fetch failed|connection reset/i.test(
      error.message,
    );
  }
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Décode `Retry-After` (secondes ou date HTTP) en millisecondes, `null` si absent/invalide. */
function parseRetryAfterMs(header: string | null): number | null {
  if (header === null) return null;
  const trimmed = header.trim();
  if (trimmed === '') return null;
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : null;
  }
  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) return null;
  return Math.max(0, date - Date.now());
}

function retryDelayMs(attempt: number, retryAfter: string | null): number {
  const retryAfterMs = parseRetryAfterMs(retryAfter);
  if (retryAfterMs !== null) return Math.min(retryAfterMs, RETRY_AFTER_MAX_MS);

  const base =
    RETRY_BACKOFF_BASE_MS[attempt] ??
    RETRY_BACKOFF_BASE_MS[RETRY_BACKOFF_BASE_MS.length - 1] ??
    8_000;
  const jitter =
    RETRY_BACKOFF_JITTER_MIN +
    Math.random() * (RETRY_BACKOFF_JITTER_MAX - RETRY_BACKOFF_JITTER_MIN);
  return Math.round(base * jitter);
}

/* Espacement global entre démarrages de requêtes externes, pour rester sous
   les limites de débit de Wikimedia. Comme dans `blasons.ts`, il est propre à
   ce module : deux étapes ne tournent jamais en parallèle. */
let nextRequestAt = 0;

async function throttleRequest(): Promise<void> {
  const now = performance.now();
  if (now < nextRequestAt) {
    const wait = nextRequestAt - now;
    nextRequestAt += REQUEST_MIN_INTERVAL_MS;
    await sleep(wait);
  } else {
    nextRequestAt = now + REQUEST_MIN_INTERVAL_MS;
  }
}

async function fetchWithRetry(url: string, headers: Record<string, string>): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 0; attempt < RETRY_ATTEMPTS; attempt += 1) {
    try {
      await throttleRequest();
      const response = await fetch(url, { headers, redirect: 'follow' });
      if (isRetryableStatus(response.status)) {
        lastError = new DownloadError(
          httpReason(response.status),
          `HTTP ${response.status} pour ${url}`,
        );
        await sleep(retryDelayMs(attempt, response.headers.get('retry-after')));
        continue;
      }
      return response;
    } catch (error) {
      if (!isNetworkError(error)) throw error;
      lastError = error;
      await sleep(retryDelayMs(attempt, null));
    }
  }

  throw lastError instanceof DownloadError
    ? lastError
    : new DownloadError('réseau', 'Échec réseau après plusieurs tentatives');
}

/* ------------------------------------------------------------------ */
/* Lecture JSON défensive                                              */
/* ------------------------------------------------------------------ */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function bodyPreview(text: string): string {
  return text.slice(0, BODY_PREVIEW_LENGTH).replace(/\s+/g, ' ').trim();
}

async function readJsonResponse(response: Response, label: string): Promise<unknown> {
  const text = await response.text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(`${label} : corps non JSON (HTTP ${response.status}) — «${bodyPreview(text)}»`);
  }
}

async function fetchJson(url: string, label: string, accept: string): Promise<unknown> {
  const response = await fetchWithRetry(url, {
    accept,
    'user-agent': USER_AGENT,
  });
  if (!response.ok) {
    const reason = httpReason(response.status);
    throw new DownloadError(reason, `${label} : ${reason}`);
  }
  return readJsonResponse(response, label);
}

/* ------------------------------------------------------------------ */
/* Wikidata SPARQL : code INSEE -> article frwiki                      */
/* ------------------------------------------------------------------ */

export interface ChroniqueArticle {
  code: string;
  itemId: string;
  title: string;
  sourceUrl: string;
}

/**
 * Échappe une valeur pour un littéral SPARQL (`"…"`). Les codes INSEE ne
 * contiennent que chiffres et lettres (`2A`, `2B` compris), mais un curseur lu
 * en base est traité comme non fiable : antislash, guillemet et caractères de
 * contrôle sont neutralisés.
 */
function sparqlStringLiteral(value: string): string {
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/[\r\n\t]/g, ' ');
  return `"${escaped}"`;
}

/**
 * Requête de résolution des articles, paginée par **curseur** (`?code` croissant)
 * et non par `OFFSET` : la page suivante ne dépend que du dernier code reçu,
 * donc une reprise après incident ne repagine pas depuis zéro. `after` est
 * absent à la première page.
 */
export function buildArticlesQuery(level: ChroniqueLevel, after?: string): string {
  const property = LEVEL_CODE_PROPERTY[level];
  const cursor = after === undefined ? '' : `\n  FILTER(?code > ${sparqlStringLiteral(after)})`;
  return `select ?code ?item ?article where {
  ?item wdt:${property} ?code .
  ?article schema:about ?item ; schema:isPartOf <https://fr.wikipedia.org/> .${cursor}
} order by ?code limit ${SPARQL_PAGE_SIZE}`;
}

/**
 * Code de reprise d'un niveau : le plus grand code déjà en base, ou `undefined`
 * pour repartir du début (table vide, ou `--force`). La comparaison est
 * lexicographique ; les codes INSEE sont ASCII, l'ordre coïncide donc avec
 * `order by ?code` côté SPARQL.
 */
export function resumeAfterCode(existing: Iterable<string>, force = false): string | undefined {
  if (force) return undefined;

  let max: string | undefined;
  for (const code of existing) {
    if (max === undefined || code > max) max = code;
  }
  return max;
}

function titleFromArticleUri(uri: string): string {
  const marker = '/wiki/';
  const index = uri.indexOf(marker);
  if (index === -1) return uri;
  const raw = uri.slice(index + marker.length);
  try {
    return decodeURIComponent(raw).replace(/_/g, ' ').trim();
  } catch {
    return raw.replace(/_/g, ' ').trim();
  }
}

/** Lit les liaisons SPARQL ; une ligne incomplète est ignorée, jamais devinée. */
export function parseArticleBindings(payload: unknown): ChroniqueArticle[] {
  const results = asRecord(asRecord(payload)?.results);
  const bindings = asArray(results?.bindings);
  const articles: ChroniqueArticle[] = [];

  for (const binding of bindings) {
    const row = asRecord(binding);
    const code = asRecord(row?.code)?.value;
    const item = asRecord(row?.item)?.value;
    const article = asRecord(row?.article)?.value;
    if (typeof code !== 'string' || typeof item !== 'string' || typeof article !== 'string') {
      continue;
    }

    const itemId = item.slice(item.lastIndexOf('/') + 1);
    if (!/^Q\d+$/.test(itemId)) continue;

    articles.push({
      code,
      itemId,
      title: titleFromArticleUri(article),
      sourceUrl: article,
    });
  }

  return articles;
}

/** Articles résolus, et comment la pagination s'est arrêtée. */
export interface ResolvedArticles {
  articles: Map<string, ChroniqueArticle>;
  /** `true` : `maxRows` a coupé la pagination, le reste du niveau n'a pas été demandé. */
  truncated: boolean;
  /**
   * `true` : une page a échoué après les tentatives. Les pages déjà résolues
   * sont rendues telles quelles ; le reste du niveau n'a pas été demandé.
   */
  interrupted: boolean;
}

/**
 * Résout les articles Wikipédia des entités d'un niveau, page SPARQL par page,
 * par curseur. `resumeAfter` reprend juste après le dernier code déjà en base.
 * `maxRows` borne la pagination : la boucle s'arrête dès que le référentiel a
 * rendu assez de lignes distinctes, sans tronquer la page reçue.
 *
 * Une page qui échoue n'annule pas les précédentes : on rend ce qui a été
 * résolu avec `interrupted: true`, et l'appelant décide du sort du reste.
 */
async function resolveArticles(
  level: ChroniqueLevel,
  maxRows?: number,
  progress?: ImportProgressWriter,
  resumeAfter?: string,
): Promise<ResolvedArticles> {
  const byCode = new Map<string, ChroniqueArticle>();
  let after = resumeAfter;

  for (let pageIndex = 1; ; pageIndex += 1) {
    const query = encodeURIComponent(buildArticlesQuery(level, after));
    const url = `${WIKIDATA_SPARQL}?format=json&query=${query}`;

    let page: ChroniqueArticle[];
    try {
      page = parseArticleBindings(
        await fetchJson(url, 'Wikidata SPARQL', 'application/sparql-results+json'),
      );
    } catch (error) {
      progress?.log(
        `${LEVEL_LABELS[level]} : page interrompue au code « ${after ?? 'début'} » — ` +
          `${byCode.size.toLocaleString('fr-FR')} entités résolues conservées ` +
          `(${failureReason(error)})`,
      );
      return { articles: byCode, truncated: false, interrupted: true };
    }

    for (const article of page) {
      if (!byCode.has(article.code)) byCode.set(article.code, article);
    }

    progress?.log(
      `${LEVEL_LABELS[level]} : ${byCode.size.toLocaleString('fr-FR')} entités résolues (page ${pageIndex})`,
    );

    // Une page incomplète signifie que le référentiel est épuisé : la borne
    // n'a alors rien coupé, quel que soit `byCode.size`.
    if (page.length < SPARQL_PAGE_SIZE) {
      return { articles: byCode, truncated: false, interrupted: false };
    }

    if (maxRows !== undefined && byCode.size >= maxRows) {
      progress?.log(
        `${LEVEL_LABELS[level]} : pagination arrêtée sur la limite ` +
          `(${byCode.size.toLocaleString('fr-FR')} entités) — le reste n'est pas essayé`,
      );
      return { articles: byCode, truncated: true, interrupted: false };
    }

    // Le curseur est le dernier code de la page : `?code` est trié, donc toute
    // page suivante commence strictement après lui.
    const last = page[page.length - 1];
    if (last === undefined) return { articles: byCode, truncated: false, interrupted: false };
    after = last.code;
  }
}

/* ------------------------------------------------------------------ */
/* Wikipédia FR : extraits d'introduction                              */
/* ------------------------------------------------------------------ */

/** Clé de rapprochement d'un titre MediaWiki : espaces normalisés, casse ignorée. */
function titleKey(title: string): string {
  return title.replace(/_/g, ' ').trim().toLocaleLowerCase('fr');
}

function extractsUrl(titles: readonly string[]): string {
  const params = new URLSearchParams({
    action: 'query',
    prop: 'extracts',
    exintro: '1',
    explaintext: '1',
    exsentences: '3',
    exlimit: 'max',
    redirects: '1',
    format: 'json',
    formatversion: '2',
    titles: titles.join('|'),
  });
  return `${WIKIPEDIA_API}?${params.toString()}`;
}

/** Lit les extraits par titre, dans la forme `formatversion=2`. */
export function parseWikipediaExtracts(payload: unknown): Map<string, string> {
  const query = asRecord(asRecord(payload)?.query);
  const extracts = new Map<string, string>();

  for (const page of asArray(query?.pages)) {
    const record = asRecord(page);
    const title = record?.title;
    const extract = record?.extract;
    if (typeof title !== 'string' || typeof extract !== 'string') continue;
    if (extract.trim() === '') continue;
    extracts.set(titleKey(title), extract);
  }

  return extracts;
}

/** Les renommages et normalisations que MediaWiki applique aux titres demandés. */
export function parseWikipediaAliases(payload: unknown): Map<string, string> {
  const query = asRecord(asRecord(payload)?.query);
  const aliases = new Map<string, string>();

  for (const entry of [...asArray(query?.normalized), ...asArray(query?.redirects)]) {
    const record = asRecord(entry);
    const from = record?.from;
    const to = record?.to;
    if (typeof from === 'string' && typeof to === 'string') {
      aliases.set(titleKey(from), titleKey(to));
    }
  }

  return aliases;
}

function resolveAlias(key: string, aliases: ReadonlyMap<string, string>): string {
  let current = key;
  for (let depth = 0; depth < 4; depth += 1) {
    const next = aliases.get(current);
    if (next === undefined || next === current) return current;
    current = next;
  }
  return current;
}

async function fetchExtracts(articles: readonly ChroniqueArticle[]): Promise<Map<string, string>> {
  const payload = await fetchJson(
    extractsUrl(articles.map((article) => article.title)),
    'Wikipédia FR',
    'application/json',
  );

  const extracts = parseWikipediaExtracts(payload);
  const aliases = parseWikipediaAliases(payload);
  const byCode = new Map<string, string>();

  for (const article of articles) {
    const key = resolveAlias(titleKey(article.title), aliases);
    const extract = extracts.get(key);
    if (extract !== undefined) byCode.set(article.code, extract);
  }

  return byCode;
}

/* ------------------------------------------------------------------ */
/* Wikidata : repères chiffrés                                         */
/* ------------------------------------------------------------------ */

function entitiesUrl(ids: readonly string[]): string {
  const params = new URLSearchParams({
    action: 'wbgetentities',
    ids: ids.join('|'),
    props: 'claims',
    format: 'json',
    formatversion: '2',
  });
  return `${WIKIDATA_API}?${params.toString()}`;
}

/** Rend les `claims` de chaque entité, keyed par identifiant `Q…`. */
export function parseWikidataClaims(payload: unknown): Map<string, unknown> {
  const entities = asRecord(asRecord(payload)?.entities);
  const claims = new Map<string, unknown>();
  if (entities === null) return claims;

  for (const [id, entity] of Object.entries(entities)) {
    if (!/^Q\d+$/.test(id)) continue;
    claims.set(id, asRecord(entity)?.claims ?? null);
  }

  return claims;
}

async function fetchClaims(itemIds: readonly string[]): Promise<Map<string, unknown>> {
  if (itemIds.length === 0) return new Map();
  const payload = await fetchJson(entitiesUrl(itemIds), 'Wikidata', 'application/json');
  return parseWikidataClaims(payload);
}

/* ------------------------------------------------------------------ */
/* Upsert en base par lots                                             */
/* ------------------------------------------------------------------ */

interface ChroniqueRow {
  refType: ChroniqueRefType;
  refCode: string;
  resume: string;
  faits: ChroniqueFait[];
  sourceTitre: string | null;
  sourceUrl: string;
  wikidataId: string | null;
}

async function upsertChroniques(
  db: Kysely<Database>,
  rows: readonly ChroniqueRow[],
): Promise<number> {
  let written = 0;

  for (const chunk of chunkArray(rows, UPSERT_CHUNK_SIZE)) {
    const tuples = chunk.map(
      (row) => sql`(
        ${row.refType},
        ${row.refCode},
        ${row.resume},
        ${JSON.stringify(row.faits)}::jsonb,
        ${row.sourceTitre},
        ${row.sourceUrl},
        ${CHRONIQUE_LICENCE},
        ${row.wikidataId}
      )`,
    );

    const result = await sql`
      insert into ref_chroniques
        (ref_type, ref_code, resume, faits, source_titre, source_url, licence, wikidata_id)
      values ${sql.join(tuples)}
      on conflict (ref_type, ref_code) do update set
        resume = excluded.resume,
        faits = excluded.faits,
        source_titre = excluded.source_titre,
        source_url = excluded.source_url,
        licence = excluded.licence,
        wikidata_id = excluded.wikidata_id,
        fetched_at = now()
    `.execute(db);

    written += Number(result.numAffectedRows ?? chunk.length);
  }

  return written;
}

/* ------------------------------------------------------------------ */
/* Orchestration                                                        */
/* ------------------------------------------------------------------ */

async function readLevelCodes(db: Kysely<Database>, level: ChroniqueLevel): Promise<string[]> {
  if (level === 'regions') {
    const rows = await db.selectFrom('ref_regions').select('code').orderBy('code').execute();
    return rows.map((row) => row.code);
  }

  if (level === 'departements') {
    const rows = await db.selectFrom('ref_departements').select('code').orderBy('code').execute();
    return rows.map((row) => row.code);
  }

  const rows = await db
    .selectFrom('ref_communes')
    .select('code_insee')
    .orderBy('code_insee')
    .execute();
  return rows.map((row) => row.code_insee);
}

async function readExistingCodes(
  db: Kysely<Database>,
  refType: ChroniqueRefType,
): Promise<Set<string>> {
  const rows = await db
    .selectFrom('ref_chroniques')
    .select('ref_code')
    .where('ref_type', '=', refType)
    .execute();
  return new Set(rows.map((row) => row.ref_code));
}

function recordFailure(report: ChroniqueLevelReport, reason: string, count: number): void {
  if (count <= 0) return;
  report.failed += count;
  report.reasons[reason] = (report.reasons[reason] ?? 0) + count;
}

function failureReason(error: unknown): string {
  if (error instanceof DownloadError) return error.reason;
  return `erreur : ${errorText(error).slice(0, 80)}`;
}

async function importLevel(
  db: Kysely<Database>,
  level: ChroniqueLevel,
  options: ChroniqueOptions,
  report: ChroniqueLevelReport,
): Promise<void> {
  const refType = LEVEL_REF_TYPE[level];
  const progress = options.progress;
  const codes = await readLevelCodes(db, level);

  progress?.begin(`chroniques-${level}`, LEVEL_LABELS[level], codes.length);
  progress?.log(`${LEVEL_LABELS[level]} — ${codes.length.toLocaleString('fr-FR')} entités`);

  // `existing` est un majorant des entités déjà écrites : demander
  // `limit + existing.size` lignes au référentiel garantit qu'il reste encore
  // `limit` entités nouvelles après déduplication. `--force` vide l'ensemble,
  // donc le plafond retombe sur `limit`.
  const existing = options.force ? new Set<string>() : await readExistingCodes(db, refType);
  const maxRows = options.limit === undefined ? undefined : options.limit + existing.size;

  // Reprise sûre : l'écriture suit l'ordre `?code`, donc tout code inférieur ou
  // égal au plus grand code en base a déjà été écrit, ou n'a pas d'article. On
  // ne repagine donc pas les pages déjà obtenues — un incident SPARQL ne coûte
  // que la page en cours, pas le niveau.
  const resumeAfter = resumeAfterCode(existing, options.force === true);
  if (resumeAfter !== undefined) {
    progress?.log(
      `${LEVEL_LABELS[level]} — reprise après le code « ${resumeAfter} » — ` +
        `${existing.size.toLocaleString('fr-FR')} déjà en base`,
    );
  }

  progress?.log(`${LEVEL_LABELS[level]} — résolution des articles`);
  let resolved: ResolvedArticles;
  try {
    resolved = await resolveArticles(level, maxRows, progress, resumeAfter);
  } catch {
    // Filet de sécurité : `resolveArticles` rend déjà les pages partielles. Ici,
    // rien n'a pu être résolu, le niveau reste inconnu — ce n'est pas un échec
    // HTTP par code.
    report.nonTraiteesSparql += codes.length;
    progress?.log(`${LEVEL_LABELS[level]} — SPARQL indisponible, niveau ignoré`);
    return;
  }

  const articles = resolved.articles;
  const targets: ChroniqueArticle[] = [];
  let withoutArticle = 0;

  for (const code of codes) {
    // Un code sous le curseur de reprise a été traité par une exécution
    // précédente (écrit, sans article ou en échec) : SPARQL ne le renvoie plus,
    // donc il ne peut pas être compté « pas d'article » ici.
    if (resumeAfter !== undefined && code <= resumeAfter) {
      report.skipped += 1;
      continue;
    }

    const article = articles.get(code);
    if (article === undefined) {
      // Une pagination coupée laisse des codes hors de `articles` : ils n'ont
      // jamais été essayés, donc ils ne sont pas « sans article ».
      if (resolved.truncated) report.nonTraitees += 1;
      else if (resolved.interrupted) report.nonTraiteesSparql += 1;
      else withoutArticle += 1;
      continue;
    }
    if (existing.has(code)) {
      report.skipped += 1;
      continue;
    }
    targets.push(article);
  }

  recordFailure(report, 'pas d’article', withoutArticle);

  const restricted = options.limit === undefined ? targets : targets.slice(0, options.limit);
  // Les entités résolues au-delà de la limite ne sont pas essayées non plus :
  // sans cette ligne, le total du rapport serait inférieur au niveau.
  report.nonTraitees += targets.length - restricted.length;
  const pending: ChroniqueRow[] = [];
  let processed = 0;

  for (const batch of chunkArray(restricted, EXTRACT_BATCH_SIZE)) {
    let extracts: Map<string, string>;
    try {
      extracts = await fetchExtracts(batch);
    } catch (error) {
      recordFailure(report, failureReason(error), batch.length);
      processed += batch.length;
      progress?.set(processed, `${processed.toLocaleString('fr-FR')} entités traitées`);
      continue;
    }

    const ready: { article: ChroniqueArticle; resume: string }[] = [];
    for (const article of batch) {
      const raw = extracts.get(article.code);
      if (raw === undefined) {
        recordFailure(report, 'pas d’extrait', 1);
        continue;
      }
      const resume = truncateChroniqueResume(raw);
      if (resume === null) {
        recordFailure(report, 'extrait trop court ou sans phrase complète', 1);
        continue;
      }
      ready.push({ article, resume });
    }

    if (ready.length > 0) {
      let claims = new Map<string, unknown>();
      try {
        claims = await fetchClaims(ready.map((row) => row.article.itemId));
      } catch (error) {
        // Les repères sont facultatifs : une panne Wikidata ne prive pas le texte.
        progress?.log(`Repères indisponibles — ${failureReason(error)}`);
      }

      for (const { article, resume } of ready) {
        pending.push({
          refType,
          refCode: article.code,
          resume,
          faits: extractChroniqueFaits(claims.get(article.itemId) ?? null),
          sourceTitre: article.title,
          sourceUrl: article.sourceUrl,
          wikidataId: article.itemId,
        });
      }
    }

    if (pending.length >= UPSERT_CHUNK_SIZE) {
      report.written += await upsertChroniques(db, pending.splice(0, pending.length));
    }

    processed += batch.length;
    progress?.set(processed, `${processed.toLocaleString('fr-FR')} entités traitées`);
  }

  if (pending.length > 0) {
    report.written += await upsertChroniques(db, pending.splice(0, pending.length));
  }

  const bounds: string[] = [];
  if (report.nonTraitees > 0) {
    bounds.push(`${report.nonTraitees.toLocaleString('fr-FR')} non traitées (limite)`);
  }
  if (report.nonTraiteesSparql > 0) {
    bounds.push(
      `${report.nonTraiteesSparql.toLocaleString('fr-FR')} non traitées (SPARQL indisponible)`,
    );
  }

  progress?.log(
    `${LEVEL_LABELS[level]} — ${report.written.toLocaleString('fr-FR')} écrites · ` +
      `${report.skipped.toLocaleString('fr-FR')} déjà présentes · ` +
      `${report.failed.toLocaleString('fr-FR')} échecs` +
      bounds.map((bound) => ` · ${bound}`).join(''),
  );
}

/**
 * Importe les chroniques des niveaux demandés. Une entité sans article, sans
 * extrait ou trop courte est comptée puis ignorée : l'échec d'une ligne ne
 * bloque ni les autres lignes, ni les autres niveaux.
 */
export async function importChroniques(
  db: Kysely<Database>,
  options: ChroniqueOptions = {},
): Promise<ChroniqueReport> {
  const startedAt = performance.now();
  const report: ChroniqueReport = {
    regions: emptyLevel(),
    departements: emptyLevel(),
    communes: emptyLevel(),
    durationMs: 0,
  };

  const levels: ChroniqueLevel[] = options.only
    ? [options.only]
    : ['regions', 'departements', 'communes'];

  for (const level of levels) {
    await importLevel(db, level, options, report[level]);
  }

  report.durationMs = performance.now() - startedAt;
  return report;
}
