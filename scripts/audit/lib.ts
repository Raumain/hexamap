import { isAbsolute, resolve } from 'node:path';

export interface AuditTask {
  wave: number;
  issue: number;
  category: string;
  severity: string;
  effort: string;
  slug: string;
  title: string;
  branch: string;
  base: string;
}

export interface AuditWave {
  wave: number;
  base: string;
  branch: string;
  tasks: AuditTask[];
}

export interface AuditPlan {
  base: string;
  wavePrefix: string;
  taskBranchPrefix: string;
  tasks: AuditTask[];
  waves: AuditWave[];
}

export interface AuditConfig {
  root: string;
  scriptDir: string;
  planFile: string;
  wtRoot: string;
  logDir: string;
  stateFile: string;
  markersDir: string;
  promptFile: string;
  dashboardFile: string;
  base: string;
  wavePrefix: string;
  taskBranchPrefix: string;
  composeProject: string;
  dashboardPort: number;
}

export interface StateEvent {
  ts: number;
  kind: 'task' | 'wave' | 'final';
  status: string;
  wave?: number;
  issue?: number;
  detail?: string;
  log?: string;
  pr?: string;
  branch?: string;
  base?: string;
  attempt?: number;
  durationMs?: number;
}

const SCRIPT_DIR = resolve(import.meta.dir);
const REPO_ROOT = resolve(SCRIPT_DIR, '../..');

function pathFromEnv(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  return isAbsolute(value) ? value : resolve(REPO_ROOT, value);
}

function positiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): AuditConfig {
  const logDir = pathFromEnv(env.AUDIT_LOGDIR, resolve(REPO_ROOT, '../hexamap-audit-logs'));
  return {
    root: REPO_ROOT,
    scriptDir: SCRIPT_DIR,
    planFile: pathFromEnv(env.AUDIT_PLAN, resolve(SCRIPT_DIR, 'plan.tsv')),
    wtRoot: pathFromEnv(env.AUDIT_WT_ROOT, resolve(REPO_ROOT, '../hexamap-audit-worktrees')),
    logDir,
    stateFile: pathFromEnv(env.AUDIT_STATE_FILE, resolve(logDir, 'state.jsonl')),
    markersDir: pathFromEnv(env.AUDIT_MARKERS_DIR, resolve(logDir, 'markers')),
    promptFile: pathFromEnv(env.AUDIT_PROMPT_FILE, resolve(SCRIPT_DIR, 'prompt-session.md')),
    dashboardFile: resolve(SCRIPT_DIR, 'dashboard.ts'),
    base: env.AUDIT_BASE ?? 'main',
    wavePrefix: env.AUDIT_WAVE_PREFIX ?? 'audit/wave',
    taskBranchPrefix: env.AUDIT_TASK_PREFIX ?? 'audit/issue',
    composeProject: env.AUDIT_COMPOSE_PROJECT ?? 'hexamap',
    dashboardPort: positiveInt(env.AUDIT_DASHBOARD_PORT, 7778),
  };
}

export function parsePlanText(
  text: string,
  options: { base: string; wavePrefix: string; taskBranchPrefix: string },
): AuditPlan {
  const tasks: AuditTask[] = [];
  const seenIssues = new Set<number>();
  const seenBranches = new Set<string>();

  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;

    const fields = line.split('\t').map((field) => field.trim());
    if (fields.length !== 7) {
      throw new Error(`plan ligne ${index + 1} : 7 colonnes attendues, ${fields.length} reçues`);
    }
    const [rawWave, rawIssue, category, severity, effort, slug, title] = fields;
    if (
      rawWave === undefined ||
      rawIssue === undefined ||
      category === undefined ||
      severity === undefined ||
      effort === undefined ||
      slug === undefined ||
      title === undefined
    ) {
      throw new Error(`plan ligne ${index + 1} : colonne manquante`);
    }

    const wave = Number(rawWave);
    const issue = Number(rawIssue);
    if (!Number.isInteger(wave) || wave < 1) {
      throw new Error(`plan ligne ${index + 1} : vague invalide « ${rawWave} »`);
    }
    if (!Number.isInteger(issue) || issue < 1) {
      throw new Error(`plan ligne ${index + 1} : issue invalide « ${rawIssue} »`);
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new Error(`plan ligne ${index + 1} : slug invalide « ${slug} »`);
    }
    if (!['major', 'minor', 'critical'].includes(severity)) {
      throw new Error(`plan ligne ${index + 1} : sévérité invalide « ${severity} »`);
    }
    if (!['S', 'M', 'L'].includes(effort)) {
      throw new Error(`plan ligne ${index + 1} : effort invalide « ${effort} »`);
    }
    if (seenIssues.has(issue)) {
      throw new Error(`plan ligne ${index + 1} : issue #${issue} en double`);
    }
    const branch = `${options.taskBranchPrefix}-${issue}-${slug}`;
    if (seenBranches.has(branch)) {
      throw new Error(`plan ligne ${index + 1} : branche en double « ${branch} »`);
    }
    seenIssues.add(issue);
    seenBranches.add(branch);

    const taskBase = wave === 1 ? options.base : `${options.wavePrefix}-${wave - 1}`;
    tasks.push({ wave, issue, category, severity, effort, slug, title, branch, base: taskBase });
  }

  if (tasks.length === 0) throw new Error('plan vide');

  const waveNumbers = [...new Set(tasks.map((task) => task.wave))].sort((a, b) => a - b);
  waveNumbers.forEach((wave, index) => {
    if (wave !== index + 1) {
      throw new Error(`plan : vagues non contiguës à partir de 1 (rencontré ${wave})`);
    }
  });

  const waves: AuditWave[] = waveNumbers.map((wave) => ({
    wave,
    base: wave === 1 ? options.base : `${options.wavePrefix}-${wave - 1}`,
    branch: `${options.wavePrefix}-${wave}`,
    tasks: tasks.filter((task) => task.wave === wave),
  }));

  return {
    base: options.base,
    wavePrefix: options.wavePrefix,
    taskBranchPrefix: options.taskBranchPrefix,
    tasks,
    waves,
  };
}

export function parseStateFile(text: string): StateEvent[] {
  const events: StateEvent[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    try {
      const parsed: unknown = JSON.parse(line);
      if (!isStateEvent(parsed)) continue;
      events.push(parsed);
    } catch {
      // Une ligne tronquée par une écriture concurrente est ignorée, comme le fait le
      // tableau de bord existant.
    }
  }
  return events;
}

function isStateEvent(value: unknown): value is StateEvent {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.ts !== 'number' || typeof record.status !== 'string') return false;
  return record.kind === 'task' || record.kind === 'wave' || record.kind === 'final';
}
