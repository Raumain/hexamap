#!/usr/bin/env bun
/**
 * Tableau de bord local — Hexamap · Vague C.
 *
 * Sert une page HTML unique (CSS + JS inline) et une petite API JSON pour
 * suivre les phases de la vague C, lire leurs journaux et répondre aux
 * questions posées par les agents. Écoute uniquement sur 127.0.0.1.
 *
 * Variables d'environnement :
 *   STATE_FILE            TSV d'événements (défaut ../hexamap-vague-c-logs/state.tsv)
 *   PLAN                  plan des phases (défaut scripts/agents/vague-c/plan.tsv)
 *   QA_DIR                dossier questions (défaut ../hexamap-vague-c-logs/questions)
 *   LOGDIR                dossier des journaux (défaut ../hexamap-vague-c-logs)
 *   OPENCODE_TITLE_PREFIX préfixe des titres de sessions (défaut « Hexamap · Vague C »)
 *   OPENCODE_URL          URL du service OpenCode (sinon `opencode service status`)
 *   DASHBOARD_PORT        port d'écoute (défaut 7799)
 *
 * Format du TSV d'événements, une ligne par événement :
 *   <epoch>\t<phase>\t<step>\t<status>\t<detail>
 * status parmi queued | running | done | failed | skipped.
 */

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, relative, resolve } from 'node:path';

type PhaseStateKey = 'queued' | 'running' | 'done' | 'failed' | 'skipped';

interface RawEvent {
  at: number;
  phase: string;
  step: string;
  status: PhaseStateKey;
  detail: string;
}

interface PlanRow {
  phase: string;
  layer: number;
  slug: string;
  branch: string | null;
  migration: string | null;
  status: string;
  order: number;
}

interface PlanColumns {
  phase?: number;
  layer?: number;
  slug?: number;
  branch?: number;
  migration?: number;
  status?: number;
}

interface PhaseView {
  phase: string;
  layer: number;
  slug: string;
  branch: string | null;
  migration: string | null;
  stateKey: PhaseStateKey;
  detail: string;
  logPath: string | null;
  startedAt: number | null;
  endedAt: number | null;
  durationSeconds: number | null;
  commits: number | null;
}

interface IntegrationView {
  phase: string;
  layer: number;
  slug: string | null;
  branch: string | null;
  stateKey: PhaseStateKey;
  detail: string;
  logPath: string | null;
  startedAt: number | null;
  endedAt: number | null;
  durationSeconds: number | null;
  commits: number | null;
}

interface OpenCodeSession {
  id: string;
  title: string;
  phase: string | null;
  busy: boolean;
  outcome: string | null;
  updatedAt: string | null;
  tokens: number;
  cost: number;
  directory: string | null;
}

interface PendingQuestion {
  id: string;
  phase: string;
  question: string;
  created: string | number | null;
}

interface AnsweredQuestion extends PendingQuestion {
  answer: string;
  answeredAt: string;
}

interface DashboardState {
  generatedAt: string;
  updatedAt: string | null;
  stateFile: string;
  port: number;
  phases: PhaseView[];
  integrations: IntegrationView[];
  sessions: OpenCodeSession[];
  totals: {
    done: number;
    running: number;
    failed: number;
    queued: number;
    skipped: number;
    totalActive: number;
    cost: number;
    tokens: number;
  };
}

const ROOT = resolve(import.meta.dir, '../../..');
const STATE_FILE = resolve(ROOT, process.env.STATE_FILE ?? '../hexamap-vague-c-logs/state.tsv');
const PLAN_FILE = resolve(ROOT, process.env.PLAN ?? 'scripts/agents/vague-c/plan.tsv');
const QA_DIR = resolve(ROOT, process.env.QA_DIR ?? '../hexamap-vague-c-logs/questions');
const LOG_DIR = resolve(ROOT, process.env.LOGDIR ?? '../hexamap-vague-c-logs');
const TITLE_PREFIX = process.env.OPENCODE_TITLE_PREFIX ?? 'Hexamap · Vague C';
const OPENCODE_URL_ENV = process.env.OPENCODE_URL?.trim() ?? '';
const PORT = readPort(process.env.DASHBOARD_PORT, 7799);
const PID_FILE = resolve(LOG_DIR, 'dashboard.pid');
const MAX_LOG_CHARS = 20_000;
const MAX_BODY_BYTES = 50 * 1024;
const SESSION_CACHE_MS = 1800;
const SESSION_TIMEOUT_MS = 1500;
const SAFE_ID_RE = /^[A-Za-z0-9_-]+$/;
const KNOWN_PLAN_STATUSES: ReadonlySet<string> = new Set([
  'ready',
  'skipped',
  'skip',
  'done',
  'running',
  'failed',
  'blocked',
  'queued',
  'pending',
  'todo',
  'draft',
]);

function readPort(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 && value < 65_536 ? value : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toStateKey(raw: string): PhaseStateKey | null {
  switch (raw.trim().toLowerCase()) {
    case 'queued':
      return 'queued';
    case 'running':
      return 'running';
    case 'done':
      return 'done';
    case 'failed':
      return 'failed';
    case 'skipped':
      return 'skipped';
    default:
      return null;
  }
}

function normalizePhase(raw: string): string | null {
  const match = /^C\s*(\d{1,2})$/i.exec(raw.trim());
  const digits = match?.[1];
  if (!digits) return null;
  return `C${digits.padStart(2, '0')}`;
}

function canonicalPhase(raw: string): string | null {
  const integration = /^layer-(\d+)$/i.exec(raw.trim());
  if (integration?.[1]) return `layer-${Number(integration[1])}`;
  return normalizePhase(raw);
}

function parseDetailPairs(detail: string): Record<string, string> {
  const pairs: Record<string, string> = {};
  const re = /(?:^|\s)([A-Za-z0-9_-]+)=([^\s]+)/g;
  for (const match of detail.matchAll(re)) {
    const key = match[1];
    const value = match[2];
    if (key && value !== undefined) pairs[key] = value;
  }
  return pairs;
}

function parseNumberPair(value: string | undefined): number | null {
  if (value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function readEvents(): RawEvent[] {
  let content: string;
  try {
    content = readFileSync(STATE_FILE, 'utf8');
  } catch {
    return [];
  }
  const events: RawEvent[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split('\t');
    if (parts.length < 4) continue;
    const at = Number(parts[0] ?? '');
    const rawPhase = (parts[1] ?? '').trim();
    const phase = canonicalPhase(rawPhase) ?? rawPhase;
    const step = (parts[2] ?? '').trim();
    const status = toStateKey(parts[3] ?? '');
    if (!Number.isFinite(at) || !phase || !status) continue;
    const detail = parts.slice(4).join('\t').trim();
    events.push({ at, phase, step, status, detail });
  }
  return events;
}

function normalizePlanStatus(raw: string): string {
  const value = raw.trim().toLowerCase();
  if (value === 'skip') return 'skipped';
  return value;
}

function normalizeMigration(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (value === '-' || value === '—' || value === '–' || value === '─') return null;
  const lower = value.toLowerCase();
  if (lower === 'none' || lower === 'non' || lower === 'n/a') return null;
  return value;
}

function normalizeBranch(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (value === '-' || value === '—' || value === '–' || value === '─') return null;
  return value;
}

function parsePlanColumns(lines: string[], fieldCount: number): PlanColumns | null {
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed.startsWith('#')) continue;
    const withoutHash = trimmed.replace(/^#+/, '');
    const withoutPrefix = withoutHash.includes(':')
      ? withoutHash.slice(withoutHash.indexOf(':') + 1)
      : withoutHash;
    const normalized = withoutPrefix
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (!normalized.includes('phase')) continue;
    const tokens = normalized
      .split(/[\t;]+|\s+/)
      .map((token) => token.replace(/[^a-z]/g, ''))
      .filter(Boolean);
    if (tokens.length !== fieldCount) continue;
    const columns: PlanColumns = {};
    tokens.forEach((token, index) => {
      if (token === 'phase' && columns.phase === undefined) columns.phase = index;
      else if ((token === 'layer' || token === 'couche') && columns.layer === undefined)
        columns.layer = index;
      else if (token === 'slug' && columns.slug === undefined) columns.slug = index;
      else if ((token === 'branch' || token === 'branche') && columns.branch === undefined)
        columns.branch = index;
      else if (token === 'migration' && columns.migration === undefined) columns.migration = index;
      else if ((token === 'status' || token === 'statut') && columns.status === undefined)
        columns.status = index;
    });
    if (columns.phase !== undefined) return columns;
  }
  return null;
}

function parsePlanRow(
  rawFields: string[],
  order: number,
  columns: PlanColumns | null,
): PlanRow | null {
  const fields = rawFields.map((value) => value.trim());
  const used = new Set<number>();
  const columnIndex = (name: keyof PlanColumns): number | undefined => {
    const index = columns?.[name];
    return index !== undefined && index >= 0 && index < fields.length ? index : undefined;
  };
  let phaseIndex = columnIndex('phase') ?? -1;
  if (phaseIndex >= 0 && !normalizePhase(fields[phaseIndex] ?? '')) phaseIndex = -1;
  if (phaseIndex < 0) {
    for (let i = 0; i < fields.length; i++) {
      if (normalizePhase(fields[i] ?? '')) {
        phaseIndex = i;
        break;
      }
    }
  }
  if (phaseIndex < 0) return null;
  const phase = normalizePhase(fields[phaseIndex] ?? '');
  if (!phase) return null;
  used.add(phaseIndex);

  let layer: number | null = null;
  const layerIndex = columnIndex('layer');
  if (layerIndex !== undefined && layerIndex !== phaseIndex) {
    const parsed = Number.parseInt(fields[layerIndex] ?? '', 10);
    if (Number.isFinite(parsed) && parsed > 0) layer = parsed;
    used.add(layerIndex);
  }

  let slug = '';
  const slugIndex = columnIndex('slug');
  if (slugIndex !== undefined && slugIndex !== phaseIndex) {
    slug = fields[slugIndex] ?? '';
    used.add(slugIndex);
  }

  let branch: string | null = null;
  const branchIndex = columnIndex('branch');
  if (branchIndex !== undefined && branchIndex !== phaseIndex) {
    branch = normalizeBranch(fields[branchIndex] ?? '');
    used.add(branchIndex);
  }

  let migration: string | null = null;
  const migrationIndex = columnIndex('migration');
  if (migrationIndex !== undefined && migrationIndex !== phaseIndex) {
    migration = normalizeMigration(fields[migrationIndex] ?? '');
    used.add(migrationIndex);
  }

  let status = '';
  const statusIndex = columnIndex('status');
  if (statusIndex !== undefined && statusIndex !== phaseIndex) {
    status = normalizePlanStatus(fields[statusIndex] ?? '');
    used.add(statusIndex);
  }

  // Repli par heuristique quand l'en-tête n'est pas reconnu.
  if (branch === null) {
    for (let i = 0; i < fields.length; i++) {
      if (used.has(i)) continue;
      const candidate = normalizeBranch(fields[i] ?? '');
      if (candidate?.includes('/')) {
        branch = candidate;
        used.add(i);
        break;
      }
    }
  }

  if (!status) {
    for (let i = 0; i < fields.length; i++) {
      if (used.has(i)) continue;
      const lower = (fields[i] ?? '').trim().toLowerCase();
      if (KNOWN_PLAN_STATUSES.has(lower)) {
        status = normalizePlanStatus(lower);
        used.add(i);
        break;
      }
    }
  }

  if (layer === null) {
    const candidates: number[] = [];
    for (let i = 0; i < fields.length; i++) {
      if (used.has(i)) continue;
      const value = fields[i] ?? '';
      const match = /^(?:(?:layer|couche)[-_ ]?)?(\d{1,2})$/i.exec(value);
      if (match?.[1]) {
        const parsed = Number(match[1]);
        if (parsed > 0 && parsed < 100) {
          if (i < phaseIndex) candidates.unshift(i);
          else candidates.push(i);
        }
      }
    }
    const preferred = candidates[0];
    if (preferred !== undefined) {
      const match = /(\d{1,2})$/.exec(fields[preferred] ?? '');
      const parsed = match?.[1] ? Number(match[1]) : Number.NaN;
      if (Number.isFinite(parsed) && parsed > 0) layer = parsed;
      used.add(preferred);
    }
  }
  if (layer === null) layer = 1;

  if (migration === null) {
    for (let i = 0; i < fields.length; i++) {
      if (used.has(i)) continue;
      const value = fields[i] ?? '';
      if (/^\d{3,4}_.+/.test(value) || value === '-' || value === '—' || value === '–') {
        migration = normalizeMigration(value);
        used.add(i);
        break;
      }
    }
  }

  if (!slug) {
    for (let i = 0; i < fields.length; i++) {
      if (used.has(i)) continue;
      const value = fields[i] ?? '';
      if (!value || value === '-') continue;
      if (/^[a-z0-9][a-z0-9._-]*$/i.test(value) && !/^\d+$/.test(value)) {
        slug = value;
        used.add(i);
        break;
      }
    }
  }

  return {
    phase,
    layer,
    slug,
    branch,
    migration,
    status: status || 'ready',
    order,
  };
}

function readPlan(): PlanRow[] {
  let content: string;
  try {
    content = readFileSync(PLAN_FILE, 'utf8');
  } catch {
    return [];
  }
  const lines = content.split(/\r?\n/);
  let fieldCount = 0;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    fieldCount = rawLine.split('\t').length;
    break;
  }
  if (fieldCount === 0) return [];
  const columns = parsePlanColumns(lines, fieldCount);
  const rows: PlanRow[] = [];
  let order = 0;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const fields =
      rawLine.split('\t').length === fieldCount ? rawLine.split('\t') : trimmed.split(/\s+/);
    const row = parsePlanRow(fields, order, columns);
    order += 1;
    if (row) rows.push(row);
  }
  return rows;
}

interface EventDerived {
  stateKey: PhaseStateKey;
  detail: string;
  startedAt: number | null;
  endedAt: number | null;
  durationSeconds: number | null;
  commits: number | null;
  logPath: string | null;
  branch: string | null;
  slug: string | null;
  migration: string | null;
}

function deriveFromEvents(
  phaseKey: string,
  events: RawEvent[],
  nowSeconds: number,
): EventDerived | null {
  let lastEvent = events.at(-1);
  if (!lastEvent) return null;

  // Une reprise ré-émet `queued` pour tout le périmètre : ce signal ne doit pas
  // rétrograder une phase déjà terminée (ou en échec) tant qu'aucun `running`
  // plus récent n'a réellement relancé la session.
  if (lastEvent.status === 'queued') {
    for (let i = events.length - 2; i >= 0; i--) {
      const candidate = events[i];
      if (!candidate) continue;
      if (candidate.status !== 'queued') {
        lastEvent = candidate;
        break;
      }
    }
  }

  const lastPairs = parseDetailPairs(lastEvent.detail);

  let logRaw: string | null = null;
  let commits: number | null = null;
  let branch: string | null = null;
  let slug: string | null = null;
  let migration: string | null = null;
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (!event) continue;
    const pairs = parseDetailPairs(event.detail);
    if (logRaw === null && pairs.log) logRaw = pairs.log;
    if (commits === null) commits = parseNumberPair(pairs.commits);
    if (branch === null && pairs.branch) branch = normalizeBranch(pairs.branch);
    if (slug === null && pairs.slug) slug = pairs.slug;
    if (migration === null && pairs.migration) migration = normalizeMigration(pairs.migration);
    if (logRaw !== null && commits !== null && branch !== null && slug !== null) break;
  }

  let lastRunningAt: number | null = null;
  for (const event of events) {
    if (event.status === 'running') lastRunningAt = event.at;
  }
  const firstAt = events[0]?.at ?? null;
  const stateKey = lastEvent.status;
  const isTerminal = stateKey === 'done' || stateKey === 'failed' || stateKey === 'skipped';
  let startedAt: number | null = lastRunningAt;
  if (stateKey === 'queued') {
    startedAt = null;
  } else if (startedAt === null && isTerminal && firstAt !== null) {
    startedAt = firstAt;
  }
  const endedAt = isTerminal ? lastEvent.at : null;

  let durationSeconds = parseNumberPair(lastPairs.duration);
  if (durationSeconds === null) {
    if (endedAt !== null && startedAt !== null) {
      durationSeconds = Math.max(0, endedAt - startedAt);
    } else if (stateKey === 'running' && startedAt !== null) {
      durationSeconds = Math.max(0, Math.round(nowSeconds - startedAt));
    }
  }

  let logPath: string | null = null;
  if (logRaw) {
    logPath = resolve(ROOT, logRaw);
  } else {
    const fallback = join(LOG_DIR, `session-${phaseKey}.log`);
    logPath = existsSync(fallback) ? fallback : null;
  }

  return {
    stateKey,
    detail: lastEvent.detail,
    startedAt,
    endedAt,
    durationSeconds,
    commits,
    logPath,
    branch,
    slug,
    migration,
  };
}

function phaseNumber(phase: string): number | null {
  const match = /^C(\d{1,2})$/i.exec(phase);
  if (!match?.[1]) return null;
  return Number(match[1]);
}

function buildPhasesAndIntegrations(events: RawEvent[]): {
  phases: PhaseView[];
  integrations: IntegrationView[];
} {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const planRows = readPlan();
  const planByPhase = new Map<string, PlanRow>();
  for (const row of planRows) {
    if (!planByPhase.has(row.phase)) planByPhase.set(row.phase, row);
  }

  const eventsByPhase = new Map<string, RawEvent[]>();
  for (const event of events) {
    const list = eventsByPhase.get(event.phase);
    if (list) list.push(event);
    else eventsByPhase.set(event.phase, [event]);
  }

  const integrationKeys = new Set<string>();
  for (const key of eventsByPhase.keys()) {
    if (/^layer-\d+$/.test(key)) integrationKeys.add(key);
  }

  const phaseKeys = new Set<string>();
  for (const row of planRows) phaseKeys.add(row.phase);
  for (const key of eventsByPhase.keys()) {
    if (!/^layer-\d+$/.test(key)) phaseKeys.add(key);
  }

  const sortedPhaseKeys = Array.from(phaseKeys).sort((a, b) => {
    const numA = phaseNumber(a);
    const numB = phaseNumber(b);
    if (numA !== null && numB !== null && numA !== numB) return numA - numB;
    if (numA !== null && numB === null) return -1;
    if (numA === null && numB !== null) return 1;
    return a.localeCompare(b);
  });

  const phases: PhaseView[] = [];
  const orderRank = new Map<string, number>();
  for (const row of planRows) {
    const current = orderRank.get(row.phase);
    if (current === undefined || row.order < current) orderRank.set(row.phase, row.order);
  }
  sortedPhaseKeys.sort((a, b) => {
    const numA = phaseNumber(a);
    const numB = phaseNumber(b);
    if (numA !== null && numB !== null && numA !== numB) return numA - numB;
    const rankA = orderRank.get(a);
    const rankB = orderRank.get(b);
    if (rankA !== undefined && rankB !== undefined && rankA !== rankB) return rankA - rankB;
    return a.localeCompare(b);
  });

  for (const key of sortedPhaseKeys) {
    const plan = planByPhase.get(key);
    const phaseEvents = eventsByPhase.get(key) ?? [];
    if (phaseEvents.length === 0) {
      const planStatus = plan?.status ?? '';
      const stateKey: PhaseStateKey = planStatus === 'skipped' ? 'skipped' : 'queued';
      const fallbackLog = join(LOG_DIR, `session-${key}.log`);
      phases.push({
        phase: key,
        layer: plan?.layer ?? 1,
        slug: plan?.slug ?? '',
        branch: plan?.branch ?? null,
        migration: plan?.migration ?? null,
        stateKey,
        detail: '',
        logPath: existsSync(fallbackLog) ? fallbackLog : null,
        startedAt: null,
        endedAt: null,
        durationSeconds: null,
        commits: null,
      });
      continue;
    }

    const derived = deriveFromEvents(key, phaseEvents, nowSeconds);
    if (!derived) continue;
    phases.push({
      phase: key,
      layer: plan?.layer ?? 1,
      slug: plan?.slug || derived.slug || '',
      branch: plan?.branch ?? derived.branch,
      migration: plan?.migration ?? derived.migration,
      stateKey: derived.stateKey,
      detail: derived.detail,
      logPath: derived.logPath,
      startedAt: derived.startedAt,
      endedAt: derived.endedAt,
      durationSeconds: derived.durationSeconds,
      commits: derived.commits,
    });
  }

  const integrations: IntegrationView[] = [];
  const sortedIntegrationKeys = Array.from(integrationKeys).sort((a, b) => {
    const numA = Number(/^layer-(\d+)$/.exec(a)?.[1] ?? 0);
    const numB = Number(/^layer-(\d+)$/.exec(b)?.[1] ?? 0);
    return numA - numB || a.localeCompare(b);
  });
  for (const key of sortedIntegrationKeys) {
    const integrationEvents = eventsByPhase.get(key) ?? [];
    const derived = deriveFromEvents(key, integrationEvents, nowSeconds);
    if (!derived) continue;
    const layer = Number(/^layer-(\d+)$/.exec(key)?.[1] ?? 1);
    integrations.push({
      phase: key,
      layer,
      slug: derived.slug,
      branch: derived.branch,
      stateKey: derived.stateKey,
      detail: derived.detail,
      logPath: derived.logPath,
      startedAt: derived.startedAt,
      endedAt: derived.endedAt,
      durationSeconds: derived.durationSeconds,
      commits: derived.commits,
    });
  }

  return { phases, integrations };
}

function sumTokens(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (!isRecord(raw)) return 0;
  let total = 0;
  for (const value of Object.values(raw)) {
    if (typeof value === 'number' && Number.isFinite(value)) total += value;
  }
  return total;
}

function readOpenCodePassword(): string {
  try {
    const configPath = join(homedir(), '.config', 'opencode', 'service.json');
    const parsed: unknown = JSON.parse(readFileSync(configPath, 'utf8'));
    if (isRecord(parsed) && typeof parsed.password === 'string') return parsed.password;
  } catch {
    // configuration absente ou illisible : l'API OpenCode sera simplement ignorée
  }
  return '';
}

function resolveOpenCodeUrl(): string {
  if (OPENCODE_URL_ENV) return OPENCODE_URL_ENV;
  try {
    const result = Bun.spawnSync(['opencode', 'service', 'status'], {
      stdout: 'pipe',
      stderr: 'ignore',
    });
    if (result.exitCode !== 0) return '';
    const output = Buffer.from(result.stdout).toString('utf8');
    for (const line of output.split(/\r?\n/)) {
      const value = line.trim();
      if (/^https?:\/\//i.test(value)) return value;
    }
  } catch {
    // service indisponible : on renvoie une liste vide
  }
  return '';
}

function parseOpenCodeSession(raw: Record<string, unknown>): OpenCodeSession | null {
  const id = typeof raw.id === 'string' ? raw.id : '';
  const title = typeof raw.title === 'string' ? raw.title : '';
  if (!id || !title.startsWith(TITLE_PREFIX)) return null;

  const time = isRecord(raw.time) ? raw.time : {};
  const busyAt = typeof time.busy === 'number' && Number.isFinite(time.busy) ? time.busy : null;
  const idleAt = typeof time.idle === 'number' && Number.isFinite(time.idle) ? time.idle : null;
  const busy = busyAt !== null && (idleAt === null || busyAt > idleAt);

  const updatedRaw =
    typeof time.updated === 'number' && Number.isFinite(time.updated)
      ? time.updated
      : typeof time.created === 'number' && Number.isFinite(time.created)
        ? time.created
        : null;
  let updatedAt: string | null = null;
  if (updatedRaw !== null) {
    const date = new Date(updatedRaw);
    if (!Number.isNaN(date.getTime())) updatedAt = date.toISOString();
  }

  const location = isRecord(raw.location) ? raw.location : {};
  const directory = typeof location.directory === 'string' ? location.directory : null;
  const phaseMatch = /C\d{2}/.exec(title);
  const outcome = typeof raw.outcome === 'string' ? raw.outcome : null;
  const cost = typeof raw.cost === 'number' && Number.isFinite(raw.cost) ? raw.cost : 0;

  return {
    id,
    title,
    phase: phaseMatch?.[0] ?? null,
    busy,
    outcome,
    updatedAt,
    tokens: sumTokens(raw.tokens),
    cost,
    directory,
  };
}

let sessionCache: { at: number; items: OpenCodeSession[] } = { at: 0, items: [] };

async function getOpenCodeSessions(): Promise<OpenCodeSession[]> {
  const now = Date.now();
  if (now - sessionCache.at < SESSION_CACHE_MS) return sessionCache.items;
  try {
    const baseUrl = resolveOpenCodeUrl();
    const password = baseUrl ? readOpenCodePassword() : '';
    if (!baseUrl || !password) {
      sessionCache = { at: now, items: [] };
      return [];
    }
    const credentials = Buffer.from(`opencode:${password}`).toString('base64');
    const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/session`, {
      headers: {
        Authorization: `Basic ${credentials}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(SESSION_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload: unknown = await response.json();
    const data = isRecord(payload) && Array.isArray(payload.data) ? payload.data : [];
    const items: OpenCodeSession[] = [];
    for (const entry of data) {
      if (!isRecord(entry)) continue;
      const session = parseOpenCodeSession(entry);
      if (session) items.push(session);
    }
    items.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
    sessionCache = { at: Date.now(), items };
    return items;
  } catch {
    // API OpenCode indisponible : aucune erreur remontée, aucun spam de logs
    sessionCache = { at: Date.now(), items: [] };
    return [];
  }
}

function timestampMs(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value > 1e12 ? value : value * 1000;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return 0;
    const asNumber = Number(trimmed);
    if (Number.isFinite(asNumber)) return asNumber > 1e12 ? asNumber : asNumber * 1000;
    const parsed = Date.parse(trimmed);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function extractCreated(value: unknown): string | number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') return value;
  return null;
}

function readQuestionMeta(id: string): PendingQuestion | null {
  const pendingPath = join(QA_DIR, 'pending', `${id}.json`);
  try {
    const parsed: unknown = JSON.parse(readFileSync(pendingPath, 'utf8'));
    if (!isRecord(parsed)) return null;
    return {
      id,
      phase: typeof parsed.phase === 'string' ? parsed.phase : '',
      question: typeof parsed.question === 'string' ? parsed.question : '',
      created: extractCreated(parsed.created),
    };
  } catch {
    return null;
  }
}

function listQuestions(): { pending: PendingQuestion[]; answered: AnsweredQuestion[] } {
  const pendingDir = join(QA_DIR, 'pending');
  const answersDir = join(QA_DIR, 'answers');

  let pendingFiles: string[] = [];
  try {
    pendingFiles = readdirSync(pendingDir);
  } catch {
    pendingFiles = [];
  }

  const pending: PendingQuestion[] = [];
  for (const file of pendingFiles) {
    if (!file.endsWith('.json')) continue;
    const id = file.slice(0, -5);
    if (!SAFE_ID_RE.test(id)) continue;
    if (existsSync(join(answersDir, `${id}.txt`))) continue;
    const meta = readQuestionMeta(id);
    if (!meta) continue;
    pending.push(meta);
  }
  pending.sort(
    (a, b) => timestampMs(a.created) - timestampMs(b.created) || a.id.localeCompare(b.id),
  );

  let answerFiles: string[] = [];
  try {
    answerFiles = readdirSync(answersDir).filter((file) => file.endsWith('.txt'));
  } catch {
    answerFiles = [];
  }

  const answeredEntries: Array<AnsweredQuestion & { mtimeMs: number }> = [];
  for (const file of answerFiles) {
    const id = file.slice(0, -4);
    if (!SAFE_ID_RE.test(id)) continue;
    const answerPath = join(answersDir, file);
    let mtimeMs = 0;
    try {
      mtimeMs = statSync(answerPath).mtimeMs;
    } catch {
      continue;
    }
    let answer = '';
    try {
      answer = readFileSync(answerPath, 'utf8');
    } catch {
      continue;
    }
    const meta = readQuestionMeta(id);
    answeredEntries.push({
      id,
      phase: meta?.phase ?? '',
      question: meta?.question ?? '',
      created: meta?.created ?? null,
      answer,
      answeredAt: new Date(mtimeMs).toISOString(),
      mtimeMs,
    });
  }
  answeredEntries.sort((a, b) => b.mtimeMs - a.mtimeMs || a.id.localeCompare(b.id));
  const answered: AnsweredQuestion[] = answeredEntries.slice(0, 50).map((entry) => ({
    id: entry.id,
    phase: entry.phase,
    question: entry.question,
    created: entry.created,
    answer: entry.answer,
    answeredAt: entry.answeredAt,
  }));

  return { pending, answered };
}

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function methodNotAllowed(allowed: string[]): Response {
  return new Response(JSON.stringify({ ok: false, error: 'Méthode non autorisée' }), {
    status: 405,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      allow: allowed.join(', '),
      'cache-control': 'no-store',
    },
  });
}

async function buildState(): Promise<DashboardState> {
  const events = readEvents();
  const { phases, integrations } = buildPhasesAndIntegrations(events);
  const sessions = await getOpenCodeSessions();

  let lastAt: number | null = null;
  for (const event of events) {
    if (lastAt === null || event.at > lastAt) lastAt = event.at;
  }
  const updatedAt =
    lastAt !== null ? new Date(lastAt > 1e12 ? lastAt : lastAt * 1000).toISOString() : null;

  const totals = {
    done: 0,
    running: 0,
    failed: 0,
    queued: 0,
    skipped: 0,
    totalActive: 0,
    cost: 0,
    tokens: 0,
  };
  for (const phase of phases) {
    totals[phase.stateKey] += 1;
  }
  let cost = 0;
  let tokens = 0;
  for (const session of sessions) {
    if (session.busy) totals.totalActive += 1;
    cost += session.cost;
    tokens += session.tokens;
  }
  totals.cost = Math.round(cost * 1e6) / 1e6;
  totals.tokens = tokens;

  return {
    generatedAt: new Date().toISOString(),
    updatedAt,
    stateFile: STATE_FILE,
    port: PORT,
    phases,
    integrations,
    sessions,
    totals,
  };
}

function isPathInside(base: string, target: string): boolean {
  const rel = relative(base, target);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

function resolveLogFilePath(phaseKey: string): string | null {
  const events = readEvents();
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (!event || event.phase !== phaseKey) continue;
    const pairs = parseDetailPairs(event.detail);
    if (pairs.log) {
      const candidate = resolve(ROOT, pairs.log);
      if (isPathInside(LOG_DIR, candidate) && existsSync(candidate)) return candidate;
    }
  }
  const integrationMatch = /^layer-(\d+)$/.exec(phaseKey);
  const fallback = integrationMatch?.[1]
    ? join(LOG_DIR, `integration-layer-${integrationMatch[1]}.log`)
    : join(LOG_DIR, `session-${phaseKey}.log`);
  if (isPathInside(LOG_DIR, fallback) && existsSync(fallback)) return fallback;
  return null;
}

function guardRequest(request: Request, port: number): Response | null {
  const host = (request.headers.get('host') ?? '').trim().toLowerCase();
  const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  if (!allowedHosts.has(host)) {
    return jsonResponse({ ok: false, error: 'Hôte non autorisé' }, 403);
  }
  const origin = request.headers.get('origin');
  if (origin) {
    const allowedOrigins = new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`]);
    if (!allowedOrigins.has(origin.trim().toLowerCase())) {
      return jsonResponse({ ok: false, error: 'Origine non autorisée' }, 403);
    }
  }
  if (request.method.toUpperCase() === 'POST') {
    const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
    if (!contentType.startsWith('application/json')) {
      return jsonResponse({ ok: false, error: 'Content-Type application/json requis' }, 415);
    }
  }
  return null;
}

function handleLog(url: URL): Response {
  const raw = (url.searchParams.get('phase') ?? '').trim();
  if (!raw) return jsonResponse({ ok: false, error: 'Paramètre phase manquant' }, 400);
  const phaseKey = canonicalPhase(raw);
  if (!phaseKey) return jsonResponse({ ok: false, error: 'Phase invalide' }, 400);
  const logPath = resolveLogFilePath(phaseKey);
  if (!logPath) return jsonResponse({ ok: false, error: 'Journal introuvable' }, 404);
  let content: string;
  try {
    content = readFileSync(logPath, 'utf8');
  } catch {
    return jsonResponse({ ok: false, error: 'Journal introuvable' }, 404);
  }
  const text = content.length > MAX_LOG_CHARS ? content.slice(-MAX_LOG_CHARS) : content;
  return new Response(text, {
    status: 200,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

async function handleAnswer(request: Request, rawId: string): Promise<Response> {
  let id: string;
  try {
    id = decodeURIComponent(rawId);
  } catch {
    return jsonResponse({ ok: false, error: 'Identifiant invalide' }, 400);
  }
  if (!SAFE_ID_RE.test(id)) {
    return jsonResponse({ ok: false, error: 'Identifiant invalide' }, 400);
  }

  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader !== null) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
      return jsonResponse({ ok: false, error: 'Réponse trop longue' }, 400);
    }
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return jsonResponse({ ok: false, error: 'Corps invalide' }, 400);
  }
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
    return jsonResponse({ ok: false, error: 'Réponse trop longue' }, 400);
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ ok: false, error: 'Corps JSON invalide' }, 400);
  }
  const answerRaw =
    isRecord(parsedBody) && typeof parsedBody.answer === 'string' ? parsedBody.answer : '';
  const answer = answerRaw.trim();
  if (!answer) return jsonResponse({ ok: false, error: 'Réponse vide' }, 400);

  const pendingDir = join(QA_DIR, 'pending');
  const answersDir = join(QA_DIR, 'answers');
  if (!existsSync(join(pendingDir, `${id}.json`))) {
    return jsonResponse({ ok: false, error: 'Question inconnue' }, 404);
  }
  const answerPath = join(answersDir, `${id}.txt`);
  if (existsSync(answerPath)) {
    return jsonResponse({ ok: false, error: 'Question déjà répondue' }, 409);
  }

  const tmpPath = join(answersDir, `.${id}.${process.pid}.${Date.now()}.tmp`);
  try {
    mkdirSync(answersDir, { recursive: true });
    writeFileSync(tmpPath, answer, 'utf8');
    renameSync(tmpPath, answerPath);
  } catch {
    try {
      if (existsSync(tmpPath)) unlinkSync(tmpPath);
    } catch {
      // nettoyage best-effort
    }
    return jsonResponse({ ok: false, error: 'Écriture impossible' }, 500);
  }

  return jsonResponse({ ok: true }, 200);
}

async function route(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const method = request.method.toUpperCase();

  if (pathname === '/') {
    if (method !== 'GET') return methodNotAllowed(['GET']);
    return new Response(HTML_PAGE, {
      status: 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
      },
    });
  }
  if (pathname === '/api/state') {
    if (method !== 'GET') return methodNotAllowed(['GET']);
    return jsonResponse(await buildState(), 200);
  }
  if (pathname === '/api/log') {
    if (method !== 'GET') return methodNotAllowed(['GET']);
    return handleLog(url);
  }
  if (pathname === '/api/questions') {
    if (method !== 'GET') return methodNotAllowed(['GET']);
    return jsonResponse(listQuestions(), 200);
  }
  const answerMatch = /^\/api\/questions\/([^/]+)\/answer$/.exec(pathname);
  if (answerMatch) {
    if (method !== 'POST') return methodNotAllowed(['POST']);
    return handleAnswer(request, answerMatch[1] ?? '');
  }
  return jsonResponse({ ok: false, error: 'Introuvable' }, 404);
}

const HTML_PAGE = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Hexamap · Vague C — suivi des sessions</title>
<style>
  :root {
    --bg: #0c1210;
    --panel: #121b17;
    --panel-2: #16221d;
    --parchment: #efe7d7;
    --muted: #b4bfb8;
    --brass: #8a6a2f;
    --brass-light: #d3ad63;
    --border: rgba(239, 231, 215, 0.16);
    --ok: #7fc99a;
    --err: #f08d7d;
    --warn: #e3b65a;
    --queued: #aab7af;
    --focus: #f0cf8a;
  }
  * { box-sizing: border-box; }
  html { background: var(--bg); }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--parchment);
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    line-height: 1.5;
    font-size: 16px;
  }
  h1, h2, h3 { font-family: Georgia, "Times New Roman", serif; line-height: 1.25; }
  code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.86em;
    overflow-wrap: anywhere;
  }
  .sr-only {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
  }
  .skip {
    position: absolute; left: -9999px; top: 0; z-index: 20;
    background: var(--brass); color: #fff; padding: 0.5rem 0.9rem;
  }
  .skip:focus { left: 0.5rem; top: 0.5rem; }
  :focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  .wrap { max-width: 1180px; margin: 0 auto; padding: 0.85rem 1rem 2.5rem; }
  .top {
    display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between;
    gap: 0.35rem 1.5rem; padding-bottom: 0.6rem; border-bottom: 1px solid var(--border);
  }
  .eyebrow {
    margin: 0; color: var(--brass-light); text-transform: uppercase;
    letter-spacing: 0.12em; font-size: 0.72rem; font-weight: 700;
  }
  h1 { margin: 0.1rem 0 0; font-size: clamp(1.25rem, 2.6vw, 1.7rem); }
  .live { display: flex; flex-wrap: wrap; gap: 0.25rem 0.9rem; color: var(--muted); font-size: 0.86rem; }
  .live-item { display: inline-flex; align-items: center; gap: 0.35rem; }
  .dot {
    width: 0.65rem; height: 0.65rem; border-radius: 50%;
    background: var(--queued); display: inline-block; flex: none;
  }
  .dot.online { background: var(--ok); }
  .dot.offline { background: var(--err); }
  .offline-banner {
    margin-top: 0.6rem; padding: 0.55rem 0.8rem; border-radius: 0.4rem;
    border: 1px solid rgba(240, 141, 125, 0.5); background: rgba(240, 141, 125, 0.12);
    color: var(--parchment); font-size: 0.9rem;
  }
  .panel {
    background: var(--panel); border: 1px solid var(--border); border-radius: 0.65rem;
    padding: 0.85rem 0.95rem; margin-top: 0.75rem;
  }
  .summary {
    display: grid; grid-template-columns: minmax(180px, 1.1fr) minmax(0, 2fr); gap: 0.75rem 1.25rem;
    align-items: center;
  }
  .progress-head { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.86rem; color: var(--muted); }
  .progress {
    height: 0.6rem; margin-top: 0.35rem; border-radius: 999px;
    background: rgba(239, 231, 215, 0.12); overflow: hidden;
  }
  .progress-fill { height: 100%; width: 0; background: var(--brass-light); border-radius: 999px; transition: width 0.3s ease; }
  .counters { display: flex; flex-wrap: wrap; gap: 0.4rem 1rem; }
  .counter { display: flex; align-items: baseline; gap: 0.35rem; }
  .counter-val { font-weight: 700; font-size: 1.15rem; font-variant-numeric: tabular-nums; }
  .counter-label { color: var(--muted); font-size: 0.82rem; }
  .session-cost { grid-column: 1 / -1; margin: 0; color: var(--muted); font-size: 0.84rem; }
  .panel-head { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
  .panel-head h2, .layer-title, .integration-title { margin: 0; }
  .panel-head h2 { font-size: 1.1rem; color: var(--brass-light); }
  .count-pill {
    min-width: 1.7rem; text-align: center; padding: 0.1rem 0.5rem; border-radius: 999px;
    background: var(--brass); color: #fff; font-weight: 700; font-size: 0.85rem;
  }
  .questions { border-color: rgba(211, 173, 99, 0.55); }
  .status-live { margin: 0.25rem 0 0; min-height: 1.1rem; font-size: 0.85rem; color: var(--ok); }
  .questions-list { display: grid; gap: 0.65rem; margin-top: 0.45rem; }
  .q-card {
    background: var(--panel-2); border: 1px solid var(--border); border-radius: 0.5rem;
    padding: 0.7rem 0.8rem;
  }
  .q-head { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.6rem; }
  .phase-badge {
    display: inline-block; padding: 0.08rem 0.45rem; border-radius: 0.3rem;
    background: var(--brass); color: #fff; font-weight: 700; font-size: 0.78rem;
    letter-spacing: 0.03em; white-space: nowrap;
  }
  .q-time { color: var(--muted); font-size: 0.78rem; }
  .q-text {
    margin: 0.45rem 0 0.55rem; white-space: pre-wrap; overflow-wrap: anywhere;
    font-size: 0.96rem;
  }
  .q-form { display: grid; gap: 0.4rem; }
  .q-label { font-size: 0.82rem; color: var(--muted); }
  .q-input {
    width: 100%; min-height: 4.2rem; resize: vertical; padding: 0.55rem 0.65rem;
    border-radius: 0.4rem; border: 1px solid rgba(239, 231, 215, 0.3);
    background: #0a100e; color: var(--parchment); font: inherit;
  }
  .q-actions { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
  .q-feedback { margin: 0; min-height: 1.1rem; font-size: 0.84rem; }
  .q-feedback.error { color: var(--err); }
  .q-feedback.ok { color: var(--ok); }
  .btn-primary, .btn-secondary {
    cursor: pointer; border-radius: 0.4rem; font: inherit; font-size: 0.86rem;
    font-weight: 600; padding: 0.42rem 0.8rem; transition: background-color 0.15s ease, border-color 0.15s ease;
  }
  .btn-primary { border: 1px solid var(--brass-light); background: var(--brass); color: #fff; }
  .btn-primary:hover:not(:disabled) { background: #a37d38; }
  .btn-secondary { border: 1px solid var(--border); background: transparent; color: var(--parchment); }
  .btn-secondary:hover { border-color: var(--brass-light); background: rgba(211, 173, 99, 0.1); }
  .btn-primary:disabled, .btn-secondary:disabled { opacity: 0.55; cursor: not-allowed; }
  .empty { margin: 0.5rem 0 0; color: var(--muted); font-size: 0.9rem; }
  .empty-state { padding: 0.75rem 0.95rem; border: 1px dashed var(--border); border-radius: 0.55rem; margin-top: 0.75rem; }
  .layer { margin-top: 1.1rem; }
  .layer-title { font-size: 1.15rem; color: var(--brass-light); padding-bottom: 0.3rem; border-bottom: 1px solid var(--border); }
  .layer-grid {
    display: grid; gap: 0.7rem; margin-top: 0.65rem;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 310px), 1fr));
  }
  .layer-integration { margin-top: 0.85rem; padding-top: 0.6rem; border-top: 1px dashed var(--border); }
  .integration-title { font-size: 1rem; color: var(--parchment); }
  .card {
    background: var(--panel); border: 1px solid var(--border); border-radius: 0.55rem;
    padding: 0.7rem 0.75rem; display: flex; flex-direction: column; gap: 0.4rem;
    min-width: 0;
  }
  .card[data-state="running"] { border-color: rgba(211, 173, 99, 0.6); }
  .card[data-state="failed"] { border-color: rgba(240, 141, 125, 0.55); }
  .card-head { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
  .card-title { margin: 0; font-size: 1rem; flex: 1 1 7rem; min-width: 0; overflow-wrap: anywhere; }
  .status-badge {
    padding: 0.08rem 0.45rem; border-radius: 999px; font-size: 0.74rem; font-weight: 700;
    border: 1px solid currentColor; white-space: nowrap;
  }
  .status-queued { color: var(--queued); }
  .status-running { color: var(--warn); }
  .status-done { color: var(--ok); }
  .status-failed { color: var(--err); }
  .status-skipped { color: var(--muted); }
  .card-branch { margin: 0; font-size: 0.82rem; color: var(--muted); overflow-wrap: anywhere; }
  .branch-code { color: var(--parchment); }
  .card-meta { display: flex; flex-wrap: wrap; gap: 0.2rem 0.9rem; font-size: 0.82rem; color: var(--muted); }
  .meta-label { color: var(--muted); }
  .card-meta strong { color: var(--parchment); font-weight: 600; }
  .session-line { font-size: 0.8rem; color: var(--muted); overflow-wrap: anywhere; }
  .session-busy { color: var(--warn); font-weight: 600; }
  .session-idle { color: var(--muted); }
  .card-detail {
    margin: 0; font-size: 0.78rem; color: var(--muted); white-space: pre-wrap;
    overflow-wrap: anywhere; max-height: 6.5rem; overflow: auto;
  }
  .log-actions { margin-top: auto; }
  .log-wrap { margin-top: 0.2rem; }
  .log-pre {
    margin: 0; padding: 0.55rem 0.6rem; border-radius: 0.4rem; background: #080d0b;
    border: 1px solid var(--border); color: var(--parchment); font-size: 0.76rem;
    white-space: pre-wrap; word-break: break-word; max-height: 22rem; overflow: auto;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  .history summary { cursor: pointer; font-family: Georgia, "Times New Roman", serif; font-size: 1.05rem; color: var(--brass-light); }
  .history summary:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }
  .history-list { display: grid; gap: 0.6rem; margin-top: 0.65rem; }
  .history-item { background: var(--panel-2); border: 1px solid var(--border); border-radius: 0.45rem; padding: 0.6rem 0.7rem; }
  .history-question { margin: 0.4rem 0 0.25rem; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 0.9rem; }
  .history-answer {
    margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 0.9rem;
    color: var(--parchment); border-left: 2px solid var(--brass-light); padding-left: 0.55rem;
  }
  @media (max-width: 680px) {
    .wrap { padding: 0.65rem 0.65rem 2rem; }
    .summary { grid-template-columns: 1fr; }
    .counter-val { font-size: 1.05rem; }
    .top { padding-bottom: 0.5rem; }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
      scroll-behavior: auto !important;
    }
  }
</style>
</head>
<body>
<a class="skip" href="#questions">Aller aux questions en attente</a>
<div class="wrap">
  <header class="top">
    <div class="brand">
      <p class="eyebrow">Hexamap</p>
      <h1>Hexamap · Vague C — suivi des sessions</h1>
    </div>
    <div class="live" aria-live="polite">
      <span class="live-item"><span id="conn-dot" class="dot" aria-hidden="true"></span><span id="conn-label">Connexion…</span></span>
      <span class="live-item" id="last-event">Dernier événement : —</span>
      <span class="live-item">Port <strong id="port-label">7799</strong></span>
    </div>
  </header>
  <div id="offline-banner" class="offline-banner" role="alert" hidden>Serveur hors ligne — les données affichées peuvent être anciennes.</div>

  <section class="panel summary" aria-labelledby="summary-title">
    <h2 id="summary-title" class="sr-only">Synthèse</h2>
    <div class="progress-block">
      <div class="progress-head"><span id="progress-label">Progression globale</span><span id="progress-pct">0 %</span></div>
      <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-labelledby="progress-label" id="progressbar"><div class="progress-fill" id="progress-fill"></div></div>
    </div>
    <div class="counters">
      <div class="counter"><span class="counter-val" id="count-done">0</span><span class="counter-label">Terminées</span></div>
      <div class="counter"><span class="counter-val" id="count-running">0</span><span class="counter-label">En cours</span></div>
      <div class="counter"><span class="counter-val" id="count-failed">0</span><span class="counter-label">En échec</span></div>
      <div class="counter"><span class="counter-val" id="count-queued">0</span><span class="counter-label">En attente</span></div>
      <div class="counter"><span class="counter-val" id="count-skipped">0</span><span class="counter-label">Ignorées</span></div>
    </div>
    <p id="session-cost" class="session-cost">Aucune session OpenCode suivie.</p>
  </section>

  <section id="questions" class="panel questions" aria-labelledby="questions-title" tabindex="-1">
    <div class="panel-head">
      <h2 id="questions-title">Questions en attente</h2>
      <span id="questions-count" class="count-pill" aria-label="Nombre de questions en attente">0</span>
    </div>
    <p id="questions-status" class="status-live" role="status" aria-live="polite"></p>
    <div id="questions-list" class="questions-list"></div>
    <p id="questions-empty" class="empty">Aucune question en attente.</p>
  </section>

  <p id="empty-state" class="empty empty-state" hidden>Aucun événement pour le moment.</p>
  <div id="layers" hidden></div>

  <details class="panel history" id="history">
    <summary>Historique des questions répondues (<span id="history-count">0</span>)</summary>
    <div id="history-list" class="history-list"></div>
  </details>
</div>
<script>
(function () {
  'use strict';

  var STATUS_LABELS = {
    queued: 'En attente',
    running: 'En cours',
    done: 'Terminé',
    failed: 'Échec',
    skipped: 'Ignorée'
  };

  var state = null;
  var pendingList = [];
  var answeredList = [];
  var historySignature = '';
  var questionNodes = new Map();
  var phaseCards = new Map();
  var layerSections = new Map();
  var logs = {};
  var inFlight = {};
  var timer = null;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function setText(node, text) {
    if (!node) return;
    var value = text === undefined || text === null ? '' : String(text);
    if (node.textContent !== value) node.textContent = value;
  }

  function clearChildren(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function parseDateMs(value) {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value === 'number' && isFinite(value)) {
      return value > 1e12 ? value : value * 1000;
    }
    var s = String(value).trim();
    if (/^[0-9]+(\\.[0-9]+)?$/.test(s)) {
      var n = Number(s);
      return n > 1e12 ? n : n * 1000;
    }
    var parsed = Date.parse(s);
    return isNaN(parsed) ? null : parsed;
  }

  function formatDateTime(value) {
    var ms = parseDateMs(value);
    if (ms === null) return value === null || value === undefined ? '—' : String(value);
    try {
      return new Date(ms).toLocaleString('fr-FR', {
        day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
      });
    } catch (e) {
      return new Date(ms).toISOString();
    }
  }

  function formatDuration(sec) {
    if (sec === null || sec === undefined) return '—';
    var num = Number(sec);
    if (!isFinite(num)) return '—';
    var s = Math.max(0, Math.round(num));
    if (s < 60) return s + ' s';
    var m = Math.floor(s / 60);
    var r = s % 60;
    if (m < 60) return m + ' min ' + r + ' s';
    var h = Math.floor(m / 60);
    m = m % 60;
    return h + ' h ' + m + ' min';
  }

  function formatCost(value) {
    var num = Number(value);
    if (!isFinite(num)) return '—';
    return num.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $';
  }

  function formatNumber(value) {
    var num = Number(value);
    if (!isFinite(num)) return '0';
    return num.toLocaleString('fr-FR');
  }

  function stateLabel(key) {
    return STATUS_LABELS[key] || 'En attente';
  }

  function stateKeyOf(item) {
    return item && STATUS_LABELS[item.stateKey] ? item.stateKey : 'queued';
  }

  function setOnline(online) {
    var dot = document.getElementById('conn-dot');
    var label = document.getElementById('conn-label');
    var banner = document.getElementById('offline-banner');
    if (dot) dot.className = 'dot ' + (online ? 'online' : 'offline');
    setText(label, online ? 'En ligne' : 'Hors ligne');
    if (banner) banner.hidden = online;
  }

  function setQuestionsStatus(message) {
    setText(document.getElementById('questions-status'), message || '');
  }

  /* ----------------------------- Questions ----------------------------- */

  function buildQuestionCard(question) {
    var id = String(question.id);
    var card = el('article', 'q-card');
    card.setAttribute('data-id', id);

    var head = el('div', 'q-head');
    var badge = el('span', 'phase-badge');
    var time = el('time', 'q-time');
    head.appendChild(badge);
    head.appendChild(time);

    var text = el('p', 'q-text');
    var form = el('form', 'q-form');
    form.noValidate = true;

    var label = el('label', 'q-label');
    label.htmlFor = 'answer-' + id;
    var textarea = el('textarea', 'q-input');
    textarea.id = 'answer-' + id;
    textarea.name = 'answer';
    textarea.rows = 3;
    textarea.placeholder = 'Écrire la réponse…';
    textarea.setAttribute('aria-describedby', 'q-feedback-' + id);

    var actions = el('div', 'q-actions');
    var button = el('button', 'btn-primary', 'Envoyer la réponse');
    button.type = 'submit';
    actions.appendChild(button);

    var feedback = el('p', 'q-feedback');
    feedback.id = 'q-feedback-' + id;

    form.appendChild(label);
    form.appendChild(textarea);
    form.appendChild(actions);
    form.appendChild(feedback);

    card.appendChild(head);
    card.appendChild(text);
    card.appendChild(form);

    var node = {
      id: id,
      phase: '',
      card: card,
      badge: badge,
      time: time,
      text: text,
      label: label,
      textarea: textarea,
      form: form,
      button: button,
      feedback: feedback,
      question: null
    };
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      submitAnswer(node);
    });
    updateQuestionCard(node, question);
    return node;
  }

  function updateQuestionCard(node, question) {
    node.question = question;
    node.phase = question.phase || '';
    setText(node.badge, question.phase || 'Question');
    var timeNode = node.time;
    setText(timeNode, formatDateTime(question.created));
    var ms = parseDateMs(question.created);
    if (ms !== null) {
      try { timeNode.setAttribute('datetime', new Date(ms).toISOString()); } catch (e) {}
    } else {
      timeNode.removeAttribute('datetime');
    }
    setText(node.text, question.question || '');
    setText(node.label, 'Réponse' + (question.phase ? ' à la question ' + question.phase : ''));
  }

  function updateQuestionsMeta() {
    var count = document.getElementById('questions-count');
    var empty = document.getElementById('questions-empty');
    var countValue = pendingList.length;
    setText(count, String(countValue));
    if (empty) empty.hidden = countValue > 0;
  }

  function reconcileChildren(container, desired) {
    var wanted = new Set(desired);
    Array.prototype.slice.call(container.children).forEach(function (child) {
      if (!wanted.has(child)) container.removeChild(child);
    });
    var cursor = container.firstElementChild;
    desired.forEach(function (node) {
      if (node !== cursor) {
        container.insertBefore(node, cursor);
      } else {
        cursor = cursor.nextElementSibling;
      }
    });
  }

  function renderPending(list) {
    var container = document.getElementById('questions-list');
    if (!container) return;
    var active = document.activeElement;
    var hasSelection = active && container.contains(active) &&
      (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT');
    var selectionStart = hasSelection ? active.selectionStart : null;
    var selectionEnd = hasSelection ? active.selectionEnd : null;
    var desired = [];
    var seen = {};
    list.forEach(function (question) {
      var id = String(question.id);
      if (seen[id]) return;
      seen[id] = true;
      var node = questionNodes.get(id);
      if (!node) {
        node = buildQuestionCard(question);
        questionNodes.set(id, node);
      } else {
        updateQuestionCard(node, question);
      }
      desired.push(node.card);
    });
    Array.from(questionNodes.keys()).forEach(function (id) {
      if (!seen[id]) {
        var node = questionNodes.get(id);
        if (node) node.card.remove();
        questionNodes.delete(id);
      }
    });
    reconcileChildren(container, desired);
    if (hasSelection && active && active.isConnected && document.activeElement !== active) {
      active.focus();
      try { active.setSelectionRange(selectionStart, selectionEnd); } catch (e) {}
    }
    updateQuestionsMeta();
  }

  function showFeedback(node, message, isError) {
    setText(node.feedback, message || '');
    node.feedback.className = 'q-feedback' + (isError ? ' error' : message ? ' ok' : '');
  }

  async function submitAnswer(node) {
    var id = node.id;
    if (inFlight[id]) return;
    var value = node.textarea.value;
    if (!value.trim()) {
      showFeedback(node, 'La réponse ne peut pas être vide.', true);
      node.textarea.focus();
      return;
    }

    inFlight[id] = true;
    node.button.disabled = true;
    var previousLabel = node.button.textContent;
    setText(node.button, 'Envoi…');
    node.card.setAttribute('aria-busy', 'true');
    showFeedback(node, '', false);

    try {
      var response = await fetch('/api/questions/' + encodeURIComponent(id) + '/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answer: value })
      });
      if (response.ok) {
        var phase = node.phase;
        node.card.remove();
        questionNodes.delete(id);
        pendingList = pendingList.filter(function (item) {
          return String(item.id) !== id;
        });
        updateQuestionsMeta();
        setQuestionsStatus('Réponse envoyée' + (phase ? ' pour ' + phase : '') + '.');
        await fetchQuestions();
      } else {
        var message = 'Erreur ' + response.status;
        try {
          var data = await response.json();
          if (data && typeof data.error === 'string') message = data.error;
        } catch (parseError) {}
        showFeedback(node, message, true);
        node.button.disabled = false;
        setText(node.button, previousLabel);
        node.card.removeAttribute('aria-busy');
        node.textarea.focus();
      }
    } catch (error) {
      showFeedback(node, 'Serveur injoignable. Réessayez.', true);
      node.button.disabled = false;
      setText(node.button, previousLabel);
      node.card.removeAttribute('aria-busy');
      node.textarea.focus();
    } finally {
      delete inFlight[id];
    }
  }

  function renderHistory(list) {
    var signature = JSON.stringify(list);
    if (signature === historySignature) return;
    historySignature = signature;
    var container = document.getElementById('history-list');
    var count = document.getElementById('history-count');
    setText(count, String(list.length));
    if (!container) return;
    clearChildren(container);
    if (!list.length) {
      container.appendChild(el('p', 'empty', 'Aucune question répondue pour le moment.'));
      return;
    }
    list.forEach(function (item) {
      var article = el('article', 'history-item');
      var head = el('div', 'q-head');
      if (item.phase) head.appendChild(el('span', 'phase-badge', item.phase));
      head.appendChild(el('time', 'q-time', formatDateTime(item.answeredAt)));
      if (item.created !== null && item.created !== undefined && item.created !== '') {
        head.appendChild(el('span', 'q-time', 'posée le ' + formatDateTime(item.created)));
      }
      article.appendChild(head);
      var question = el('p', 'history-question');
      question.textContent = item.question || '';
      article.appendChild(question);
      var answer = el('p', 'history-answer');
      answer.textContent = item.answer || '';
      article.appendChild(answer);
      container.appendChild(article);
    });
  }

  async function fetchQuestions() {
    try {
      var response = await fetch('/api/questions', { cache: 'no-store' });
      if (!response.ok) return false;
      var data = await response.json();
      pendingList = Array.isArray(data.pending) ? data.pending : [];
      answeredList = Array.isArray(data.answered) ? data.answered : [];
      renderPending(pendingList);
      renderHistory(answeredList);
      return true;
    } catch (error) {
      return false;
    }
  }

  /* -------------------------- Cartes et couches ------------------------- */

  function createCard(key) {
    var article = el('article', 'card');
    article.setAttribute('data-key', key);
    var head = el('div', 'card-head');
    var badge = el('span', 'phase-badge');
    var title = el('h3', 'card-title');
    var status = el('span', 'status-badge');
    head.appendChild(badge);
    head.appendChild(title);
    head.appendChild(status);

    var branchRow = el('p', 'card-branch');
    branchRow.appendChild(el('span', 'meta-label', 'Branche'));
    branchRow.appendChild(document.createTextNode(' '));
    var branchCode = el('code', 'branch-code');
    branchRow.appendChild(branchCode);

    var metaRow = el('div', 'card-meta');
    var durationWrap = el('span', 'meta-item');
    durationWrap.appendChild(el('span', 'meta-label', 'Durée'));
    durationWrap.appendChild(document.createTextNode(' '));
    var durationVal = el('strong');
    durationWrap.appendChild(durationVal);
    var commitsWrap = el('span', 'meta-item');
    commitsWrap.appendChild(el('span', 'meta-label', 'Commits'));
    commitsWrap.appendChild(document.createTextNode(' '));
    var commitsVal = el('strong');
    commitsWrap.appendChild(commitsVal);
    metaRow.appendChild(durationWrap);
    metaRow.appendChild(commitsWrap);

    var sessionLine = el('div', 'session-line');
    var detailEl = el('p', 'card-detail');
    detailEl.hidden = true;

    var actions = el('div', 'log-actions');
    var logBtn = el('button', 'btn-secondary', 'Voir le journal');
    logBtn.type = 'button';
    logBtn.setAttribute('aria-expanded', 'false');
    var logId = 'log-' + key;
    logBtn.setAttribute('aria-controls', logId);
    logBtn.setAttribute('aria-label', 'Voir le journal de ' + key);
    logBtn.addEventListener('click', function () {
      toggleLog(key);
    });
    actions.appendChild(logBtn);

    var logWrap = el('div', 'log-wrap');
    logWrap.hidden = true;
    var logPre = el('pre', 'log-pre');
    logPre.id = logId;
    logPre.tabIndex = 0;
    logWrap.appendChild(logPre);

    article.appendChild(head);
    article.appendChild(branchRow);
    article.appendChild(metaRow);
    article.appendChild(sessionLine);
    article.appendChild(detailEl);
    article.appendChild(actions);
    article.appendChild(logWrap);

    var refs = {
      el: article,
      badge: badge,
      title: title,
      status: status,
      branchRow: branchRow,
      branchCode: branchCode,
      duration: durationVal,
      commits: commitsVal,
      session: sessionLine,
      detail: detailEl,
      logBtn: logBtn,
      logWrap: logWrap,
      logPre: logPre,
      key: key
    };
    phaseCards.set(key, refs);
    if (logs[key]) syncLogUI(key);
    return refs;
  }

  function renderSessionLine(container, sessions) {
    clearChildren(container);
    if (!sessions || sessions.length === 0) {
      container.appendChild(el('span', 'muted', 'Aucune session OpenCode associée.'));
      return;
    }
    sessions.forEach(function (session, index) {
      if (index > 0) container.appendChild(document.createTextNode(' · '));
      var parts = [];
      parts.push(session.busy ? 'Session active' : 'Session inactive');
      if (session.outcome) parts.push('résultat : ' + session.outcome);
      if (typeof session.cost === 'number') parts.push('coût ' + formatCost(session.cost));
      if (typeof session.tokens === 'number') parts.push(formatNumber(session.tokens) + ' tokens');
      var span = el('span', session.busy ? 'session-busy' : 'session-idle', parts.join(' · '));
      if (session.title) span.title = session.title;
      container.appendChild(span);
    });
  }

  function updateCard(refs, item, options) {
    var key = stateKeyOf(item);
    setText(refs.badge, options.badge);
    setText(refs.title, options.title);
    setText(refs.status, stateLabel(key));
    refs.status.className = 'status-badge status-' + key;
    setText(refs.branchCode, item.branch || '—');
    setText(refs.duration, formatDuration(item.durationSeconds));
    setText(refs.commits, item.commits === null || item.commits === undefined ? '—' : String(item.commits));
    var detailText = item.detail || '';
    setText(refs.detail, detailText);
    refs.detail.hidden = !detailText;
    refs.el.setAttribute('data-state', key);
    renderSessionLine(refs.session, options.sessions || []);
    syncLogUI(refs.key);
  }

  function layerTitle(layer) {
    if (layer === 1) return 'Couche 1 — parallèle';
    if (layer === 2) return 'Couche 2 — après intégration';
    return 'Couche ' + layer;
  }

  function ensureLayer(layer) {
    var key = String(layer);
    var existing = layerSections.get(key);
    if (existing) return existing;
    var section = el('section', 'layer');
    section.setAttribute('data-layer', key);
    var title = el('h2', 'layer-title', layerTitle(layer));
    title.id = 'layer-' + key + '-title';
    section.setAttribute('aria-labelledby', title.id);
    var grid = el('div', 'layer-grid');
    grid.id = 'layer-' + key + '-grid';
    var intWrap = el('div', 'layer-integration');
    intWrap.hidden = true;
    var intTitle = el('h3', 'integration-title', 'Intégration couche ' + layer);
    var intGrid = el('div', 'layer-grid');
    intWrap.appendChild(intTitle);
    intWrap.appendChild(intGrid);
    section.appendChild(title);
    section.appendChild(grid);
    section.appendChild(intWrap);
    var container = document.getElementById('layers');
    if (container) container.appendChild(section);
    var refs = {
      section: section,
      title: title,
      grid: grid,
      intWrap: intWrap,
      intTitle: intTitle,
      intGrid: intGrid
    };
    layerSections.set(key, refs);
    return refs;
  }

  function renderLayers(data) {
    var container = document.getElementById('layers');
    if (!container) return;
    var phases = Array.isArray(data.phases) ? data.phases : [];
    var integrations = Array.isArray(data.integrations) ? data.integrations : [];
    var sessions = Array.isArray(data.sessions) ? data.sessions : [];

    var byPhase = {};
    sessions.forEach(function (session) {
      if (!session || !session.phase) return;
      if (!byPhase[session.phase]) byPhase[session.phase] = [];
      byPhase[session.phase].push(session);
    });

    var groups = {};
    function addToGroup(layer, kind, item) {
      var num = Number(layer) || 1;
      if (!groups[num]) groups[num] = { phases: [], integrations: [] };
      groups[num][kind].push(item);
    }
    phases.forEach(function (phase) { addToGroup(phase.layer, 'phases', phase); });
    integrations.forEach(function (integration) { addToGroup(integration.layer, 'integrations', integration); });

    var layerNumbers = Object.keys(groups).map(Number).sort(function (a, b) { return a - b; });
    layerNumbers.forEach(function (num) { ensureLayer(num); });

    var desiredKeys = {};
    layerNumbers.forEach(function (num) {
      var refs = ensureLayer(num);
      var group = groups[num];
      var phaseElements = [];
      group.phases.forEach(function (phase) {
        var key = String(phase.phase);
        desiredKeys[key] = true;
        var card = phaseCards.get(key) || createCard(key);
        updateCard(card, phase, {
          badge: phase.phase,
          title: phase.slug || phase.phase,
          sessions: byPhase[phase.phase] || []
        });
        phaseElements.push(card.el);
      });
      reconcileChildren(refs.grid, phaseElements);

      var intElements = [];
      group.integrations.forEach(function (integration) {
        var key = String(integration.phase);
        desiredKeys[key] = true;
        var card = phaseCards.get(key) || createCard(key);
        updateCard(card, integration, {
          badge: 'Couche ' + integration.layer,
          title: 'Intégration couche ' + integration.layer,
          sessions: []
        });
        intElements.push(card.el);
      });
      refs.intWrap.hidden = intElements.length === 0;
      setText(refs.intTitle, 'Intégration couche ' + num);
      reconcileChildren(refs.intGrid, intElements);
    });

    Array.from(phaseCards.keys()).forEach(function (key) {
      if (!desiredKeys[key]) {
        var card = phaseCards.get(key);
        if (card) card.el.remove();
        phaseCards.delete(key);
        delete logs[key];
      }
    });

    var desiredSections = layerNumbers.map(function (num) {
      var refs = layerSections.get(String(num));
      return refs ? refs.section : null;
    }).filter(Boolean);
    var currentSections = Array.prototype.slice.call(container.children);
    var orderChanged = currentSections.length !== desiredSections.length ||
      desiredSections.some(function (section, index) { return currentSections[index] !== section; });
    if (orderChanged) {
      desiredSections.forEach(function (section) { container.appendChild(section); });
    }
    Array.from(layerSections.keys()).forEach(function (key) {
      if (!layerNumbers.some(function (num) { return String(num) === key; })) {
        var refs = layerSections.get(key);
        if (refs) refs.section.remove();
        layerSections.delete(key);
      }
    });
    container.hidden = layerNumbers.length === 0;
  }

  function renderState(data) {
    var totals = data.totals || {};
    var done = Number(totals.done) || 0;
    var running = Number(totals.running) || 0;
    var failed = Number(totals.failed) || 0;
    var queued = Number(totals.queued) || 0;
    var skipped = Number(totals.skipped) || 0;
    setText(document.getElementById('count-done'), String(done));
    setText(document.getElementById('count-running'), String(running));
    setText(document.getElementById('count-failed'), String(failed));
    setText(document.getElementById('count-queued'), String(queued));
    setText(document.getElementById('count-skipped'), String(skipped));

    var total = done + running + failed + queued + skipped;
    var percent = total > 0 ? Math.round((done / total) * 100) : 0;
    setText(document.getElementById('progress-pct'), percent + ' %');
    var fill = document.getElementById('progress-fill');
    if (fill) fill.style.width = percent + '%';
    var bar = document.getElementById('progressbar');
    if (bar) bar.setAttribute('aria-valuenow', String(percent));

    setText(document.getElementById('port-label'), String(data.port || ''));
    var updated = data.updatedAt;
    setText(document.getElementById('last-event'), updated ? 'Dernier événement : ' + formatDateTime(updated) : 'Dernier événement : —');

    var sessions = Array.isArray(data.sessions) ? data.sessions : [];
    var cost = Number(totals.cost) || 0;
    var tokens = Number(totals.tokens) || 0;
    var active = Number(totals.totalActive) || 0;
    var sessionText;
    if (sessions.length === 0 && cost === 0 && tokens === 0) {
      sessionText = 'Aucune session OpenCode suivie.';
    } else {
      sessionText = 'Sessions OpenCode suivies : ' + sessions.length +
        ' · actives : ' + active +
        ' · coût cumulé : ' + formatCost(cost) +
        ' · ' + formatNumber(tokens) + ' tokens';
    }
    setText(document.getElementById('session-cost'), sessionText);

    var emptyState = document.getElementById('empty-state');
    if (emptyState) emptyState.hidden = !!updated;
    renderLayers(data);
  }

  /* ------------------------------ Journaux ------------------------------ */

  function syncLogUI(key) {
    var card = phaseCards.get(key);
    if (!card) return;
    var entry = logs[key];
    var open = !!(entry && entry.open);
    card.logBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    setText(card.logBtn, open ? 'Masquer le journal' : 'Voir le journal');
    card.logBtn.setAttribute('aria-label', (open ? 'Masquer le journal de ' : 'Voir le journal de ') + key);
    card.logWrap.hidden = !open;
    if (!open) return;
    var text;
    if (entry && entry.error) text = entry.error;
    else if (entry && entry.text) text = entry.text;
    else if (entry && entry.loading) text = 'Chargement du journal…';
    else text = 'Journal vide.';
    var pre = card.logPre;
    var atBottom = pre.scrollHeight - pre.scrollTop - pre.clientHeight < 24;
    if (pre.textContent !== text) {
      pre.textContent = text;
      if (atBottom) pre.scrollTop = pre.scrollHeight;
    }
  }

  function toggleLog(key) {
    var entry = logs[key];
    if (!entry) entry = logs[key] = { open: false, text: '', loading: false, error: null };
    entry.open = !entry.open;
    if (!entry.open) entry.error = null;
    syncLogUI(key);
    if (entry.open) loadLog(key);
  }

  async function loadLog(key) {
    var entry = logs[key];
    if (!entry || !entry.open || entry.loading) return;
    entry.loading = true;
    if (!entry.text && !entry.error) syncLogUI(key);
    try {
      var response = await fetch('/api/log?phase=' + encodeURIComponent(key), { cache: 'no-store' });
      if (response.ok) {
        entry.text = await response.text();
        entry.error = null;
      } else if (response.status === 404) {
        entry.text = '';
        entry.error = 'Journal introuvable pour ' + key + '.';
      } else {
        entry.error = 'Erreur HTTP ' + response.status + ' lors du chargement du journal.';
      }
    } catch (error) {
      entry.error = 'Serveur injoignable : journal non chargé.';
    } finally {
      entry.loading = false;
      syncLogUI(key);
    }
  }

  function refreshOpenLogs() {
    if (!state) return;
    var running = {};
    (state.phases || []).forEach(function (phase) {
      if (phase && phase.stateKey === 'running') running[phase.phase] = true;
    });
    (state.integrations || []).forEach(function (integration) {
      if (integration && integration.stateKey === 'running') running[integration.phase] = true;
    });
    Object.keys(logs).forEach(function (key) {
      var entry = logs[key];
      if (entry && entry.open && running[key] && !entry.loading) loadLog(key);
    });
  }

  /* ------------------------------ Polling ------------------------------- */

  async function poll() {
    var online = true;
    try {
      var response = await fetch('/api/state', { cache: 'no-store' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      state = await response.json();
      renderState(state);
    } catch (error) {
      online = false;
    }
    var questionsOk = await fetchQuestions();
    if (!questionsOk) online = false;
    setOnline(online);
    refreshOpenLogs();
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(poll, 2000);
  }

  poll();
})();
</script>
</body>
</html>
`;

function processAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function readPidFile(): number | null {
  try {
    const parsed = Number(readFileSync(PID_FILE, 'utf8').trim());
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function removePidFileIfOwned(pid: number): void {
  try {
    if (readPidFile() === pid) unlinkSync(PID_FILE);
  } catch {
    // nettoyage best-effort
  }
}

function cleanupDashboard(): number {
  const pid = readPidFile();
  if (pid === null) {
    console.log('Aucun tableau de bord enregistré.');
    return 0;
  }
  if (!processAlive(pid)) {
    try {
      unlinkSync(PID_FILE);
    } catch {
      // déjà absent
    }
    console.log(`PID ${pid} déjà arrêté ; fichier pid nettoyé.`);
    return 0;
  }
  try {
    process.kill(pid, 'SIGTERM');
  } catch {
    // processus disparu entre-temps
  }
  for (let i = 0; i < 30; i++) {
    if (!processAlive(pid)) break;
    Bun.sleepSync(100);
  }
  if (processAlive(pid)) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // ignore
    }
  }
  try {
    if (readPidFile() === pid) unlinkSync(PID_FILE);
  } catch {
    // ignore
  }
  console.log(`Tableau de bord arrêté (PID ${pid}).`);
  return 0;
}

const args = process.argv.slice(2);
if (args.includes('--cleanup') || args.includes('--stop')) {
  process.exit(cleanupDashboard());
}
if (args.includes('-h') || args.includes('--help')) {
  console.log('Usage : bun scripts/agents/vague-c/dashboard.ts [--cleanup|--stop]');
  console.log(
    'Variables : DASHBOARD_PORT (défaut 7799), STATE_FILE, PLAN, QA_DIR, LOGDIR, OPENCODE_URL.',
  );
  process.exit(0);
}
if (args.length > 0) {
  console.error(`Option inconnue : ${args.join(' ')}`);
  process.exit(2);
}

const existingPid = readPidFile();
if (existingPid !== null && existingPid !== process.pid && processAlive(existingPid)) {
  console.error(
    `Un tableau de bord semble déjà actif (PID ${existingPid}). Utilise --cleanup pour l'arrêter.`,
  );
  process.exit(1);
}
mkdirSync(LOG_DIR, { recursive: true });
writeFileSync(PID_FILE, `${process.pid}\n`, 'utf8');

let activePort = PORT;
const server = Bun.serve({
  hostname: '127.0.0.1',
  port: PORT,
  reusePort: false,
  async fetch(request) {
    const rejected = guardRequest(request, activePort);
    if (rejected) return rejected;
    try {
      return await route(request);
    } catch {
      return jsonResponse({ ok: false, error: 'Erreur interne' }, 500);
    }
  },
});
activePort = server.port ?? PORT;

function stopServer(): void {
  try {
    server.stop(true);
  } catch {
    // serveur déjà arrêté
  }
  removePidFileIfOwned(process.pid);
}

process.on('SIGINT', () => {
  stopServer();
  process.exit(0);
});
process.on('SIGTERM', () => {
  stopServer();
  process.exit(0);
});
process.on('SIGHUP', () => {
  stopServer();
  process.exit(0);
});

console.log(`Tableau de bord Vague C : http://127.0.0.1:${server.port}`);
console.log(`state=${STATE_FILE} plan=${PLAN_FILE} qa=${QA_DIR} logs=${LOG_DIR}`);
