#!/usr/bin/env bun
/**
 * Tableau de bord local du lanceur d'audit Hexamap.
 *
 * Lit le plan (`AUDIT_PLAN`), le journal d'événements JSONL (`AUDIT_STATE_FILE`)
 * et les marqueurs (`AUDIT_MARKERS_DIR`) à chaque requête. Aucune écriture,
 * aucune connexion externe ; écoute uniquement sur 127.0.0.1.
 *
 *   bun scripts/audit/dashboard.ts
 *   → http://127.0.0.1:7778
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type AuditPlan,
  type AuditTask,
  loadConfig,
  parsePlanText,
  parseStateFile,
  type StateEvent,
} from './lib';

interface TaskAccumulator {
  status: string;
  attempt: number | null;
  startedAt: number | null;
  endedAt: number | null;
  detail: string;
  log: string | null;
  pr: string | null;
  durationMs: number | null;
}

interface WaveAccumulator {
  status: string;
  startedAt: number | null;
  endedAt: number | null;
  detail: string;
  log: string | null;
}

interface TaskView extends AuditTask {
  status: string;
  attempt: number | null;
  startedAt: string | null;
  endedAt: string | null;
  detail: string;
  log: string | null;
  pr: string | null;
  durationMs: number | null;
}

interface WaveView {
  wave: number;
  base: string;
  branch: string;
  status: string;
  startedAt: string | null;
  endedAt: string | null;
  detail: string;
  log: string | null;
  tasks: TaskView[];
  done: number;
  total: number;
}

interface FinalView {
  status: string;
  detail: string;
  pr: string | null;
}

interface Counts {
  done: number;
  running: number;
  queued: number;
  failed: number;
  total: number;
  wavesDone: number;
  wavesTotal: number;
}

interface DashboardState {
  generatedAt: string;
  updatedAt: string | null;
  port: number;
  stateFile: string;
  planFile: string;
  events: number;
  counts: Counts;
  waves: WaveView[];
  final: FinalView | null;
}

const config = loadConfig();
const plan: AuditPlan = parsePlanText(readFileSync(config.planFile, 'utf8'), {
  base: config.base,
  wavePrefix: config.wavePrefix,
  taskBranchPrefix: config.taskBranchPrefix,
});

const ACTIVE_WAVE_STATUSES = new Set(['running', 'integrating', 'verifying']);

function readStateEvents(): StateEvent[] {
  if (!existsSync(config.stateFile)) return [];
  try {
    return parseStateFile(readFileSync(config.stateFile, 'utf8'));
  } catch {
    return [];
  }
}

function toIso(epochMs: number | null): string | null {
  return epochMs === null ? null : new Date(epochMs).toISOString();
}

function emptyTaskAccumulator(): TaskAccumulator {
  return {
    status: 'queued',
    attempt: null,
    startedAt: null,
    endedAt: null,
    detail: '',
    log: null,
    pr: null,
    durationMs: null,
  };
}

function emptyWaveAccumulator(): WaveAccumulator {
  return { status: 'queued', startedAt: null, endedAt: null, detail: '', log: null };
}

function applyTaskEvent(accumulator: TaskAccumulator, event: StateEvent): void {
  accumulator.status = event.status;
  if (typeof event.attempt === 'number') accumulator.attempt = event.attempt;
  if (event.detail) accumulator.detail = event.detail;
  if (event.log) accumulator.log = event.log;
  if (event.pr) accumulator.pr = event.pr;
  if (typeof event.durationMs === 'number') accumulator.durationMs = event.durationMs;
  if (event.status === 'running') {
    accumulator.startedAt = event.ts;
    accumulator.endedAt = null;
  } else if (event.status === 'queued') {
    accumulator.startedAt = null;
    accumulator.endedAt = null;
  } else if (event.status === 'done' || event.status === 'failed') {
    accumulator.endedAt = event.ts;
  }
}

function applyWaveEvent(accumulator: WaveAccumulator, event: StateEvent): void {
  accumulator.status = event.status;
  if (event.detail) accumulator.detail = event.detail;
  if (event.log) accumulator.log = event.log;
  if (
    event.status === 'running' ||
    event.status === 'integrating' ||
    event.status === 'verifying'
  ) {
    if (accumulator.startedAt === null) accumulator.startedAt = event.ts;
  }
  if (event.status === 'done' || event.status === 'failed') accumulator.endedAt = event.ts;
  if (event.status === 'queued') {
    accumulator.startedAt = null;
    accumulator.endedAt = null;
  }
}

function readMarker(path: string): Record<string, unknown> | null {
  if (!existsSync(path)) return null;
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
    if (typeof parsed !== 'object' || parsed === null) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function buildState(): DashboardState {
  const events = readStateEvents();
  const taskAccumulators = new Map<number, TaskAccumulator>();
  const waveAccumulators = new Map<number, WaveAccumulator>();
  let finalView: FinalView | null = null;
  let lastAt = 0;

  for (const event of events) {
    lastAt = Math.max(lastAt, event.ts);
    if (event.kind === 'task' && typeof event.issue === 'number') {
      const accumulator = taskAccumulators.get(event.issue) ?? emptyTaskAccumulator();
      applyTaskEvent(accumulator, event);
      taskAccumulators.set(event.issue, accumulator);
    } else if (event.kind === 'wave' && typeof event.wave === 'number') {
      const accumulator = waveAccumulators.get(event.wave) ?? emptyWaveAccumulator();
      applyWaveEvent(accumulator, event);
      waveAccumulators.set(event.wave, accumulator);
    } else if (event.kind === 'final') {
      finalView = {
        status: event.status,
        detail: event.detail ?? '',
        pr: event.pr ?? null,
      };
    }
  }

  const waves: WaveView[] = plan.waves.map((wave) => {
    const waveAcc = waveAccumulators.get(wave.wave) ?? emptyWaveAccumulator();
    const waveMarker = readMarker(join(config.markersDir, `wave-${wave.wave}.ok`));
    if (waveMarker && waveAcc.status !== 'done') {
      waveAcc.status = 'done';
      waveAcc.detail = waveAcc.detail || `intégrée (${wave.branch})`;
    }
    const tasks: TaskView[] = wave.tasks.map((task) => {
      const acc = taskAccumulators.get(task.issue) ?? emptyTaskAccumulator();
      const taskMarker = readMarker(join(config.markersDir, `task-${task.issue}.ok`));
      if (taskMarker && acc.status !== 'done') {
        acc.status = 'done';
        if (typeof taskMarker.pr === 'string') acc.pr = taskMarker.pr;
        acc.detail = acc.detail || `PR ${acc.pr ?? ''}`.trim();
      }
      return {
        ...task,
        status: acc.status,
        attempt: acc.attempt,
        startedAt: toIso(acc.startedAt),
        endedAt: toIso(acc.endedAt),
        detail: acc.detail,
        log: acc.log,
        pr: acc.pr,
        durationMs: acc.durationMs,
      };
    });
    return {
      wave: wave.wave,
      base: wave.base,
      branch: wave.branch,
      status: waveAcc.status,
      startedAt: toIso(waveAcc.startedAt),
      endedAt: toIso(waveAcc.endedAt),
      detail: waveAcc.detail,
      log: waveAcc.log,
      tasks,
      done: tasks.filter((task) => task.status === 'done').length,
      total: tasks.length,
    };
  });

  const allTasks = waves.flatMap((wave) => wave.tasks);
  const counts: Counts = {
    done: allTasks.filter((task) => task.status === 'done').length,
    running: allTasks.filter(
      (task) =>
        task.status === 'running' ||
        task.status === 'session_done' ||
        ACTIVE_WAVE_STATUSES.has(task.status),
    ).length,
    queued: allTasks.filter((task) => task.status === 'queued').length,
    failed: allTasks.filter((task) => task.status === 'failed').length,
    total: allTasks.length,
    wavesDone: waves.filter((wave) => wave.status === 'done').length,
    wavesTotal: waves.length,
  };

  return {
    generatedAt: new Date().toISOString(),
    updatedAt: toIso(lastAt || null),
    port: config.dashboardPort,
    stateFile: config.stateFile,
    planFile: config.planFile,
    events: events.length,
    counts,
    waves,
    final: finalView,
  };
}

function findLatestLog(events: StateEvent[], kind: 'task' | 'wave', id: number): string | null {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (!event) continue;
    if (event.kind !== kind) continue;
    if (kind === 'task' && event.issue !== id) continue;
    if (kind === 'wave' && event.wave !== id) continue;
    if (event.log) return event.log;
  }
  return null;
}

function tailLog(path: string): string | null {
  try {
    const raw = readFileSync(path, 'utf8');
    const lines = raw.split(/\r?\n/);
    if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
    return lines.slice(-80).join('\n');
  } catch {
    return null;
  }
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function textResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function renderHtml(): string {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Audit Hexamap — suivi des sessions</title>
<style>
  :root {
    color-scheme: light dark;
    --bg: #f4f2ec;
    --panel: #fffdf8;
    --panel-2: #efebe1;
    --ink: #1d1c18;
    --muted: #6a655a;
    --line: #dcd6c8;
    --queued: #7d776a;
    --queued-bg: #e8e4da;
    --running: #8a6106;
    --running-bg: #f4e6bf;
    --done: #2b6b47;
    --done-bg: #dcefe2;
    --failed: #a1352b;
    --failed-bg: #f6deda;
    --accent: #36567f;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #111310;
      --panel: #191b17;
      --panel-2: #20231e;
      --ink: #e9e7dd;
      --muted: #9d978a;
      --line: #2d3029;
      --queued: #aba596;
      --queued-bg: #262922;
      --running: #e2b65a;
      --running-bg: #3a2f14;
      --done: #80c99c;
      --done-bg: #17301f;
      --failed: #e98b81;
      --failed-bg: #3a1b18;
      --accent: #9db8de;
    }
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  body {
    background: var(--bg);
    color: var(--ink);
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    font-size: 14px;
    line-height: 1.45;
  }
  .shell { width: min(1320px, calc(100% - 32px)); margin: 0 auto; }
  header.site {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 18px;
    flex-wrap: wrap;
    padding: 26px 0 14px;
    border-bottom: 1px solid var(--line);
  }
  .kicker { margin: 0; color: var(--muted); font-size: 11px; letter-spacing: .12em; text-transform: uppercase; }
  h1 { margin: 2px 0 0; font-size: 22px; letter-spacing: -.01em; }
  .meta { display: flex; gap: 14px; flex-wrap: wrap; align-items: center; color: var(--muted); font-size: 12px; }
  .meta strong { color: var(--ink); font-weight: 600; }
  .health { padding: 2px 8px; border-radius: 999px; font-size: 11px; letter-spacing: .06em; text-transform: uppercase; background: var(--queued-bg); color: var(--queued); }
  .health.ok { background: var(--done-bg); color: var(--done); }
  .health.bad { background: var(--failed-bg); color: var(--failed); }
  .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin: 18px 0 22px; }
  .stat { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; }
  .stat-label { color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: .08em; }
  .stat-value { font-size: 22px; font-weight: 650; margin-top: 2px; font-variant-numeric: tabular-nums; }
  .stat.done .stat-value { color: var(--done); }
  .stat.running .stat-value { color: var(--running); }
  .stat.failed .stat-value { color: var(--failed); }
  .overall { height: 10px; background: var(--panel-2); border: 1px solid var(--line); border-radius: 999px; overflow: hidden; margin: 6px 0 4px; }
  .overall-fill { height: 100%; background: var(--accent); border-radius: 999px; transition: width .3s ease; }
  .overall-caption { color: var(--muted); font-size: 12px; margin: 0 0 20px; }
  .wave { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 15px 16px 17px; margin-bottom: 16px; }
  .wave-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 4px; }
  .wave-title { display: flex; align-items: baseline; gap: 9px; flex-wrap: wrap; }
  .wave-num { font-size: 11px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); border: 1px solid var(--line); border-radius: 999px; padding: 2px 9px; }
  .wave-title h2 { margin: 0; font-size: 17px; font-weight: 600; letter-spacing: -.01em; }
  .wave-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .branch { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; color: var(--muted); word-break: break-all; }
  .state { padding: 2px 8px; border-radius: 999px; font-size: 10px; letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; background: var(--queued-bg); color: var(--queued); }
  .state.running, .state.integrating, .state.verifying, .state.session_done { background: var(--running-bg); color: var(--running); }
  .state.done { background: var(--done-bg); color: var(--done); }
  .state.failed { background: var(--failed-bg); color: var(--failed); }
  .wave-note { color: var(--muted); font-size: 12px; margin: 0 0 12px; }
  .wave-progress { height: 7px; background: var(--panel-2); border: 1px solid var(--line); border-radius: 999px; overflow: hidden; margin-bottom: 12px; }
  .wave-progress-fill { height: 100%; background: var(--done); border-radius: 999px; }
  .tasks { display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 10px; }
  .task { background: var(--panel-2); border: 1px solid var(--line); border-radius: 9px; padding: 10px 11px; display: flex; flex-direction: column; gap: 7px; min-width: 0; }
  .task.failed { border-color: var(--failed); }
  .task-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
  .task-title { margin: 0; font-size: 13px; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
  .task-title a { color: var(--ink); text-decoration: none; }
  .task-title a:hover { color: var(--accent); text-decoration: underline; }
  .chips { display: flex; gap: 5px; flex-wrap: wrap; }
  .chip { border: 1px solid var(--line); border-radius: 999px; padding: 1px 7px; font-size: 10px; color: var(--muted); white-space: nowrap; }
  .chip.major { color: var(--failed); border-color: var(--failed-bg); }
  .chip.minor { color: var(--queued); }
  .task-line { margin: 0; color: var(--muted); font-size: 11px; overflow-wrap: anywhere; }
  .task-line code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; color: var(--ink); }
  .task-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .pr-link { color: var(--accent); font-size: 12px; font-weight: 600; text-decoration: none; }
  .pr-link:hover { text-decoration: underline; }
  .log-btn { border: 1px solid var(--line); background: var(--panel); color: var(--ink); border-radius: 6px; padding: 3px 8px; font: inherit; font-size: 11px; cursor: pointer; }
  .log-btn:hover { border-color: var(--accent); color: var(--accent); }
  .log { margin: 0; padding: 8px; max-height: 300px; overflow: auto; background: var(--bg); border: 1px solid var(--line); border-radius: 6px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; line-height: 1.4; white-space: pre-wrap; word-break: break-word; }
  .empty { color: var(--muted); text-align: center; padding: 24px 0; }
  .final-box { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; margin-bottom: 16px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  footer { border-top: 1px solid var(--line); padding: 13px 0 26px; color: var(--muted); font-size: 11px; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; word-break: break-all; }
  @media (max-width: 620px) {
    .shell { width: calc(100% - 20px); }
    header.site { padding-top: 18px; }
    .wave { padding: 12px 11px 14px; }
    .tasks { grid-template-columns: 1fr; }
  }
  @media (prefers-reduced-motion: reduce) {
    .overall-fill { transition: none; }
  }
</style>
</head>
<body>
<div class="shell">
  <header class="site">
    <div>
      <p class="kicker">Hexamap · audit 2026-12-22</p>
      <h1>Suivi des sessions</h1>
    </div>
    <div class="meta">
      <span>Port <strong id="port">${config.dashboardPort}</strong></span>
      <span>Dernier événement <strong id="updated">—</strong></span>
      <span id="health" class="health">connexion…</span>
    </div>
  </header>
  <div id="summary"></div>
  <div class="overall" role="progressbar" aria-label="Avancement global" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="overall">
    <div class="overall-fill" id="overall-fill" style="width:0%"></div>
  </div>
  <p class="overall-caption" id="overall-caption">Chargement…</p>
  <div id="final"></div>
  <main id="app"><p class="empty">Chargement…</p></main>
  <footer>
    Lecture de <code id="state-file">—</code> et du plan <code id="plan-file">—</code> à chaque requête · rafraîchi toutes les 2 s · 127.0.0.1:${config.dashboardPort}
  </footer>
</div>
<script>
(function () {
  var STATUS_LABELS = {
    queued: 'en attente',
    running: 'en cours',
    session_done: 'session validée',
    verifying: 'vérification',
    integrating: 'intégration',
    done: 'terminé',
    failed: 'échec'
  };
  var openLogs = new Set();
  var logCache = new Map();
  var current = null;

  function esc(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad(value) { return value < 10 ? '0' + value : String(value); }

  function duration(startIso, endIso) {
    if (!startIso) return '—';
    var start = new Date(startIso).getTime();
    var end = endIso ? new Date(endIso).getTime() : Date.now();
    var seconds = Math.max(0, Math.round((end - start) / 1000));
    if (seconds < 60) return seconds + ' s';
    var minutes = Math.floor(seconds / 60);
    if (minutes < 60) return minutes + ' min ' + pad(seconds % 60) + ' s';
    var hours = Math.floor(minutes / 60);
    return hours + ' h ' + pad(minutes % 60) + ' min';
  }

  function statusLabel(status) { return STATUS_LABELS[status] || status; }

  function logKey(kind, id) { return kind + '::' + id; }

  function renderLogBlock(kind, id) {
    var key = logKey(kind, id);
    if (!openLogs.has(key)) return '';
    var cached = logCache.get(key);
    return '<pre class="log" data-log-key="' + esc(key) + '">' + esc(cached === undefined ? 'Chargement…' : cached) + '</pre>';
  }

  function renderSummary(state) {
    var counts = state.counts;
    var percent = counts.total > 0 ? Math.round((counts.done / counts.total) * 100) : 0;
    document.getElementById('summary').innerHTML = ''
      + '<div class="summary">'
      + '<div class="stat done"><div class="stat-label">Terminées</div><div class="stat-value">' + counts.done + ' / ' + counts.total + '</div></div>'
      + '<div class="stat running"><div class="stat-label">En cours</div><div class="stat-value">' + counts.running + '</div></div>'
      + '<div class="stat"><div class="stat-label">En attente</div><div class="stat-value">' + counts.queued + '</div></div>'
      + '<div class="stat failed"><div class="stat-label">Échecs</div><div class="stat-value">' + counts.failed + '</div></div>'
      + '<div class="stat"><div class="stat-label">Vagues intégrées</div><div class="stat-value">' + counts.wavesDone + ' / ' + counts.wavesTotal + '</div></div>'
      + '</div>';
    document.getElementById('overall-fill').style.width = percent + '%';
    document.getElementById('overall').setAttribute('aria-valuenow', String(percent));
    document.getElementById('overall-caption').textContent = counts.done + ' / ' + counts.total + ' tâches terminées · ' + percent + ' %';
  }

  function renderFinal(state) {
    var box = document.getElementById('final');
    if (!state.final) {
      box.innerHTML = '';
      return;
    }
    var cls = state.final.status === 'done' ? 'done' : state.final.status === 'failed' ? 'failed' : 'running';
    box.innerHTML = '<div class="final-box">'
      + '<span class="state ' + esc(cls) + '">PR finale · ' + esc(statusLabel(state.final.status)) + '</span>'
      + (state.final.pr ? '<a class="pr-link" href="' + esc(state.final.pr) + '" target="_blank" rel="noopener">' + esc(state.final.pr) + '</a>' : '')
      + (state.final.detail ? '<span class="task-line">' + esc(state.final.detail) + '</span>' : '')
      + '</div>';
  }

  function renderTask(task) {
    var key = logKey('task', task.issue);
    var open = openLogs.has(key);
    var canLog = Boolean(task.log);
    return '<article class="task' + (task.status === 'failed' ? ' failed' : '') + '">'
      + '<div class="task-top">'
      + '<h3 class="task-title"><a href="https://github.com/Raumain/hexamap/issues/' + encodeURIComponent(String(task.issue)) + '" target="_blank" rel="noopener">#' + esc(task.issue) + ' · ' + esc(task.title) + '</a></h3>'
      + '<span class="state ' + esc(task.status) + '">' + esc(statusLabel(task.status)) + '</span>'
      + '</div>'
      + '<div class="chips">'
      + '<span class="chip">' + esc(task.category) + '</span>'
      + '<span class="chip ' + esc(task.severity) + '">' + esc(task.severity) + '</span>'
      + '<span class="chip">effort ' + esc(task.effort) + '</span>'
      + (task.attempt ? '<span class="chip">tentative ' + esc(task.attempt) + '</span>' : '')
      + '</div>'
      + '<p class="task-line">branche <code>' + esc(task.branch) + '</code> → PR <code>' + esc(task.base) + '</code></p>'
      + (task.startedAt ? '<p class="task-line">durée : ' + esc(duration(task.startedAt, task.endedAt)) + '</p>' : '')
      + (task.detail ? '<p class="task-line">' + esc(task.detail) + '</p>' : '')
      + '<div class="task-actions">'
      + (task.pr ? '<a class="pr-link" href="' + esc(task.pr) + '" target="_blank" rel="noopener">Voir la PR</a>' : '')
      + (canLog ? '<button type="button" class="log-btn" data-kind="task" data-id="' + esc(task.issue) + '">' + (open ? 'Masquer le journal' : 'Voir le journal') + '</button>' : '')
      + '</div>'
      + renderLogBlock('task', task.issue)
      + '</article>';
  }

  function renderWave(wave) {
    var percent = wave.total > 0 ? Math.round((wave.done / wave.total) * 100) : 0;
    var key = logKey('wave', wave.wave);
    var open = openLogs.has(key);
    return '<section class="wave">'
      + '<header class="wave-head">'
      + '<div class="wave-title"><span class="wave-num">Vague ' + esc(wave.wave) + '</span><h2>' + wave.done + ' / ' + wave.total + ' tâches</h2></div>'
      + '<div class="wave-meta">'
      + '<span class="state ' + esc(wave.status) + '">intégration · ' + esc(statusLabel(wave.status)) + '</span>'
      + '<span class="branch">' + esc(wave.base) + ' → ' + esc(wave.branch) + '</span>'
      + '</div></header>'
      + '<p class="wave-note">Tâches exécutées en parallèle sur des fichiers disjoints · base <code>' + esc(wave.base) + '</code> · PRs ciblant cette base</p>'
      + '<div class="wave-progress"><div class="wave-progress-fill" style="width:' + percent + '%"></div></div>'
      + (wave.detail ? '<p class="task-line">' + esc(wave.detail) + '</p>' : '')
      + '<div class="task-actions" style="margin-bottom:10px">'
      + (wave.log ? '<button type="button" class="log-btn" data-kind="wave" data-id="' + esc(wave.wave) + '">' + (open ? 'Masquer le journal d’intégration' : 'Voir le journal d’intégration') + '</button>' : '')
      + '</div>'
      + renderLogBlock('wave', wave.wave)
      + '<div class="tasks">' + wave.tasks.map(renderTask).join('') + '</div>'
      + '</section>';
  }

  function render() {
    var app = document.getElementById('app');
    if (!current) return;
    if (!current.waves || current.waves.length === 0) {
      app.innerHTML = '<p class="empty">Plan vide.</p>';
      return;
    }
    app.innerHTML = current.waves.map(renderWave).join('');
  }

  function setHealth(ok, text) {
    var element = document.getElementById('health');
    element.textContent = text;
    element.className = 'health ' + (ok ? 'ok' : 'bad');
  }

  function formatDate(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'medium' });
  }

  function refreshLogs() {
    if (!current) return;
    openLogs.forEach(function (key) {
      var parts = key.split('::');
      var kind = parts[0];
      var id = parts[1];
      var pane = document.querySelector('pre.log[data-log-key="' + key + '"]');
      if (!pane) return;
      fetch('/log?kind=' + encodeURIComponent(kind) + '&id=' + encodeURIComponent(id), { cache: 'no-store' })
        .then(function (response) {
          if (!response.ok) return 'Journal introuvable (' + response.status + ').';
          return response.text();
        })
        .then(function (text) {
          var value = text || '(journal vide)';
          logCache.set(key, value);
          var target = document.querySelector('pre.log[data-log-key="' + key + '"]');
          if (target) target.textContent = value;
        })
        .catch(function () {
          var target = document.querySelector('pre.log[data-log-key="' + key + '"]');
          if (target) target.textContent = 'Journal indisponible.';
        });
    });
  }

  async function poll() {
    try {
      var response = await fetch('/state.json', { cache: 'no-store' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      current = await response.json();
      document.getElementById('updated').textContent = formatDate(current.updatedAt);
      document.getElementById('state-file').textContent = current.stateFile || 'STATE_FILE non défini';
      document.getElementById('plan-file').textContent = current.planFile || '—';
      setHealth(true, 'en direct');
      renderSummary(current);
      renderFinal(current);
      render();
      refreshLogs();
    } catch (error) {
      setHealth(false, 'hors ligne');
    }
  }

  document.getElementById('app').addEventListener('click', function (event) {
    if (!event.target || !event.target.closest) return;
    var button = event.target.closest('button.log-btn');
    if (!button) return;
    var kind = button.getAttribute('data-kind');
    var id = button.getAttribute('data-id');
    if (!kind || !id) return;
    var key = logKey(kind, id);
    if (openLogs.has(key)) openLogs.delete(key);
    else openLogs.add(key);
    render();
    refreshLogs();
  });

  poll();
  setInterval(poll, 2000);
})();
</script>
</body>
</html>`;
}

function startServer(): ReturnType<typeof Bun.serve> {
  return Bun.serve({
    hostname: '127.0.0.1',
    port: config.dashboardPort,
    reusePort: false,
    development: false,
    fetch(request) {
      const url = new URL(request.url);
      if (request.method !== 'GET') return textResponse('Méthode non autorisée', 405);
      if (url.pathname === '/') {
        return new Response(renderHtml(), {
          headers: {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
          },
        });
      }
      if (url.pathname === '/state.json') return jsonResponse(buildState());
      if (url.pathname === '/log') {
        const kind = url.searchParams.get('kind');
        const rawId = url.searchParams.get('id');
        if ((kind !== 'task' && kind !== 'wave') || !rawId) {
          return textResponse('Paramètres kind=task|wave et id requis', 400);
        }
        const id = Number(rawId);
        if (!Number.isInteger(id) || id < 1) return textResponse('id invalide', 400);
        const events = readStateEvents();
        const logPath = findLatestLog(events, kind, id);
        if (!logPath) return textResponse('Aucun journal pour cette entrée', 404);
        const content = tailLog(logPath);
        if (content === null) return textResponse('Journal introuvable', 404);
        return textResponse(content);
      }
      return textResponse('Introuvable', 404);
    },
  });
}

try {
  const server = startServer();
  console.log(`Tableau de bord audit Hexamap : http://127.0.0.1:${config.dashboardPort}`);
  console.log(`Plan : ${config.planFile}`);
  console.log(`État : ${config.stateFile}`);
  console.log(`Serveur actif sur le port ${server.port ?? config.dashboardPort}.`);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string }).code;
  if (code === 'EADDRINUSE' || /EADDRINUSE|already in use|in use/i.test(message)) {
    console.error(
      `port ${config.dashboardPort} déjà utilisé — choisissez un autre port avec AUDIT_DASHBOARD_PORT=<n>`,
    );
  } else {
    console.error(`tableau de bord : démarrage impossible — ${message.split('\n')[0]}`);
  }
  process.exit(2);
}
