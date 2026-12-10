#!/usr/bin/env bun
/**
 * Tableau de bord local du lanceur de phases Hexamap.
 *
 * Variables d'environnement :
 *   STATE_FILE      chemin du TSV d'événements (optionnel)
 *   DASHBOARD_PORT  port d'écoute (défaut 7777)
 *
 * Le serveur lit le TSV à chaque requête : aucun état en mémoire, aucune
 * écriture de fichier. Il n'écoute que sur 127.0.0.1.
 *
 * Format du TSV, une ligne par événement, champs séparés par des tabulations :
 *   <epoch_seconds>\t<phase>\t<step>\t<status>\t<detail>
 */

import { readFileSync } from 'node:fs';

type StepStatus = 'queued' | 'running' | 'done' | 'failed';
type PhaseStateKey = StepStatus;
type StepKind = 'step' | 'gate' | 'pr' | 'other';

const VALID_STATUSES: ReadonlySet<string> = new Set(['queued', 'running', 'done', 'failed']);
const STATE_FILE = process.env.STATE_FILE ?? '';
const PORT = readPort(process.env.DASHBOARD_PORT);
const NAMED_STEPS = ['gate', 'pr'] as const;

interface RawEvent {
  at: number;
  phase: string;
  step: string;
  status: StepStatus;
  detail: string;
}

interface StepAccumulator {
  step: string;
  status: StepStatus;
  startedAt: number | null;
  endedAt: number | null;
  detail: string;
  log: string | null;
  lastAt: number;
}

interface StepView {
  step: string;
  kind: StepKind;
  index: number | null;
  status: StepStatus;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  detail: string;
  log: string | null;
}

interface PhaseView {
  phase: string;
  number: string | null;
  slug: string;
  branch: string | null;
  state: string;
  stateKey: PhaseStateKey;
  total: number;
  done: number;
  updatedAt: string | null;
  steps: StepView[];
}

interface DashboardState {
  generatedAt: string;
  updatedAt: string | null;
  port: number;
  stateFile: string | null;
  events: number;
  phases: PhaseView[];
}

function readPort(raw: string | undefined): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) return 7777;
  return value;
}

function readStateText(): string {
  if (!STATE_FILE) return '';
  try {
    return readFileSync(STATE_FILE, 'utf8');
  } catch {
    return '';
  }
}

function parseEvents(text: string): RawEvent[] {
  if (!text) return [];

  const lines = text.split('\n');
  const endsWithNewline = text.endsWith('\n');
  const events: RawEvent[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    // Une ligne sans saut final peut être en cours d'écriture : on l'ignore.
    if (index === lines.length - 1 && !endsWithNewline) continue;

    const raw = lines[index];
    if (raw === undefined) continue;

    let line = raw;
    if (line.endsWith('\r')) line = line.slice(0, -1);
    if (!line.trim()) continue;

    const fields = line.split('\t');
    if (fields.length < 5) continue;

    // `split` rend au moins un champ par segment : au-delà de quatre, les
    // quatre premiers existent toujours. On le vérifie tout de même pour que
    // l'invariant reste lisible au typeur.
    const [rawAt, phase, step, status] = fields;
    if (rawAt === undefined || phase === undefined || step === undefined || status === undefined) {
      continue;
    }

    const at = Number(rawAt);
    const detail = fields.slice(4).join('\t');

    if (!Number.isFinite(at) || at <= 0) continue;
    if (!phase) continue;
    if (!/^(\d+|gate|pr)$/.test(step)) continue;
    if (!VALID_STATUSES.has(status)) continue;

    events.push({ at, phase, step, status: status as StepStatus, detail });
  }

  return events;
}

function detailValue(detail: string, key: string): string | null {
  const match = detail.match(new RegExp(`(?:^|\\s)${key}=([^\\s]+)`));
  return match?.[1] ?? null;
}

function stepKind(step: string): StepKind {
  if (/^\d+$/.test(step)) return 'step';
  if (step === 'gate') return 'gate';
  if (step === 'pr') return 'pr';
  return 'other';
}

function phaseParts(phase: string): { number: string | null; slug: string } {
  const separated = phase.match(/^(\d+)[-_. ](.+)$/);
  if (separated) {
    const [, number, slug] = separated;
    // Le motif impose ces deux groupes ; le garde ne sert qu'à satisfaire le
    // typeur si le motif venait à changer.
    if (number !== undefined && slug !== undefined) return { number, slug };
  }
  if (/^\d+$/.test(phase)) return { number: phase, slug: phase };
  return { number: null, slug: phase };
}

function toIso(epochSeconds: number | null): string | null {
  if (epochSeconds === null) return null;
  return new Date(epochSeconds * 1000).toISOString();
}

function compareStep(left: StepAccumulator, right: StepAccumulator): number {
  const leftIsNumber = /^\d+$/.test(left.step);
  const rightIsNumber = /^\d+$/.test(right.step);

  if (leftIsNumber && rightIsNumber) return Number(left.step) - Number(right.step);
  if (leftIsNumber) return -1;
  if (rightIsNumber) return 1;

  const leftRank = NAMED_STEPS.indexOf(left.step as (typeof NAMED_STEPS)[number]);
  const rightRank = NAMED_STEPS.indexOf(right.step as (typeof NAMED_STEPS)[number]);
  if (leftRank >= 0 && rightRank >= 0) return leftRank - rightRank;
  if (leftRank >= 0) return -1;
  if (rightRank >= 0) return 1;

  return left.step.localeCompare(right.step, 'fr');
}

function buildPhaseView(phase: string, events: RawEvent[]): PhaseView {
  const steps = new Map<string, StepAccumulator>();
  let branch: string | null = null;
  let slug: string | null = null;

  for (const event of events) {
    const eventBranch = detailValue(event.detail, 'branch');
    if (eventBranch) branch = eventBranch;

    const eventSlug = detailValue(event.detail, 'slug');
    if (eventSlug) slug = eventSlug;

    let accumulator = steps.get(event.step);
    if (!accumulator) {
      accumulator = {
        step: event.step,
        status: 'queued',
        startedAt: null,
        endedAt: null,
        detail: '',
        log: null,
        lastAt: 0,
      };
      steps.set(event.step, accumulator);
    }

    accumulator.status = event.status;
    accumulator.lastAt = event.at;
    accumulator.detail = event.detail;

    const eventLog = detailValue(event.detail, 'log');
    if (eventLog) accumulator.log = eventLog;

    if (event.status === 'running' && accumulator.startedAt === null) {
      accumulator.startedAt = event.at;
    }
    if ((event.status === 'done' || event.status === 'failed') && accumulator.endedAt === null) {
      accumulator.endedAt = event.at;
    }
  }

  let queuedMax = 0;
  let seenMax = 0;
  for (const event of events) {
    if (!/^\d+$/.test(event.step)) continue;
    const value = Number(event.step);
    seenMax = Math.max(seenMax, value);
    if (event.status === 'queued') queuedMax = Math.max(queuedMax, value);
  }
  const total = queuedMax || seenMax;

  const ordered = [...steps.values()].sort(compareStep);
  const done = Math.min(
    total,
    ordered.filter((step) => /^\d+$/.test(step.step) && step.status === 'done').length,
  );

  const anyFailed = ordered.some((step) => step.status === 'failed');
  const allQueued = ordered.every((step) => step.status === 'queued');
  const allDone = ordered.every((step) => step.status === 'done');

  let stateKey: PhaseStateKey = 'running';
  if (anyFailed) stateKey = 'failed';
  else if (allQueued) stateKey = 'queued';
  else if (allDone) stateKey = 'done';

  const stateLabels: Record<PhaseStateKey, string> = {
    queued: 'en attente',
    running: 'en cours',
    done: 'terminé',
    failed: 'échec',
  };

  const parts = phaseParts(phase);
  const updatedAt = events.reduce((latest, event) => Math.max(latest, event.at), 0);

  return {
    phase,
    number: parts.number,
    slug: slug ?? parts.slug,
    branch,
    state: stateLabels[stateKey],
    stateKey,
    total,
    done,
    updatedAt: toIso(updatedAt || null),
    steps: ordered.map((step) => {
      const kind = stepKind(step.step);
      return {
        step: step.step,
        kind,
        index: kind === 'step' ? Number(step.step) : null,
        status: step.status,
        startedAt: toIso(step.startedAt),
        endedAt: toIso(step.endedAt),
        durationSeconds:
          step.startedAt !== null && step.endedAt !== null
            ? Math.max(0, step.endedAt - step.startedAt)
            : null,
        detail: step.detail,
        log: step.log,
      };
    }),
  };
}

function comparePhase(left: PhaseView, right: PhaseView): number {
  const leftNumber = left.number === null ? null : Number(left.number);
  const rightNumber = right.number === null ? null : Number(right.number);

  if (leftNumber !== null && rightNumber !== null) {
    if (leftNumber !== rightNumber) return leftNumber - rightNumber;
    return left.slug.localeCompare(right.slug, 'fr');
  }
  if (leftNumber !== null) return -1;
  if (rightNumber !== null) return 1;
  return left.phase.localeCompare(right.phase, 'fr');
}

function buildState(): DashboardState {
  const events = parseEvents(readStateText());
  const groups = new Map<string, RawEvent[]>();

  for (const event of events) {
    const group = groups.get(event.phase);
    if (group) group.push(event);
    else groups.set(event.phase, [event]);
  }

  const phases = [...groups.entries()]
    .map(([phase, phaseEvents]) => buildPhaseView(phase, phaseEvents))
    .sort(comparePhase);

  const lastEvent = events.reduce((latest, event) => Math.max(latest, event.at), 0);

  return {
    generatedAt: new Date().toISOString(),
    updatedAt: toIso(lastEvent || null),
    port: PORT,
    stateFile: STATE_FILE || null,
    events: events.length,
    phases,
  };
}

function findLogPath(events: RawEvent[], phase: string, step: string): string | null {
  let path: string | null = null;
  for (const event of events) {
    if (event.phase !== phase || event.step !== step) continue;
    const eventLog = detailValue(event.detail, 'log');
    if (eventLog) path = eventLog;
  }
  return path;
}

function tailLog(path: string): string | null {
  try {
    const raw = readFileSync(path, 'utf8');
    const lines = raw.split(/\r?\n/);
    if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
    return lines.slice(-40).join('\n');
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
<title>Lanceur de phases — Hexamap</title>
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
    font-size: 15px;
    line-height: 1.5;
  }
  .shell { width: min(1100px, calc(100% - 40px)); margin: 0 auto; }
  header.site {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px;
    flex-wrap: wrap;
    padding: 28px 0 16px;
    border-bottom: 1px solid var(--line);
    margin-bottom: 22px;
  }
  .kicker {
    margin: 0;
    color: var(--muted);
    font-size: 11px;
    letter-spacing: .12em;
    text-transform: uppercase;
  }
  h1 { margin: 2px 0 0; font-size: 22px; letter-spacing: -.01em; }
  .meta { display: flex; gap: 16px; flex-wrap: wrap; align-items: center; color: var(--muted); font-size: 12px; }
  .meta strong { color: var(--ink); font-weight: 600; }
  .health {
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    letter-spacing: .06em;
    text-transform: uppercase;
    background: var(--queued-bg);
    color: var(--queued);
  }
  .health.ok { background: var(--done-bg); color: var(--done); }
  .health.bad { background: var(--failed-bg); color: var(--failed); }
  main { padding-bottom: 28px; }
  .phase {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 16px 18px 18px;
    margin-bottom: 18px;
  }
  .phase-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .phase-title { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
  .phase-num {
    font-size: 11px;
    letter-spacing: .1em;
    text-transform: uppercase;
    color: var(--muted);
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 2px 9px;
  }
  .phase-title h2 { margin: 0; font-size: 18px; font-weight: 600; letter-spacing: -.01em; }
  .phase-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .branch {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px;
    color: var(--muted);
    word-break: break-all;
  }
  .state {
    padding: 2px 9px;
    border-radius: 999px;
    font-size: 11px;
    letter-spacing: .06em;
    text-transform: uppercase;
    white-space: nowrap;
  }
  .state.queued { background: var(--queued-bg); color: var(--queued); }
  .state.running { background: var(--running-bg); color: var(--running); }
  .state.done { background: var(--done-bg); color: var(--done); }
  .state.failed { background: var(--failed-bg); color: var(--failed); }
  .progress {
    height: 9px;
    background: var(--panel-2);
    border: 1px solid var(--line);
    border-radius: 999px;
    overflow: hidden;
  }
  .progress-fill {
    height: 100%;
    background: var(--accent);
    border-radius: 999px;
    transition: width .3s ease;
  }
  .progress-caption {
    margin: 5px 0 13px;
    color: var(--muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 7px; }
  .step {
    background: var(--panel-2);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 8px 10px;
  }
  .step-top { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .step-name { font-weight: 600; min-width: 92px; }
  .duration { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
  .status {
    padding: 1px 8px;
    border-radius: 999px;
    font-size: 11px;
    letter-spacing: .05em;
    text-transform: uppercase;
    white-space: nowrap;
  }
  .status.queued { background: var(--queued-bg); color: var(--queued); }
  .status.running { background: var(--running-bg); color: var(--running); }
  .status.done { background: var(--done-bg); color: var(--done); }
  .status.failed { background: var(--failed-bg); color: var(--failed); }
  .log-btn {
    margin-left: auto;
    border: 1px solid var(--line);
    background: var(--panel);
    color: var(--ink);
    border-radius: 7px;
    padding: 4px 10px;
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }
  .log-btn:hover { border-color: var(--accent); color: var(--accent); }
  .detail {
    margin-top: 5px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px;
    color: var(--muted);
    word-break: break-all;
  }
  .log {
    margin: 8px 0 0;
    padding: 9px;
    max-height: 320px;
    overflow: auto;
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 6px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px;
    line-height: 1.45;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .empty { color: var(--muted); text-align: center; padding: 28px 0; }
  footer {
    border-top: 1px solid var(--line);
    padding: 14px 0 28px;
    color: var(--muted);
    font-size: 12px;
  }
  code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    color: var(--ink);
    word-break: break-all;
  }
  @media (prefers-reduced-motion: reduce) {
    .progress-fill { transition: none; }
  }
  @media (max-width: 620px) {
    .shell { width: calc(100% - 24px); }
    header.site { align-items: flex-start; padding-top: 20px; }
    .phase { padding: 13px 12px 14px; }
    .step-name { min-width: 0; }
    .log-btn { margin-left: 0; }
  }
</style>
</head>
<body>
<div class="shell">
  <header class="site">
    <div>
      <p class="kicker">Hexamap · lanceur de phases</p>
      <h1>Avancement des sessions</h1>
    </div>
    <div class="meta">
      <span>Port <strong id="port">${PORT}</strong></span>
      <span>Dernier événement <strong id="updated">—</strong></span>
      <span id="health" class="health">connexion…</span>
    </div>
  </header>
  <main id="app"><p class="empty">Chargement…</p></main>
  <footer>
    Lecture de <code id="state-file">—</code> à chaque requête · rafraîchi toutes les 2 s · 127.0.0.1:${PORT}
  </footer>
</div>
<script>
(function () {
  var STATUS_LABELS = { queued: 'en attente', running: 'en cours', done: 'terminé', failed: 'échec' };
  var STEP_LABELS = { gate: 'Contrôle (gate)', pr: 'Pull request' };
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

  function keyOf(phase, step) { return phase + '||' + step; }

  function pad(value) { return value < 10 ? '0' + value : String(value); }

  function duration(step) {
    if (!step.startedAt) return '—';
    var start = new Date(step.startedAt).getTime();
    var end = step.endedAt ? new Date(step.endedAt).getTime() : Date.now();
    var seconds = Math.max(0, Math.round((end - start) / 1000));
    if (seconds < 60) return seconds + ' s';
    var minutes = Math.floor(seconds / 60);
    if (minutes < 60) return minutes + ' min ' + pad(seconds % 60) + ' s';
    var hours = Math.floor(minutes / 60);
    return hours + ' h ' + pad(minutes % 60) + ' min';
  }

  function stepLabel(step) {
    if (step.index !== null && step.index !== undefined) return 'Étape ' + step.index;
    return STEP_LABELS[step.step] || step.step;
  }

  function renderStep(phase, step) {
    var key = keyOf(phase.phase, step.step);
    var open = openLogs.has(key);
    var html = '<li class="step">'
      + '<div class="step-top">'
      + '<span class="step-name">' + esc(stepLabel(step)) + '</span>'
      + '<span class="status ' + esc(step.status) + '">' + esc(STATUS_LABELS[step.status] || step.status) + '</span>'
      + '<span class="duration">' + esc(duration(step)) + '</span>'
      + (step.status === 'running'
        ? '<button type="button" class="log-btn" data-phase="' + esc(phase.phase) + '" data-step="' + esc(step.step) + '">'
          + (open ? 'Masquer le journal' : 'Voir le journal') + '</button>'
        : '')
      + '</div>';
    if (step.detail) {
      html += '<div class="detail">' + esc(step.detail) + '</div>';
    }
    if (open) {
      var cached = logCache.get(key);
      html += '<pre class="log" data-phase="' + esc(phase.phase) + '" data-step="' + esc(step.step) + '">'
        + esc(cached === undefined ? 'Chargement…' : cached) + '</pre>';
    }
    html += '</li>';
    return html;
  }

  function renderPhase(phase) {
    var total = phase.total || 0;
    var done = Math.min(phase.done || 0, total);
    var percent = total > 0 ? Math.round((done / total) * 100) : 0;
    var title = phase.number ? 'Phase ' + esc(phase.number) : esc(phase.phase);
    var slug = phase.slug && phase.slug !== phase.number ? esc(phase.slug) : '';
    return '<section class="phase">'
      + '<header class="phase-head">'
      + '<div class="phase-title"><span class="phase-num">' + title + '</span>'
      + (slug ? '<h2>' + slug + '</h2>' : '')
      + '</div>'
      + '<div class="phase-meta">'
      + '<span class="state ' + esc(phase.stateKey) + '">' + esc(phase.state) + '</span>'
      + '<span class="branch">' + esc(phase.branch || 'branche inconnue') + '</span>'
      + '</div></header>'
      + '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="' + (total > 0 ? total : 1) + '" aria-valuenow="' + done + '">'
      + '<div class="progress-fill" style="width:' + percent + '%"></div>'
      + '</div>'
      + '<div class="progress-caption">' + done + ' / ' + total + ' étapes</div>'
      + (phase.steps.length
        ? '<ol class="steps">' + phase.steps.map(function (step) { return renderStep(phase, step); }).join('') + '</ol>'
        : '<p class="empty">Aucune étape.</p>')
      + '</section>';
  }

  function render() {
    var app = document.getElementById('app');
    if (!current) return;
    if (!current.phases || current.phases.length === 0) {
      app.innerHTML = '<p class="empty">Aucun événement reçu. Le tableau se remplira au premier run.</p>';
      return;
    }
    app.innerHTML = current.phases.map(renderPhase).join('');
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

  function findLogPane(phase, step) {
    var panes = document.querySelectorAll('pre.log');
    for (var index = 0; index < panes.length; index += 1) {
      if (panes[index].getAttribute('data-phase') === phase && panes[index].getAttribute('data-step') === step) {
        return panes[index];
      }
    }
    return null;
  }

  function refreshLogs() {
    if (!current) return;
    current.phases.forEach(function (phase) {
      phase.steps.forEach(function (step) {
        var key = keyOf(phase.phase, step.step);
        if (!openLogs.has(key)) return;
        var pane = findLogPane(phase.phase, step.step);
        if (!pane) return;
        var url = '/log?phase=' + encodeURIComponent(phase.phase) + '&step=' + encodeURIComponent(step.step);
        fetch(url, { cache: 'no-store' })
          .then(function (response) {
            if (!response.ok) return 'Journal introuvable (' + response.status + ').';
            return response.text();
          })
          .then(function (text) {
            var value = text || '(journal vide)';
            logCache.set(key, value);
            var target = findLogPane(phase.phase, step.step);
            if (target) target.textContent = value;
          })
          .catch(function () {
            var target = findLogPane(phase.phase, step.step);
            if (target) target.textContent = 'Journal indisponible.';
          });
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
      setHealth(true, 'en direct');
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
    var key = keyOf(button.getAttribute('data-phase'), button.getAttribute('data-step'));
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
    port: PORT,
    // Sans cela, Linux + Bun partagent le port entre deux instances (`SO_REUSEPORT`) :
    // un second lancement écouterait à côté du premier au lieu d'échouer proprement.
    reusePort: false,
    development: false,
    fetch(request) {
      const url = new URL(request.url);

      if (request.method !== 'GET') {
        return textResponse('Méthode non autorisée', 405);
      }

      if (url.pathname === '/') {
        return new Response(renderHtml(), {
          headers: {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
          },
        });
      }

      if (url.pathname === '/state.json') {
        return jsonResponse(buildState());
      }

      if (url.pathname === '/log') {
        const phase = url.searchParams.get('phase') ?? '';
        const step = url.searchParams.get('step') ?? '';
        if (!phase || !step) return textResponse('Paramètres phase et step requis', 400);

        const events = parseEvents(readStateText());
        const logPath = findLogPath(events, phase, step);
        if (!logPath) return textResponse('Aucun journal pour cette étape', 404);

        const content = tailLog(logPath);
        if (content === null) return textResponse('Journal introuvable', 404);
        return textResponse(content);
      }

      return textResponse('Introuvable', 404);
    },
  });
}

// Un port déjà pris ne doit jamais produire un stack trace : le lanceur lit ce message
// sur une ligne pour prévenir l'opérateur, puis poursuit sa course.
let server: ReturnType<typeof startServer>;
try {
  server = startServer();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string }).code;
  if (code === 'EADDRINUSE' || /EADDRINUSE|already in use|in use/i.test(message)) {
    console.error(`port ${PORT} déjà utilisé — choisissez un autre port avec DASHBOARD_PORT=<n>`);
  } else {
    console.error(`tableau de bord : démarrage impossible — ${message.split('\n')[0]}`);
  }
  process.exit(2);
  throw error;
}

console.log(`Tableau de bord Hexamap : http://127.0.0.1:${PORT}`);
if (STATE_FILE) {
  console.log(`État lu à chaque requête : ${STATE_FILE}`);
} else {
  console.log('STATE_FILE non défini : aucune phase à afficher.');
}
console.log(`Serveur actif sur le port ${server.port ?? PORT}.`);
