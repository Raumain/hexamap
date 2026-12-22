#!/usr/bin/env bun
/**
 * Lanceur autonome des 48 issues de l'audit Hexamap du 2026-12-22.
 *
 * Le plan (plan.tsv) organise les tâches en vagues. Une vague s'exécute en parallèle
 * (tâches à fichiers disjoints), puis est fusionnée dans une branche d'intégration
 * `audit/wave-<n>` qui sert de base à la vague suivante : les PR sont ainsi empilées.
 * Chaque tâche tourne dans son propre worktree dans une session `opencode run --auto`
 * qui doit suivre le flux SDLC AIDD (plan -> executor -> assert -> review), produire
 * au moins un commit, laisser un worktree propre et écrire un rapport de session.
 *
 * Le script est idempotent : les marqueurs dans `$AUDIT_LOGDIR/markers` permettent à
 * un agent superviseur de relancer `--resume` après un échec ou un conflit.
 */
import { type ChildProcess, spawn as spawnChild } from 'node:child_process';
import {
  appendFileSync,
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  type AuditConfig,
  type AuditPlan,
  type AuditTask,
  type AuditWave,
  loadConfig,
  parsePlanText,
  parseStateFile,
  type StateEvent,
} from './lib';

interface CliOptions {
  dryRun: boolean;
  resume: boolean;
  keep: boolean;
  allowDirty: boolean;
  noDashboard: boolean;
  noFinalPr: boolean;
  parallel: number;
  sessionTimeout: number;
  resetIssues: Set<number>;
  help: boolean;
}

interface CommandResult {
  code: number;
  stdout: string;
  stderr: string;
}

interface IssueData {
  title: string;
  body: string;
  url: string;
}

interface SessionMarker {
  attempt: number;
  reportFile: string;
  log: string;
  branch: string;
  base: string;
  finishedAt: string;
}

interface TaskMarker {
  attempt: number;
  pr: string;
  branch: string;
  base: string;
  finishedAt: string;
}

interface OpenPr {
  number: number;
  url: string;
  baseRefName: string;
}

interface Ctx {
  config: AuditConfig;
  plan: AuditPlan;
  opts: CliOptions;
  repo: string;
  attemptMax: Map<number, number>;
}

let dashboardChild: ChildProcess | null = null;
let lockPath: string | null = null;

function log(message: string): void {
  console.log(`[audit] ${message}`);
}

function warn(message: string): void {
  console.error(`[audit] ⚠ ${message}`);
}

function oneLine(value: string, maxLength = 500): string {
  const flat = value.replace(/\s+/g, ' ').trim();
  return flat.length > maxLength ? `${flat.slice(0, maxLength - 1)}…` : flat;
}

function appendLog(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  appendFileSync(path, text, 'utf8');
}

/**
 * Bun charge automatiquement `.env` dans `process.env` ; le `GITHUB_TOKEN` du projet
 * (jeton à portée limitée) masquerait alors le jeton OAuth de `gh` (keyring) et
 * ferait échouer la création des PR. On retire ces variables pour les sous-processus.
 */
function childEnv(extra?: Record<string, string | undefined>): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env };
  delete env.GITHUB_TOKEN;
  delete env.GH_TOKEN;
  return extra ? { ...env, ...extra } : env;
}

function capture(
  command: string[],
  options: { cwd?: string; env?: Record<string, string | undefined> } = {},
): CommandResult {
  const result = Bun.spawnSync(command, {
    cwd: options.cwd,
    env: childEnv(options.env),
    stdout: 'pipe',
    stderr: 'pipe',
  });
  return {
    code: result.exitCode ?? 1,
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
  };
}

function runStreaming(
  command: string[],
  cwd: string,
  logPath: string,
  options: { append?: boolean; env?: Record<string, string | undefined> } = {},
): Promise<{ code: number; signal: string | null }> {
  mkdirSync(dirname(logPath), { recursive: true });
  const fd = openSync(logPath, options.append === false ? 'w' : 'a');
  return new Promise((resolve) => {
    let settled = false;
    const first = command[0];
    if (!first) {
      closeSync(fd);
      resolve({ code: 1, signal: null });
      return;
    }
    const child = spawnChild(first, command.slice(1), {
      cwd,
      env: childEnv(options.env),
      stdio: ['ignore', fd, fd],
    });
    const finish = (code: number, signal: string | null): void => {
      if (settled) return;
      settled = true;
      closeSync(fd);
      resolve({ code, signal });
    };
    child.on('error', (error) => {
      appendFileSync(logPath, `\n[audit] échec du lancement : ${error.message}\n`, 'utf8');
      finish(1, null);
    });
    child.on('close', (code, signal) => finish(code ?? 1, signal));
  });
}

function git(config: AuditConfig, args: string[], cwd = config.root): CommandResult {
  return capture(['git', '-C', cwd, ...args]);
}

function gitOrThrow(config: AuditConfig, args: string[], cwd = config.root, context = ''): string {
  const result = git(config, args, cwd);
  if (result.code !== 0) {
    const detail = oneLine(result.stderr || result.stdout || `code ${result.code}`);
    throw new Error(`git ${args.join(' ')}${context ? ` (${context})` : ''} : ${detail}`);
  }
  return result.stdout;
}

function emit(config: AuditConfig, event: Omit<StateEvent, 'ts'>): void {
  mkdirSync(dirname(config.stateFile), { recursive: true });
  const full: StateEvent = { ts: Date.now(), ...event };
  appendFileSync(config.stateFile, `${JSON.stringify(full)}\n`, 'utf8');
}

function markerPath(config: AuditConfig, kind: 'task' | 'session' | 'wave', id: number): string {
  return join(config.markersDir, `${kind}-${id}.ok`);
}

function hasMarker(path: string): boolean {
  return existsSync(path);
}

function writeMarker(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function readJsonFile(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function readSessionMarker(path: string): SessionMarker | null {
  const value = readJsonFile(path);
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (
    typeof record.attempt !== 'number' ||
    typeof record.reportFile !== 'string' ||
    typeof record.log !== 'string' ||
    typeof record.branch !== 'string' ||
    typeof record.base !== 'string'
  ) {
    return null;
  }
  return {
    attempt: record.attempt,
    reportFile: record.reportFile,
    log: record.log,
    branch: record.branch,
    base: record.base,
    finishedAt: typeof record.finishedAt === 'string' ? record.finishedAt : '',
  };
}

function readTaskMarker(path: string): TaskMarker | null {
  const value = readJsonFile(path);
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (
    typeof record.attempt !== 'number' ||
    typeof record.pr !== 'string' ||
    typeof record.branch !== 'string' ||
    typeof record.base !== 'string'
  ) {
    return null;
  }
  return {
    attempt: record.attempt,
    pr: record.pr,
    branch: record.branch,
    base: record.base,
    finishedAt: typeof record.finishedAt === 'string' ? record.finishedAt : '',
  };
}

function branchExists(config: AuditConfig, branch: string): boolean {
  return git(config, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]).code === 0;
}

function remoteBranchExists(config: AuditConfig, branch: string): boolean {
  return git(config, ['ls-remote', '--exit-code', '--heads', 'origin', branch]).code === 0;
}

function ensureRemoteBranch(config: AuditConfig, branch: string): void {
  if (remoteBranchExists(config, branch)) return;
  log(`publication de la branche de base ${branch}`);
  gitOrThrow(config, ['push', '-u', 'origin', branch]);
}

function worktreeOnBranch(config: AuditConfig, wt: string, branch: string): boolean {
  if (!existsSync(join(wt, '.git'))) return false;
  const result = git(config, ['rev-parse', '--abbrev-ref', 'HEAD'], wt);
  return result.code === 0 && result.stdout.trim() === branch;
}

function removeWorktree(config: AuditConfig, wt: string): void {
  if (!existsSync(wt)) return;
  git(config, ['worktree', 'remove', '--force', wt]);
  if (existsSync(wt)) rmSync(wt, { recursive: true, force: true });
  git(config, ['worktree', 'prune']);
}

function deleteLocalBranch(config: AuditConfig, branch: string): void {
  git(config, ['branch', '-D', branch]);
}

function countCommits(config: AuditConfig, base: string, branch: string): number {
  const result = git(config, ['rev-list', '--count', `${base}..${branch}`]);
  if (result.code !== 0) return 0;
  const parsed = Number(result.stdout.trim());
  return Number.isInteger(parsed) ? parsed : 0;
}

function worktreeDirty(config: AuditConfig, wt: string): string {
  const result = git(config, ['status', '--porcelain'], wt);
  return result.stdout.trim();
}

function dbUrl(name: string): string {
  const user = process.env.POSTGRES_USER ?? 'hexamap';
  const pass = process.env.POSTGRES_PASSWORD ?? 'hexamap';
  return `postgres://${user}:${pass}@db:5432/${name}`;
}

function compose(config: AuditConfig, args: string[]): CommandResult {
  return capture(['docker', 'compose', '-p', config.composeProject, ...args]);
}

async function ensureDbService(config: AuditConfig): Promise<void> {
  const user = process.env.POSTGRES_USER ?? 'hexamap';
  const ready = (): boolean =>
    compose(config, ['exec', '-T', 'db', 'pg_isready', '-U', user, '-q']).code === 0;
  if (ready()) return;
  log('PostgreSQL ne répond pas : démarrage du service db');
  const up = compose(config, ['up', '-d', 'db']);
  if (up.code !== 0) {
    throw new Error(
      `docker compose -p ${config.composeProject} up -d db a échoué : ${oneLine(up.stderr)}`,
    );
  }
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (ready()) return;
    await sleep(1000);
  }
  throw new Error('PostgreSQL ne répond toujours pas après démarrage du service db');
}

function ensureDatabase(config: AuditConfig, name: string): void {
  const user = process.env.POSTGRES_USER ?? 'hexamap';
  const check = compose(config, [
    'exec',
    '-T',
    'db',
    'psql',
    '-U',
    user,
    '-d',
    'postgres',
    '-tAc',
    `select 1 from pg_database where datname = '${name}'`,
  ]);
  if (check.code === 0 && check.stdout.trim() === '1') return;
  log(`création de la base de test ${name}`);
  const create = compose(config, ['exec', '-T', 'db', 'createdb', '-U', user, name]);
  if (create.code !== 0) {
    throw new Error(`création de la base ${name} impossible : ${oneLine(create.stderr)}`);
  }
}

function resolveRepo(config: AuditConfig): string {
  if (process.env.AUDIT_REPO) return process.env.AUDIT_REPO;
  const remote = git(config, ['remote', 'get-url', 'origin']);
  if (remote.code === 0) {
    const url = remote.stdout.trim();
    const match = url.match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/);
    if (match?.[1]) return match[1];
  }
  throw new Error('dépôt GitHub introuvable depuis origin ; définis AUDIT_REPO=owner/repo');
}

function fetchIssue(ctx: Ctx, issue: number): IssueData {
  const result = capture([
    'gh',
    'issue',
    'view',
    String(issue),
    '--repo',
    ctx.repo,
    '--json',
    'title,body,url',
  ]);
  if (result.code !== 0) {
    throw new Error(`lecture de l'issue #${issue} impossible : ${oneLine(result.stderr)}`);
  }
  const parsed = readJsonFileFromString(result.stdout);
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error(`réponse invalide pour l'issue #${issue}`);
  }
  const record = parsed as Record<string, unknown>;
  if (
    typeof record.title !== 'string' ||
    typeof record.body !== 'string' ||
    typeof record.url !== 'string'
  ) {
    throw new Error(`réponse incomplète pour l'issue #${issue}`);
  }
  return { title: record.title, body: record.body, url: record.url };
}

function readJsonFileFromString(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function ghJson(args: string[]): unknown {
  const result = capture(['gh', ...args]);
  if (result.code !== 0) {
    throw new Error(`gh ${args.join(' ')} : ${oneLine(result.stderr || result.stdout)}`);
  }
  return readJsonFileFromString(result.stdout);
}

function findOpenPr(ctx: Ctx, branch: string): OpenPr | null {
  const raw = ghJson([
    'pr',
    'list',
    '--repo',
    ctx.repo,
    '--head',
    branch,
    '--state',
    'open',
    '--json',
    'number,url,baseRefName',
  ]);
  if (!Array.isArray(raw)) return null;
  const first = raw[0];
  if (typeof first !== 'object' || first === null) return null;
  const record = first as Record<string, unknown>;
  if (
    typeof record.number !== 'number' ||
    typeof record.url !== 'string' ||
    typeof record.baseRefName !== 'string'
  ) {
    return null;
  }
  return { number: record.number, url: record.url, baseRefName: record.baseRefName };
}

function readSessionReport(path: string): { decisions: string; verifications: string } {
  if (!existsSync(path)) {
    throw new Error(`rapport de session manquant : ${path}`);
  }
  const text = readFileSync(path, 'utf8');
  const decisionsMatch = /^##\s+Décisions autonomes\s*$/m.exec(text);
  const verificationsMatch = /^##\s+Vérifications\s*$/m.exec(text);
  if (!decisionsMatch || !verificationsMatch) {
    throw new Error(
      `rapport de session incomplet (titres « ## Décisions autonomes » et « ## Vérifications » attendus) : ${path}`,
    );
  }
  const decisionsStart = decisionsMatch.index + decisionsMatch[0].length;
  const verificationsStart = verificationsMatch.index;
  if (verificationsStart <= decisionsStart) {
    throw new Error(`ordre des sections invalide dans le rapport : ${path}`);
  }
  const decisions = text.slice(decisionsStart, verificationsStart).trim();
  const verifications = text.slice(verificationsStart + verificationsMatch[0].length).trim();
  if (!decisions || !verifications) {
    throw new Error(`rapport de session vide dans une de ses sections : ${path}`);
  }
  return { decisions, verifications };
}

function renderPrompt(
  config: AuditConfig,
  task: AuditTask,
  wave: AuditWave,
  totalWaves: number,
  issue: IssueData,
  attempt: number,
  retryNote: string,
  reportFile: string,
  wt: string,
): string {
  const template = readFileSync(config.promptFile, 'utf8');
  const replacements: Record<string, string> = {
    ISSUE_NUMBER: String(task.issue),
    ISSUE_TITLE: issue.title,
    ISSUE_URL: issue.url,
    ISSUE_BODY: issue.body.trim(),
    WORKTREE: wt,
    BRANCH: task.branch,
    BASE_BRANCH: task.base,
    WAVE: String(wave.wave),
    WAVES_TOTAL: String(totalWaves),
    ATTEMPT: String(attempt),
    REPORT_FILE: reportFile,
    TEST_DB_URL: dbUrl(`hexamap_test_audit_${task.issue}`),
    COMPOSE_PROJECT: config.composeProject,
    RETRY_NOTE: retryNote,
  };
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (match, key: string) => replacements[key] ?? match);
}

function buildPrBody(
  ctx: Ctx,
  task: AuditTask,
  report: { decisions: string; verifications: string },
): string {
  const issueUrl = `https://github.com/${ctx.repo}/issues/${task.issue}`;
  return [
    '## Issue',
    '',
    `Résout #${task.issue} — ${task.title}`,
    '',
    `Lien : ${issueUrl}`,
    '',
    "## Contexte d'intégration",
    '',
    `- Audit : \`aidd_docs/tasks/2026_12/2026_12_22_audit/report.md\``,
    `- Vague : ${task.wave}/${ctx.plan.waves.length} — base \`${task.base}\``,
    `- Branche : \`${task.branch}\``,
    `- Catégorie : \`${task.category}\` · Sévérité : \`${task.severity}\` · Effort : \`${task.effort}\``,
    '',
    '## Décisions autonomes',
    '',
    report.decisions,
    '',
    '## Vérifications',
    '',
    report.verifications,
    '',
  ].join('\n');
}

function taskWorktree(config: AuditConfig, task: AuditTask): string {
  return join(config.wtRoot, `issue-${task.issue}`);
}

function integrationWorktree(config: AuditConfig, wave: AuditWave): string {
  return join(config.wtRoot, `integration-wave-${wave.wave}`);
}

async function seedWorktree(config: AuditConfig, wt: string, logPath: string): Promise<void> {
  if (existsSync(join(config.root, '.env'))) {
    copyFileSync(join(config.root, '.env'), join(wt, '.env'));
  }
  mkdirSync(join(wt, 'node_modules'), { recursive: true });
  log(`installation des dépendances dans ${wt}`);
  const result = await runStreaming(
    [
      'docker',
      'compose',
      '-p',
      config.composeProject,
      '--profile',
      'tools',
      'run',
      '--rm',
      'dev',
      'bun',
      'install',
    ],
    wt,
    logPath,
    { append: true },
  );
  if (result.code !== 0) {
    throw new Error(`bun install a échoué dans ${wt} (voir ${logPath})`);
  }
}

async function prepareTaskWorktree(ctx: Ctx, task: AuditTask, logPath: string): Promise<string> {
  const { config } = ctx;
  const wt = taskWorktree(config, task);
  mkdirSync(config.wtRoot, { recursive: true });
  git(config, ['worktree', 'prune']);

  if (branchExists(config, task.branch)) {
    if (existsSync(join(wt, '.git'))) {
      if (!worktreeOnBranch(config, wt, task.branch)) {
        throw new Error(`le worktree ${wt} n'est pas sur ${task.branch}`);
      }
      const dirty = worktreeDirty(config, wt);
      if (dirty) {
        throw new Error(
          `worktree existant non propre (${wt}) : nettoie-le ou utilise --reset-issue ${task.issue} (${oneLine(dirty)})`,
        );
      }
      log(`worktree existant réutilisé : ${wt}`);
    } else {
      log(`worktree recréé depuis la branche ${task.branch}`);
      gitOrThrow(config, ['worktree', 'add', '-q', wt, task.branch]);
    }
    if (existsSync(join(config.root, '.env'))) {
      copyFileSync(join(config.root, '.env'), join(wt, '.env'));
    }
    if (!existsSync(join(wt, 'node_modules'))) {
      await seedWorktree(config, wt, logPath);
    }
    return wt;
  }

  log(`création du worktree ${wt} sur ${task.branch} depuis ${task.base}`);
  gitOrThrow(config, ['worktree', 'add', '-q', '-b', task.branch, wt, task.base]);
  await seedWorktree(config, wt, logPath);
  return wt;
}

function nextAttempt(ctx: Ctx, issue: number): number {
  const next = (ctx.attemptMax.get(issue) ?? 0) + 1;
  ctx.attemptMax.set(issue, next);
  return next;
}

function retryNoteFor(startCommits: number): string {
  if (startCommits <= 0) return '';
  return [
    '## Reprise de session',
    '',
    `La branche contient déjà ${startCommits} commit(s) au-delà de la base à cause d'une tentative`,
    'précédente. Continue depuis cet état sans réécrire l’historique ; si tu dois repartir de',
    'zéro, fais-le explicitement et explique-le dans les décisions autonomes.',
    '',
  ].join('\n');
}

function failTask(
  ctx: Ctx,
  task: AuditTask,
  attempt: number,
  logPath: string | null,
  detail: string,
): false {
  warn(`#${task.issue} échec : ${detail}`);
  emit(ctx.config, {
    kind: 'task',
    wave: task.wave,
    issue: task.issue,
    status: 'failed',
    attempt,
    branch: task.branch,
    base: task.base,
    log: logPath ?? undefined,
    detail: oneLine(detail),
  });
  return false;
}

/**
 * Crée une PR avec gh, avec repli REST si le jeton OAuth est refusé par la mutation
 * GraphQL `createPullRequest` (certains jetons renvoient « Resource not accessible
 * by personal access token » alors que l'API REST `POST /pulls` fonctionne).
 */
function ghCreatePr(
  ctx: Ctx,
  opts: { base: string; head: string; title: string; bodyFile: string },
): CommandResult {
  const create = capture([
    'gh',
    'pr',
    'create',
    '--repo',
    ctx.repo,
    '--draft',
    '--base',
    opts.base,
    '--head',
    opts.head,
    '--title',
    opts.title,
    '--body-file',
    opts.bodyFile,
  ]);
  if (create.code === 0) return create;
  const message = `${create.stderr}\n${create.stdout}`;
  if (!message.includes('createPullRequest')) return create;
  const payloadPath = `${opts.bodyFile}.json`;
  writeFileSync(
    payloadPath,
    JSON.stringify({
      title: opts.title,
      head: opts.head,
      base: opts.base,
      body: readFileSync(opts.bodyFile, 'utf8'),
      draft: true,
    }),
    'utf8',
  );
  const fallback = capture([
    'gh',
    'api',
    '-X',
    'POST',
    `repos/${ctx.repo}/pulls`,
    '--input',
    payloadPath,
  ]);
  if (fallback.code !== 0) return create;
  const parsed = readJsonFileFromString(fallback.stdout);
  if (typeof parsed === 'object' && parsed !== null) {
    const url = (parsed as Record<string, unknown>).html_url;
    if (typeof url === 'string') {
      return { code: 0, stdout: `${url}\n`, stderr: '' };
    }
  }
  return create;
}

async function finalizeTaskPr(
  ctx: Ctx,
  task: AuditTask,
  session: { attempt: number; reportFile: string; log: string },
): Promise<boolean> {
  const { config } = ctx;
  const report = readSessionReport(session.reportFile);
  const push = git(config, ['push', '-u', 'origin', task.branch]);
  if (push.code !== 0) {
    return failTask(
      ctx,
      task,
      session.attempt,
      session.log,
      `push de ${task.branch} impossible : ${oneLine(push.stderr || push.stdout)}`,
    );
  }

  let pr = findOpenPr(ctx, task.branch);
  if (pr && pr.baseRefName !== task.base) {
    const edit = capture(['gh', 'pr', 'edit', pr.url, '--repo', ctx.repo, '--base', task.base]);
    if (edit.code !== 0) {
      return failTask(
        ctx,
        task,
        session.attempt,
        session.log,
        `mise à jour de la base de la PR impossible : ${oneLine(edit.stderr)}`,
      );
    }
    pr = { ...pr, baseRefName: task.base };
  }
  if (!pr) {
    const bodyPath = join(config.logDir, `pr-body-${task.issue}.md`);
    mkdirSync(config.logDir, { recursive: true });
    writeFileSync(bodyPath, buildPrBody(ctx, task, report), 'utf8');
    const title = `[Audit #${task.issue}] ${task.title}`;
    const create = ghCreatePr(ctx, {
      base: task.base,
      head: task.branch,
      title,
      bodyFile: bodyPath,
    });
    if (create.code !== 0) {
      return failTask(
        ctx,
        task,
        session.attempt,
        session.log,
        `création de la PR impossible : ${oneLine(create.stderr || create.stdout)}`,
      );
    }
    pr = findOpenPr(ctx, task.branch);
    if (!pr) {
      const fallback = create.stdout.trim().split('\n').at(-1)?.trim() ?? '';
      if (fallback.startsWith('http')) {
        pr = { number: 0, url: fallback, baseRefName: task.base };
      } else {
        return failTask(
          ctx,
          task,
          session.attempt,
          session.log,
          'PR créée mais introuvable par gh pr list',
        );
      }
    }
  }

  writeMarker(markerPath(config, 'task', task.issue), {
    attempt: session.attempt,
    pr: pr.url,
    branch: task.branch,
    base: task.base,
    finishedAt: new Date().toISOString(),
  } satisfies TaskMarker);
  emit(config, {
    kind: 'task',
    wave: task.wave,
    issue: task.issue,
    status: 'done',
    attempt: session.attempt,
    branch: task.branch,
    base: task.base,
    log: session.log,
    pr: pr.url,
    detail: `PR ${pr.url}`,
  });
  log(`#${task.issue} terminée : ${pr.url}`);

  const wt = taskWorktree(config, task);
  if (!ctx.opts.keep) removeWorktree(config, wt);
  return true;
}

async function runTask(ctx: Ctx, task: AuditTask, wave: AuditWave): Promise<boolean> {
  const { config } = ctx;
  const sessionMarkerPath = markerPath(config, 'session', task.issue);
  if (hasMarker(sessionMarkerPath)) {
    const marker = readSessionMarker(sessionMarkerPath);
    if (!marker) {
      return failTask(ctx, task, 0, null, `marqueur de session illisible : ${sessionMarkerPath}`);
    }
    if (!branchExists(config, task.branch)) {
      return failTask(
        ctx,
        task,
        marker.attempt,
        marker.log,
        `marqueur de session présent mais branche ${task.branch} absente`,
      );
    }
    log(`#${task.issue} : session déjà validée, reprise à la création de la PR`);
    try {
      return await finalizeTaskPr(ctx, task, marker);
    } catch (error) {
      return failTask(
        ctx,
        task,
        marker.attempt,
        marker.log,
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  const attempt = nextAttempt(ctx, task.issue);
  const logPath = join(config.logDir, `session-${task.issue}-a${attempt}.log`);
  let issue: IssueData;
  try {
    ensureDatabase(config, `hexamap_test_audit_${task.issue}`);
    issue = fetchIssue(ctx, task.issue);
  } catch (error) {
    return failTask(
      ctx,
      task,
      attempt,
      null,
      error instanceof Error ? error.message : String(error),
    );
  }

  let wt: string;
  try {
    wt = await prepareTaskWorktree(
      ctx,
      task,
      join(config.logDir, `install-issue-${task.issue}.log`),
    );
  } catch (error) {
    return failTask(
      ctx,
      task,
      attempt,
      null,
      error instanceof Error ? error.message : String(error),
    );
  }

  const startCommits = countCommits(config, task.base, task.branch);
  const reportFile = join(config.logDir, `report-${task.issue}-a${attempt}.md`);
  if (existsSync(reportFile)) unlinkSync(reportFile);
  const prompt = renderPrompt(
    config,
    task,
    wave,
    ctx.plan.waves.length,
    issue,
    attempt,
    retryNoteFor(startCommits),
    reportFile,
    wt,
  );
  const promptPath = join(config.logDir, `prompt-${task.issue}-a${attempt}.md`);
  mkdirSync(config.logDir, { recursive: true });
  writeFileSync(promptPath, prompt, 'utf8');

  emit(config, {
    kind: 'task',
    wave: task.wave,
    issue: task.issue,
    status: 'running',
    attempt,
    branch: task.branch,
    base: task.base,
    log: logPath,
    detail: `session opencode — tentative ${attempt}`,
  });
  log(`#${task.issue} session opencode (tentative ${attempt}) → ${logPath}`);

  const startedAt = Date.now();
  const title = `Audit 2026-12-22 · #${task.issue} · ${task.slug} · tentative ${attempt}`;
  const command = ['timeout', String(ctx.opts.sessionTimeout), 'opencode', 'run'];
  command.push('--archived', '--title', title, '--auto');
  if (process.env.AUDIT_MODEL) command.push('--model', process.env.AUDIT_MODEL);
  command.push(prompt);
  const testUrl = dbUrl(`hexamap_test_audit_${task.issue}`);
  const result = await runStreaming(command, wt, logPath, {
    append: false,
    env: {
      AUDIT_ISSUE: String(task.issue),
      AUDIT_REPORT_FILE: reportFile,
      AUDIT_TEST_DB_URL: testUrl,
      AUDIT_COMPOSE_PROJECT: config.composeProject,
      DATABASE_URL: testUrl,
      TEST_DATABASE_URL: testUrl,
    },
  });
  const durationMs = Date.now() - startedAt;

  if (result.code !== 0) {
    const suffix = result.code === 124 ? ' (timeout)' : '';
    return failTask(
      ctx,
      task,
      attempt,
      logPath,
      `session terminée avec le code ${result.code}${suffix} après ${Math.round(durationMs / 1000)}s`,
    );
  }

  const headBranch = git(config, ['rev-parse', '--abbrev-ref', 'HEAD'], wt).stdout.trim();
  if (headBranch !== task.branch) {
    return failTask(
      ctx,
      task,
      attempt,
      logPath,
      `la session a quitté la branche ${task.branch} (HEAD=${headBranch || 'inconnue'})`,
    );
  }
  const afterCommits = countCommits(config, task.base, task.branch);
  // En reprise, la session peut valider un commit déjà produit par une tentative
  // précédente (ex. sous-agent terminé après la sortie du processus opencode) sans
  // réécrire l'historique ; il suffit que la branche porte au moins un commit au-delà
  // de la base. Le rapport et la propreté du worktree restent contrôlés ci-dessous.
  if (afterCommits <= 0) {
    return failTask(
      ctx,
      task,
      attempt,
      logPath,
      `aucun commit au-delà de ${task.base} (${afterCommits} contre ${startCommits} au démarrage)`,
    );
  }
  const fallbackReport = join(wt, '.audit-session-report.md');
  if (!existsSync(reportFile) && existsSync(fallbackReport)) {
    const content = readFileSync(fallbackReport, 'utf8');
    mkdirSync(dirname(reportFile), { recursive: true });
    writeFileSync(reportFile, content, 'utf8');
    unlinkSync(fallbackReport);
  }
  try {
    readSessionReport(reportFile);
  } catch (error) {
    return failTask(
      ctx,
      task,
      attempt,
      logPath,
      error instanceof Error ? error.message : String(error),
    );
  }
  const dirty = worktreeDirty(config, wt);
  if (dirty) {
    return failTask(
      ctx,
      task,
      attempt,
      logPath,
      `worktree non propre à la fin de la session : ${oneLine(dirty)}`,
    );
  }

  const sessionMarker: SessionMarker = {
    attempt,
    reportFile,
    log: logPath,
    branch: task.branch,
    base: task.base,
    finishedAt: new Date().toISOString(),
  };
  writeMarker(sessionMarkerPath, sessionMarker);
  emit(config, {
    kind: 'task',
    wave: task.wave,
    issue: task.issue,
    status: 'session_done',
    attempt,
    branch: task.branch,
    base: task.base,
    log: logPath,
    detail: `${afterCommits} commit(s), worktree propre`,
    durationMs,
  });
  log(`#${task.issue} session validée (${afterCommits} commit(s)) ; création de la PR`);

  try {
    return await finalizeTaskPr(ctx, task, sessionMarker);
  } catch (error) {
    return failTask(
      ctx,
      task,
      attempt,
      logPath,
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function runTaskSafe(ctx: Ctx, task: AuditTask, wave: AuditWave): Promise<void> {
  try {
    await runTask(ctx, task, wave);
  } catch (error) {
    failTask(ctx, task, 0, null, error instanceof Error ? error.message : String(error));
  }
}

async function runPool(ctx: Ctx, wave: AuditWave, tasks: AuditTask[]): Promise<void> {
  const queue = [...tasks];
  const workerCount = Math.max(1, Math.min(ctx.opts.parallel, queue.length));
  const workers = Array.from({ length: workerCount }, async () => {
    for (;;) {
      const task = queue.shift();
      if (!task) return;
      await runTaskSafe(ctx, task, wave);
    }
  });
  await Promise.all(workers);
}

async function resolveRouteTreeConflict(ctx: Ctx, wt: string, logPath: string): Promise<boolean> {
  gitOrThrow(ctx.config, ['checkout', '--ours', '--', 'apps/web/src/routeTree.gen.ts'], wt);
  const generate = await runStreaming(
    [
      'docker',
      'compose',
      '-p',
      ctx.config.composeProject,
      '--profile',
      'tools',
      'run',
      '--rm',
      'dev',
      'bun',
      'run',
      '--cwd',
      'apps/web',
      'generate',
    ],
    wt,
    logPath,
    { append: true },
  );
  if (generate.code !== 0) {
    appendLog(logPath, '\n[audit] régénération de routeTree.gen.ts impossible\n');
    return false;
  }
  gitOrThrow(ctx.config, ['add', 'apps/web/src/routeTree.gen.ts'], wt);
  gitOrThrow(ctx.config, ['commit', '-q', '--no-edit'], wt);
  return true;
}

async function integrateWave(ctx: Ctx, wave: AuditWave): Promise<boolean> {
  const { config } = ctx;
  const marker = markerPath(config, 'wave', wave.wave);
  if (hasMarker(marker)) {
    log(`vague ${wave.wave} déjà intégrée`);
    return true;
  }
  const logPath = join(config.logDir, `integration-wave-${wave.wave}.log`);
  const wt = integrationWorktree(config, wave);
  mkdirSync(config.wtRoot, { recursive: true });
  git(config, ['worktree', 'prune']);

  emit(config, {
    kind: 'wave',
    wave: wave.wave,
    status: 'integrating',
    branch: wave.branch,
    base: wave.base,
    log: logPath,
    detail: `fusion des ${wave.tasks.length} tâches`,
  });

  try {
    let fresh = false;
    if (branchExists(config, wave.branch)) {
      if (existsSync(join(wt, '.git'))) {
        if (!worktreeOnBranch(config, wt, wave.branch)) {
          throw new Error(`le worktree ${wt} n'est pas sur ${wave.branch}`);
        }
      } else {
        gitOrThrow(config, ['worktree', 'add', '-q', wt, wave.branch]);
      }
    } else {
      log(`création de la branche d'intégration ${wave.branch} depuis ${wave.base}`);
      gitOrThrow(config, ['worktree', 'add', '-q', '-b', wave.branch, wt, wave.base]);
      fresh = true;
    }

    if (git(config, ['rev-parse', '-q', '--verify', 'MERGE_HEAD'], wt).code === 0) {
      throw new Error(
        `fusion en cours dans ${wt} : résous le conflit, commite, puis relance --resume`,
      );
    }
    const integrationDirty = worktreeDirty(config, wt);
    if (integrationDirty && !fresh) {
      throw new Error(
        `worktree d'intégration non propre (${wt}) : commite ou nettoie avant de relancer (${oneLine(integrationDirty)})`,
      );
    }
    if (existsSync(join(config.root, '.env'))) {
      copyFileSync(join(config.root, '.env'), join(wt, '.env'));
    }
    if (fresh || !existsSync(join(wt, 'node_modules'))) {
      await seedWorktree(config, wt, logPath);
    }

    for (const task of wave.tasks) {
      if (!branchExists(config, task.branch)) {
        throw new Error(`branche de tâche absente : ${task.branch} (#${task.issue})`);
      }
      const ancestor = git(config, ['merge-base', '--is-ancestor', task.branch, 'HEAD'], wt);
      if (ancestor.code === 0) continue;
      const merge = git(
        config,
        [
          'merge',
          '--no-ff',
          '--no-edit',
          '-m',
          `audit: intégrer #${task.issue} dans ${wave.branch}`,
          task.branch,
        ],
        wt,
      );
      appendLog(
        logPath,
        `\n[audit] fusion #${task.issue} (${task.branch}) → ${wave.branch} : code ${merge.code}\n${merge.stdout}${merge.stderr}`,
      );
      if (merge.code !== 0) {
        const conflicted = git(config, ['diff', '--name-only', '--diff-filter=U'], wt)
          .stdout.trim()
          .split('\n')
          .filter(Boolean);
        if (conflicted.length === 1 && conflicted[0] === 'apps/web/src/routeTree.gen.ts') {
          warn(`conflit généré sur routeTree.gen.ts pour #${task.issue} : régénération`);
          if (!(await resolveRouteTreeConflict(ctx, wt, logPath))) {
            throw new Error(
              `conflit routeTree.gen.ts non résolu pour #${task.issue} (voir ${logPath})`,
            );
          }
        } else {
          const files = conflicted.join(', ') || 'fichiers inconnus';
          throw new Error(
            `conflit réel en intégrant #${task.issue} dans ${wave.branch} : ${files}`,
          );
        }
      }
    }

    const install = await runStreaming(
      [
        'docker',
        'compose',
        '-p',
        config.composeProject,
        '--profile',
        'tools',
        'run',
        '--rm',
        'dev',
        'bun',
        'install',
        '--frozen-lockfile',
      ],
      wt,
      logPath,
      { append: true },
    );
    if (install.code !== 0) {
      throw new Error(`bun install --frozen-lockfile a échoué (voir ${logPath})`);
    }

    const testDb = `hexamap_test_audit_wave_${wave.wave}`;
    ensureDatabase(config, testDb);
    const testUrl = dbUrl(testDb);
    emit(config, {
      kind: 'wave',
      wave: wave.wave,
      status: 'verifying',
      branch: wave.branch,
      base: wave.base,
      log: logPath,
      detail: `gate complète sur ${wave.branch}`,
    });
    log(`vague ${wave.wave} : gate complète sur ${wave.branch}`);
    const gate = await runStreaming(
      [
        'docker',
        'compose',
        '-p',
        config.composeProject,
        '--profile',
        'tools',
        'run',
        '--rm',
        '-e',
        `DATABASE_URL=${testUrl}`,
        '-e',
        `TEST_DATABASE_URL=${testUrl}`,
        '-e',
        'GATE_IN_DOCKER=1',
        'dev',
        'bun',
        'run',
        'gate',
      ],
      wt,
      logPath,
      { append: true },
    );
    if (gate.code !== 0) {
      throw new Error(`gate en échec sur ${wave.branch} (voir ${logPath})`);
    }

    const push = git(config, ['push', '-u', 'origin', wave.branch]);
    if (push.code !== 0) {
      throw new Error(`push de ${wave.branch} impossible : ${oneLine(push.stderr || push.stdout)}`);
    }
    writeMarker(marker, {
      branch: wave.branch,
      base: wave.base,
      finishedAt: new Date().toISOString(),
    });
    emit(config, {
      kind: 'wave',
      wave: wave.wave,
      status: 'done',
      branch: wave.branch,
      base: wave.base,
      log: logPath,
      detail: `intégration verte et publiée (${wave.branch})`,
    });
    log(`vague ${wave.wave} intégrée dans ${wave.branch}`);
    if (!ctx.opts.keep) removeWorktree(config, wt);
    return true;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    appendLog(logPath, `\n[audit] vague ${wave.wave} en échec : ${detail}\n`);
    warn(`vague ${wave.wave} échec : ${detail}`);
    emit(config, {
      kind: 'wave',
      wave: wave.wave,
      status: 'failed',
      branch: wave.branch,
      base: wave.base,
      log: logPath,
      detail: oneLine(detail),
    });
    return false;
  }
}

function buildFinalPrBody(ctx: Ctx, finalBranch: string): string {
  const lines: string[] = [
    '## Audit technique du 2026-12-22',
    '',
    "Cette PR d'intégration finale agrège les vagues de l'audit Hexamap et leurs issues.",
    '',
    `- Rapport : \`aidd_docs/tasks/2026_12/2026_12_22_audit/report.md\``,
    `- Branche d'intégration : \`${finalBranch}\``,
    `- Vagues : ${ctx.plan.waves.length} · Tâches : ${ctx.plan.tasks.length}`,
    '',
    '## PRs par vague',
    '',
  ];
  for (const wave of ctx.plan.waves) {
    lines.push(`### Vague ${wave.wave} — base \`${wave.base}\` → \`${wave.branch}\``, '');
    for (const task of wave.tasks) {
      const marker = readTaskMarker(markerPath(ctx.config, 'task', task.issue));
      const pr = marker?.pr ? ` — ${marker.pr}` : '';
      lines.push(`- #${task.issue} ${task.title}${pr}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

async function ensureFinalPr(ctx: Ctx): Promise<void> {
  const { config } = ctx;
  const finalWave = ctx.plan.waves.at(-1);
  if (!finalWave) return;
  const finalBranch = finalWave.branch;
  emit(config, {
    kind: 'final',
    status: 'running',
    branch: finalBranch,
    base: config.base,
    detail: 'PR d’intégration finale',
  });
  try {
    let pr = findOpenPr(ctx, finalBranch);
    if (pr && pr.baseRefName !== config.base) {
      const edit = capture(['gh', 'pr', 'edit', pr.url, '--repo', ctx.repo, '--base', config.base]);
      if (edit.code !== 0)
        throw new Error(`mise à jour de la PR finale impossible : ${oneLine(edit.stderr)}`);
      pr = { ...pr, baseRefName: config.base };
    }
    if (!pr) {
      const bodyPath = join(config.logDir, 'pr-body-final.md');
      mkdirSync(config.logDir, { recursive: true });
      writeFileSync(bodyPath, buildFinalPrBody(ctx, finalBranch), 'utf8');
      const create = ghCreatePr(ctx, {
        base: config.base,
        head: finalBranch,
        title: 'Audit 2026-12-22 — intégration finale',
        bodyFile: bodyPath,
      });
      if (create.code !== 0) {
        throw new Error(
          `création de la PR finale impossible : ${oneLine(create.stderr || create.stdout)}`,
        );
      }
      pr = findOpenPr(ctx, finalBranch);
      if (!pr) {
        const fallback = create.stdout.trim().split('\n').at(-1)?.trim() ?? '';
        if (fallback.startsWith('http')) {
          pr = { number: 0, url: fallback, baseRefName: config.base };
        } else {
          throw new Error('PR finale créée mais introuvable par gh pr list');
        }
      }
    }
    emit(config, {
      kind: 'final',
      status: 'done',
      branch: finalBranch,
      base: config.base,
      pr: pr.url,
      detail: `PR finale : ${pr.url}`,
    });
    log(`PR d'intégration finale : ${pr.url}`);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    emit(config, {
      kind: 'final',
      status: 'failed',
      branch: finalBranch,
      base: config.base,
      detail: oneLine(detail),
    });
    throw error;
  }
}

async function startDashboard(ctx: Ctx): Promise<void> {
  if (ctx.opts.noDashboard) return;
  const { config } = ctx;
  const url = `http://127.0.0.1:${config.dashboardPort}/state.json`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
    if (response.ok) {
      log(`tableau de bord déjà actif : http://127.0.0.1:${config.dashboardPort}`);
      return;
    }
  } catch {
    // pas encore de tableau de bord : on en démarre un.
  }
  mkdirSync(config.logDir, { recursive: true });
  const logFile = join(config.logDir, 'dashboard.log');
  const fd = openSync(logFile, 'a');
  const child = spawnChild('bun', [config.dashboardFile], {
    cwd: config.root,
    env: {
      ...process.env,
      AUDIT_PLAN: config.planFile,
      AUDIT_STATE_FILE: config.stateFile,
      AUDIT_LOGDIR: config.logDir,
      AUDIT_DASHBOARD_PORT: String(config.dashboardPort),
      AUDIT_BASE: config.base,
      AUDIT_WAVE_PREFIX: config.wavePrefix,
      AUDIT_TASK_PREFIX: config.taskBranchPrefix,
    },
    stdio: ['ignore', fd, fd],
  });
  closeSync(fd);
  dashboardChild = child;
  child.on('exit', () => {
    if (dashboardChild === child) dashboardChild = null;
  });
  await sleep(400);
  if (child.exitCode !== null) {
    warn(`tableau de bord indisponible (port ${config.dashboardPort} occupé ?) — voir ${logFile}`);
    return;
  }
  log(`tableau de bord : http://127.0.0.1:${config.dashboardPort} (état : ${config.stateFile})`);
}

function stopDashboard(): void {
  if (!dashboardChild) return;
  if (dashboardChild.exitCode === null) dashboardChild.kill();
  dashboardChild = null;
}

function acquireLock(config: AuditConfig): void {
  mkdirSync(config.logDir, { recursive: true });
  const path = join(config.logDir, 'run.lock');
  if (existsSync(path)) {
    const existing = Number(readFileSync(path, 'utf8').trim());
    if (Number.isInteger(existing) && existing > 0) {
      try {
        process.kill(existing, 0);
        throw new Error(`un autre lanceur est déjà actif (PID ${existing})`);
      } catch (error) {
        if (error instanceof Error && error.message.includes('déjà actif')) throw error;
      }
    }
    unlinkSync(path);
  }
  writeFileSync(path, `${process.pid}\n`, 'utf8');
  lockPath = path;
}

function releaseLock(): void {
  if (!lockPath) return;
  try {
    unlinkSync(lockPath);
  } catch {
    // déjà supprimé
  }
  lockPath = null;
}

function preflight(ctx: Ctx): void {
  const { config } = ctx;
  const binaries = ['opencode', 'git', 'docker', 'timeout', 'gh', 'bun'];
  for (const binary of binaries) {
    if (!Bun.which(binary)) throw new Error(`binaire absent : ${binary}`);
  }
  if (!existsSync(join(config.root, '.env'))) {
    throw new Error('.env absent à la racine : copie .env.example et renseigne-le');
  }
  if (!existsSync(config.promptFile)) {
    throw new Error(`prompt de session introuvable : ${config.promptFile}`);
  }
  if (git(config, ['rev-parse', '--is-inside-work-tree']).code !== 0) {
    throw new Error(`pas un dépôt git : ${config.root}`);
  }
  if (!branchExists(config, config.base)) {
    throw new Error(`branche de base absente : ${config.base}`);
  }
  const trackedDirty = git(config, ['status', '--porcelain', '--untracked-files=no']).stdout.trim();
  if (trackedDirty && !ctx.opts.allowDirty) {
    throw new Error(
      `arbre de travail non propre (fichiers suivis modifiés) : ${oneLine(trackedDirty)} ; commit ou stash, ou --allow-dirty`,
    );
  }
  const auth = capture(['gh', 'auth', 'status']);
  if (auth.code !== 0) {
    throw new Error(`gh non authentifié : ${oneLine(auth.stderr || auth.stdout)}`);
  }
}

function loadAttemptCounters(ctx: Ctx): void {
  const { config } = ctx;
  if (!existsSync(config.stateFile)) return;
  const events = parseStateFile(readFileSync(config.stateFile, 'utf8'));
  for (const event of events) {
    if (event.kind !== 'task' || typeof event.issue !== 'number') continue;
    if (typeof event.attempt !== 'number') continue;
    const current = ctx.attemptMax.get(event.issue) ?? 0;
    if (event.attempt > current) ctx.attemptMax.set(event.issue, event.attempt);
  }
}

function applyResets(ctx: Ctx): void {
  const { config, opts } = ctx;
  for (const issue of opts.resetIssues) {
    const task = ctx.plan.tasks.find((candidate) => candidate.issue === issue);
    if (!task) throw new Error(`--reset-issue : issue #${issue} absente du plan`);
    if (hasMarker(markerPath(config, 'task', issue))) {
      throw new Error(
        `--reset-issue : l'issue #${issue} est déjà livrée ; supprime explicitement son marqueur pour la refaire`,
      );
    }
    log(`réinitialisation de l'issue #${issue} (worktree et branche locale)`);
    removeWorktree(config, taskWorktree(config, task));
    deleteLocalBranch(config, task.branch);
    const sessionMarker = markerPath(config, 'session', issue);
    if (existsSync(sessionMarker)) unlinkSync(sessionMarker);
    const taskMarker = markerPath(config, 'task', issue);
    if (existsSync(taskMarker)) unlinkSync(taskMarker);
  }
}

function parsePositive(value: string | undefined, option: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`${option} attend un entier positif, reçu « ${value ?? ''} »`);
  }
  return parsed;
}

function parseOptions(argv: string[]): CliOptions {
  const envTimeout = process.env.AUDIT_SESSION_TIMEOUT;
  const envParallel = process.env.AUDIT_PARALLEL;
  const options: CliOptions = {
    dryRun: false,
    resume: false,
    keep: false,
    allowDirty: false,
    noDashboard: false,
    noFinalPr: false,
    parallel: envParallel ? parsePositive(envParallel, 'AUDIT_PARALLEL') : 4,
    sessionTimeout: envTimeout ? parsePositive(envTimeout, 'AUDIT_SESSION_TIMEOUT') : 10800,
    resetIssues: new Set<number>(),
    help: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = argv[index + 1];
    switch (arg) {
      case '--dry-run':
        options.dryRun = true;
        break;
      case '--resume':
        options.resume = true;
        break;
      case '--keep':
        options.keep = true;
        break;
      case '--allow-dirty':
        options.allowDirty = true;
        break;
      case '--no-dashboard':
        options.noDashboard = true;
        break;
      case '--no-final-pr':
        options.noFinalPr = true;
        break;
      case '--parallel':
        if (!next) throw new Error('--parallel attend une valeur');
        options.parallel = parsePositive(next, '--parallel');
        index += 1;
        break;
      case '--session-timeout':
        if (!next) throw new Error('--session-timeout attend une valeur');
        options.sessionTimeout = parsePositive(next, '--session-timeout');
        index += 1;
        break;
      case '--reset-issue': {
        if (!next) throw new Error('--reset-issue attend un numéro d’issue');
        const issue = parsePositive(next, '--reset-issue');
        options.resetIssues.add(issue);
        index += 1;
        break;
      }
      case '-h':
      case '--help':
        options.help = true;
        break;
      default:
        throw new Error(`option inconnue : ${arg ?? ''}`);
    }
  }
  return options;
}

function usage(): string {
  return `Usage : bun scripts/audit/run.ts [options]

Lance les 48 issues de l'audit 2026-12-22 en vagues parallèles empilées.
Chaque session OpenCode travaille dans son worktree, suit le flux SDLC AIDD
(plan -> executor -> assert -> review), commit, puis le lanceur ouvre la PR.

  --dry-run              Affiche le plan et les branches sans rien créer ni lancer
  --resume               Reprend le plan : ignore les tâches/vagues déjà livrées, relance
                         les tâches en échec (comportement par défaut, idempotent)
  --reset-issue N        Supprime le worktree et la branche locale d'une issue non livrée
                         avant de la relancer (répétable)
  --parallel N           Sessions simultanées par vague (défaut 4, env AUDIT_PARALLEL)
  --session-timeout N    Timeout d'une session en secondes (défaut 10800)
  --keep                 Conserve les worktrees après succès
  --allow-dirty          Autorise des fichiers suivis modifiés dans le dépôt racine
  --no-dashboard         Ne démarre pas le tableau de bord local
  --no-final-pr          N'ouvre pas la PR d'intégration finale vers la base
  -h, --help             Affiche cette aide

Variables : AUDIT_PLAN, AUDIT_BASE (main), AUDIT_WAVE_PREFIX (audit/wave),
AUDIT_TASK_PREFIX (audit/issue), AUDIT_WT_ROOT, AUDIT_LOGDIR, AUDIT_STATE_FILE,
AUDIT_MARKERS_DIR, AUDIT_PROMPT_FILE, AUDIT_COMPOSE_PROJECT (hexamap),
AUDIT_DASHBOARD_PORT (7778), AUDIT_REPO, AUDIT_MODEL, AUDIT_SESSION_TIMEOUT.`;
}

function printDryRun(plan: AuditPlan, config: AuditConfig, opts: CliOptions): void {
  log(`plan : ${plan.tasks.length} tâches, ${plan.waves.length} vagues, base ${plan.base}`);
  log(`worktrees : ${config.wtRoot}`);
  log(`journaux/état : ${config.logDir} (state : ${config.stateFile})`);
  log(`parallélisme : ${opts.parallel} session(s) par vague, timeout ${opts.sessionTimeout}s`);
  for (const wave of plan.waves) {
    log(
      `vague ${wave.wave} — base ${wave.base} → intégration ${wave.branch} (${wave.tasks.length} tâches parallèles)`,
    );
    for (const task of wave.tasks) {
      console.log(
        `  #${task.issue} [${task.category}/${task.severity}/${task.effort}] ${task.title}\n    branche ${task.branch} → PR base ${task.base}`,
      );
    }
  }
  log('dry-run : aucune écriture, aucun worktree, aucune session, aucune PR.');
}

async function main(): Promise<number> {
  const config = loadConfig();
  let opts: CliOptions;
  try {
    opts = parseOptions(process.argv.slice(2));
  } catch (error) {
    warn(error instanceof Error ? error.message : String(error));
    console.error(usage());
    return 2;
  }
  if (opts.help) {
    console.log(usage());
    return 0;
  }
  const plan = parsePlanText(readFileSync(config.planFile, 'utf8'), {
    base: config.base,
    wavePrefix: config.wavePrefix,
    taskBranchPrefix: config.taskBranchPrefix,
  });
  if (opts.dryRun) {
    printDryRun(plan, config, opts);
    return 0;
  }

  const ctx: Ctx = {
    config,
    plan,
    opts,
    repo: resolveRepo(config),
    attemptMax: new Map<number, number>(),
  };

  try {
    preflight(ctx);
    mkdirSync(config.logDir, { recursive: true });
    mkdirSync(config.markersDir, { recursive: true });
    mkdirSync(config.wtRoot, { recursive: true });
    acquireLock(config);
    await ensureDbService(config);
    loadAttemptCounters(ctx);
    applyResets(ctx);

    for (const task of plan.tasks) {
      if (!hasMarker(markerPath(config, 'task', task.issue))) {
        emit(config, {
          kind: 'task',
          wave: task.wave,
          issue: task.issue,
          status: 'queued',
          branch: task.branch,
          base: task.base,
          detail: `vague ${task.wave} — en attente`,
        });
      }
    }
    for (const wave of plan.waves) {
      if (!hasMarker(markerPath(config, 'wave', wave.wave))) {
        emit(config, {
          kind: 'wave',
          wave: wave.wave,
          status: 'queued',
          branch: wave.branch,
          base: wave.base,
          detail: `en attente (${wave.tasks.length} tâches parallèles)`,
        });
      }
    }

    await startDashboard(ctx);

    for (const wave of plan.waves) {
      if (hasMarker(markerPath(config, 'wave', wave.wave))) {
        log(`vague ${wave.wave} déjà intégrée : ignorée`);
        continue;
      }
      if (!branchExists(config, config.base)) {
        throw new Error(`branche de base absente : ${config.base}`);
      }
      if (wave.wave > 1) {
        if (!branchExists(config, wave.base)) {
          throw new Error(`branche de base de vague absente : ${wave.base}`);
        }
        ensureRemoteBranch(config, wave.base);
      }

      emit(config, {
        kind: 'wave',
        wave: wave.wave,
        status: 'running',
        branch: wave.branch,
        base: wave.base,
        detail: `lancement des tâches (parallèle max ${opts.parallel})`,
      });
      const remaining = wave.tasks.filter(
        (task) => !hasMarker(markerPath(config, 'task', task.issue)),
      );
      if (remaining.length > 0) {
        log(
          `vague ${wave.wave} : ${remaining.length}/${wave.tasks.length} tâche(s) à exécuter (parallèle max ${opts.parallel})`,
        );
        await runPool(ctx, wave, remaining);
      }
      const failed = wave.tasks.filter(
        (task) => !hasMarker(markerPath(config, 'task', task.issue)),
      );
      if (failed.length > 0) {
        const issues = failed.map((task) => `#${task.issue}`).join(', ');
        const detail = `tâches non livrées : ${issues}`;
        warn(`vague ${wave.wave} incomplète — ${detail}`);
        emit(config, {
          kind: 'wave',
          wave: wave.wave,
          status: 'failed',
          branch: wave.branch,
          base: wave.base,
          detail,
        });
        return 1;
      }

      log(`vague ${wave.wave} : intégration des ${wave.tasks.length} tâches dans ${wave.branch}`);
      const integrated = await integrateWave(ctx, wave);
      if (!integrated) return 1;
    }

    if (!opts.noFinalPr) {
      await ensureFinalPr(ctx);
    }
    log('toutes les vagues sont livrées et intégrées.');
    return 0;
  } finally {
    stopDashboard();
    releaseLock();
  }
}

process.on('exit', () => {
  stopDashboard();
  releaseLock();
});

try {
  process.exitCode = await main();
} catch (error) {
  warn(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
