import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { createApp } from '@hexamap/api/app';
import { createDb, runMigrations, sql } from '@hexamap/db';
import {
  FEEDBACK_MESSAGE_MAX,
  FEEDBACK_RATE_LIMIT_PER_HOUR,
  FEEDBACK_SCREENSHOT_MAX_BYTES,
} from '@hexamap/shared';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];
const createdImageIds = new Set<string>();

interface GithubIssueBody {
  title: string;
  body: string;
  labels: string[];
}

interface GithubRequest {
  url: string;
  method: string;
  headers: Headers;
  body: GithubIssueBody;
}

interface GithubDelete {
  url: string;
  headers: Headers;
  method: string;
}

interface ErrorBody {
  code: string;
  message: string;
}

interface SubmittedBody {
  url: string;
  number: number;
}

const githubRequests: GithubRequest[] = [];
const githubDeletes: GithubDelete[] = [];
let nextIssueNumber = 42;
let githubFailureStatus: number | null = null;
let githubDelayMs = 0;

const feedbackFetch = Object.assign(
  async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init?.headers);

    if (method === 'DELETE') {
      githubDeletes.push({ url, headers, method });
      return new Response(null, { status: 204 });
    }

    const rawBody = typeof init?.body === 'string' ? init.body : '';
    const body = JSON.parse(rawBody) as GithubIssueBody;
    githubRequests.push({ url, method, headers, body });

    if (githubDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, githubDelayMs));
    }

    if (githubFailureStatus !== null) {
      return new Response('échec simulé', { status: githubFailureStatus });
    }

    const number = nextIssueNumber;
    nextIssueNumber += 1;
    return Response.json(
      { number, html_url: `https://github.com/Raumain/hexamap/issues/${number}` },
      { status: 201 },
    );
  },
  { preconnect: globalThis.fetch.preconnect },
) satisfies typeof fetch;

const app = createApp({ feedbackFetch, serveWeb: false });

const originalGithubToken = process.env.GITHUB_TOKEN;
const originalGithubRepo = process.env.GITHUB_REPO;

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(
  label: string,
): Promise<{ cookie: string; userId: string; pseudo: string; email: string }> {
  const pseudo = `${prefix}-${label}-${crypto.randomUUID().slice(0, 4)}`;
  const email = `spec-${prefix}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo,
      }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  const cookie = extractSessionCookie(res);
  createdUserIds.push(body.user.id);
  return { cookie, userId: body.user.id, pseudo, email };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

const PNG_BYTES = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

function feedbackForm(input: {
  type?: string;
  message?: string;
  page?: string;
  userAgent?: string;
  language?: string;
  release?: string;
  screenshot?: { data: Uint8Array<ArrayBuffer>; type: string; name?: string };
}): FormData {
  const form = new FormData();
  form.append('type', input.type ?? 'bug');
  form.append('message', input.message ?? 'Le dictionnaire se bloque dès que j’ouvre une commune.');
  form.append('page', input.page ?? '/collection');
  form.append('userAgent', input.userAgent ?? 'SpecBrowser/1.0');
  form.append('language', input.language ?? 'fr-FR');
  form.append('release', input.release ?? 'spec-release');
  if (input.screenshot) {
    form.append(
      'screenshot',
      new Blob([input.screenshot.data], { type: input.screenshot.type }),
      input.screenshot.name ?? 'capture.png',
    );
  }
  return form;
}

async function postFeedback(cookie: string | undefined, form: FormData): Promise<Response> {
  return authFetch('/api/v1/feedback', { method: 'POST', body: form }, cookie);
}

async function notificationsOf(userId: string): Promise<Array<{ kind: string; payload: unknown }>> {
  return db
    .selectFrom('notifications')
    .select(['kind', 'payload'])
    .where('user_id', '=', userId)
    .execute();
}

async function imageCount(): Promise<number> {
  const row = await db
    .selectFrom('feedback_images')
    .select(db.fn.countAll<string>().as('total'))
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

function imageIdFromBody(body: string): string | null {
  const match = /\/api\/v1\/feedback\/images\/([0-9a-f]{32})/.exec(body);
  return match?.[1] ?? null;
}

beforeAll(async () => {
  await runMigrations(db);
  process.env.GITHUB_TOKEN = 'spec-github-token';
  delete process.env.GITHUB_REPO;
});

afterAll(async () => {
  for (const request of githubRequests) {
    const imageId = imageIdFromBody(request.body.body);
    if (imageId) createdImageIds.add(imageId);
  }
  if (createdImageIds.size > 0) {
    await db
      .deleteFrom('feedback_images')
      .where('id', 'in', [...createdImageIds])
      .execute();
  }
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  if (originalGithubToken === undefined) {
    delete process.env.GITHUB_TOKEN;
  } else {
    process.env.GITHUB_TOKEN = originalGithubToken;
  }
  if (originalGithubRepo === undefined) {
    delete process.env.GITHUB_REPO;
  } else {
    process.env.GITHUB_REPO = originalGithubRepo;
  }
  await db.destroy();
});

describe('Signalement joueur — API (phase 1)', () => {
  it('1 — happy path bug avec capture : issue, notification et image publique', async () => {
    const user = await signUp('bug');
    const message = 'Le tiroir se bloque dès que j’ouvre le dictionnaire des communes.';
    const before = githubRequests.length;

    const res = await postFeedback(
      user.cookie,
      feedbackForm({
        type: 'bug',
        message,
        page: '/dictionnaire/communes',
        userAgent: 'SpecBrowser/2.0',
        language: 'fr-FR',
        release: 'spec-release-1',
        screenshot: { data: PNG_BYTES, type: 'image/png' },
      }),
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as SubmittedBody;
    expect(body.number).toBeGreaterThanOrEqual(42);
    expect(body.url).toBe(`https://github.com/Raumain/hexamap/issues/${body.number}`);

    expect(githubRequests).toHaveLength(before + 1);
    const request = githubRequests.at(-1);
    expect(request?.url).toBe('https://api.github.com/repos/Raumain/hexamap/issues');
    expect(request?.headers.get('authorization')).toBe('Bearer spec-github-token');
    expect(request?.headers.get('accept')).toBe('application/vnd.github+json');
    expect(request?.headers.get('x-github-api-version')).toBe('2022-11-28');
    expect(request?.body.title.startsWith('[Bug] ')).toBe(true);
    expect(request?.body.labels).toEqual(['bug']);
    expect(request?.body.body).toContain(message);
    expect(request?.body.body).toContain('Signalement joueur');
    expect(request?.body.body).toContain('Contexte technique');
    expect(request?.body.body).toContain('Capture d’écran');
    expect(request?.body.body).toContain('/dictionnaire/communes');
    expect(request?.body.body).toContain('SpecBrowser/2.0');
    expect(request?.body.body).toContain('fr-FR');
    expect(request?.body.body).toContain('spec-release-1');
    expect(request?.body.body).not.toContain(user.pseudo);
    expect(request?.body.body).not.toContain(user.email);
    expect(request?.body.body).not.toContain(user.userId);

    const imageId = request ? imageIdFromBody(request.body.body) : null;
    expect(imageId, 'Le corps de l’issue doit référencer la capture.').not.toBeNull();
    if (imageId) createdImageIds.add(imageId);

    const notification = await db
      .selectFrom('notifications')
      .select(['kind', 'dedupe_key', 'payload'])
      .where('user_id', '=', user.userId)
      .executeTakeFirst();
    expect(notification?.kind).toBe('FEEDBACK_ISSUE');
    expect(notification?.dedupe_key).toBe(`FEEDBACK_ISSUE:${body.number}`);
    expect(notification?.payload).toEqual({ url: body.url, type: 'bug' });

    const imageRes = await authFetch(`/api/v1/feedback/images/${imageId}`);
    expect(imageRes.status).toBe(200);
    expect(imageRes.headers.get('content-type')).toBe('image/png');
    expect(imageRes.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(imageRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(imageRes.headers.get('content-security-policy')).not.toBeNull();
    expect(imageRes.headers.get('x-frame-options')).toBe('DENY');
    expect(imageRes.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(imageRes.headers.get('x-robots-tag')).toBe('noindex');
    expect(new Uint8Array(await imageRes.arrayBuffer())).toEqual(PNG_BYTES);

    const productionApp = createApp({ feedbackFetch, serveWeb: false, production: true });
    const productionRes = await productionApp.handle(
      new Request(`${baseUrl}/api/v1/feedback/images/${imageId}`),
    );
    expect(productionRes.status).toBe(200);
    expect(productionRes.headers.get('strict-transport-security')).toBe(
      'max-age=31536000; includeSubDomains',
    );
    expect(new Uint8Array(await productionRes.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it('2 — happy path suggestion sans capture', async () => {
    const user = await signUp('suggestion');
    const message = 'Ajouter un filtre par région dans le dictionnaire des communes.';
    const before = githubRequests.length;

    const res = await postFeedback(user.cookie, feedbackForm({ type: 'suggestion', message }));
    expect(res.status).toBe(201);
    const body = (await res.json()) as SubmittedBody;
    expect(body.number).toBeGreaterThanOrEqual(42);

    expect(githubRequests).toHaveLength(before + 1);
    const request = githubRequests.at(-1);
    expect(request?.body.title.startsWith('[Suggestion] ')).toBe(true);
    expect(request?.body.labels).toEqual(['enhancement']);
    expect(request?.body.body).toContain(message);
    expect(request?.body.body).not.toContain('Capture d’écran');
    expect(request?.body.body).not.toContain('/api/v1/feedback/images/');

    const notifications = await notificationsOf(user.userId);
    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.kind).toBe('FEEDBACK_ISSUE');
    expect(notifications[0]?.payload).toEqual({ url: body.url, type: 'suggestion' });
  });

  it('3 — sans session : 401 UNAUTHORIZED, aucune issue ni notification', async () => {
    const before = githubRequests.length;
    const res = await postFeedback(undefined, feedbackForm({}));
    expect(res.status).toBe(401);
    expect(((await res.json()) as ErrorBody).code).toBe('UNAUTHORIZED');
    expect(githubRequests).toHaveLength(before);
  });

  it('4 — validations : type, message et capture invalides répondent 422 sans effet', async () => {
    const user = await signUp('invalid');
    const before = githubRequests.length;

    const cases: Array<{ label: string; form: FormData }> = [
      { label: 'type invalide', form: feedbackForm({ type: 'question' }) },
      { label: 'message trop court', form: feedbackForm({ message: 'court' }) },
      {
        label: 'message trop long',
        form: feedbackForm({ message: 'a'.repeat(FEEDBACK_MESSAGE_MAX + 1) }),
      },
      {
        label: 'MIME hors liste',
        form: feedbackForm({
          screenshot: { data: PNG_BYTES, type: 'image/gif', name: 'capture.gif' },
        }),
      },
      {
        label: 'capture trop lourde',
        form: feedbackForm({
          screenshot: {
            data: new Uint8Array(FEEDBACK_SCREENSHOT_MAX_BYTES + 1),
            type: 'image/png',
          },
        }),
      },
    ];

    for (const { label, form } of cases) {
      const res = await postFeedback(user.cookie, form);
      expect(res.status, label).toBe(422);
    }

    expect(githubRequests).toHaveLength(before);
    expect(await notificationsOf(user.userId)).toHaveLength(0);
  });

  it('5 — GITHUB_TOKEN absent : 503 FEEDBACK_UNAVAILABLE, rien n’est stocké', async () => {
    const user = await signUp('token');
    const beforeRequests = githubRequests.length;
    const beforeImages = await imageCount();

    delete process.env.GITHUB_TOKEN;
    try {
      const res = await postFeedback(
        user.cookie,
        feedbackForm({
          screenshot: { data: PNG_BYTES, type: 'image/png' },
        }),
      );
      expect(res.status).toBe(503);
      expect(((await res.json()) as ErrorBody).code).toBe('FEEDBACK_UNAVAILABLE');
    } finally {
      process.env.GITHUB_TOKEN = 'spec-github-token';
    }

    expect(githubRequests).toHaveLength(beforeRequests);
    expect(await notificationsOf(user.userId)).toHaveLength(0);
    expect(await imageCount()).toBe(beforeImages);
  });

  it('6 — GitHub répond 500 : 502 FEEDBACK_GITHUB_FAILED, ni notification ni image orpheline', async () => {
    const user = await signUp('ghfail');
    const beforeRequests = githubRequests.length;
    const beforeImages = await imageCount();

    githubFailureStatus = 500;
    try {
      const res = await postFeedback(
        user.cookie,
        feedbackForm({
          screenshot: { data: PNG_BYTES, type: 'image/png' },
        }),
      );
      expect(res.status).toBe(502);
      expect(((await res.json()) as ErrorBody).code).toBe('FEEDBACK_GITHUB_FAILED');
    } finally {
      githubFailureStatus = null;
    }

    expect(githubRequests).toHaveLength(beforeRequests + 1);
    expect(await notificationsOf(user.userId)).toHaveLength(0);
    expect(await imageCount()).toBe(beforeImages);
  });

  it('7 — sixième envoi en moins d’une heure : 429 FEEDBACK_RATE_LIMITED', async () => {
    const user = await signUp('rate');
    for (let index = 0; index < FEEDBACK_RATE_LIMIT_PER_HOUR; index += 1) {
      const res = await postFeedback(user.cookie, feedbackForm({}));
      expect(res.status).toBe(201);
    }
    const beforeRequests = githubRequests.length;

    const sixth = await postFeedback(user.cookie, feedbackForm({}));
    expect(sixth.status).toBe(429);
    expect(((await sixth.json()) as ErrorBody).code).toBe('FEEDBACK_RATE_LIMITED');
    expect(githubRequests).toHaveLength(beforeRequests);
    expect(await notificationsOf(user.userId)).toHaveLength(FEEDBACK_RATE_LIMIT_PER_HOUR);
  });

  it('8 — image inconnue : 404 JSON stable FEEDBACK_IMAGE_NOT_FOUND', async () => {
    const res = await authFetch('/api/v1/feedback/images/inconnu');
    expect(res.status).toBe(404);
    const body = (await res.json()) as ErrorBody;
    expect(body.code).toBe('FEEDBACK_IMAGE_NOT_FOUND');
    expect(typeof body.message).toBe('string');
  });

  it('9 — la page publiée masque l’identifiant joueur et retire query/fragment', async () => {
    const user = await signUp('page');
    const before = githubRequests.length;

    const res = await postFeedback(
      user.cookie,
      feedbackForm({ page: `/players/${user.userId}?x=1#y` }),
    );
    expect(res.status).toBe(201);
    expect(githubRequests).toHaveLength(before + 1);
    const request = githubRequests.at(-1);
    expect(request?.body.body).toContain('- Page : /players/:id');
    expect(request?.body.body).not.toContain(user.userId);
    expect(request?.body.body).not.toContain(user.pseudo);
    expect(request?.body.body).not.toContain('x=1');
    expect(request?.body.body).not.toContain('#y');
  });

  it('10 — deux envois concurrents ne dépassent pas le plafond horaire', async () => {
    const user = await signUp('race');
    for (let index = 0; index < FEEDBACK_RATE_LIMIT_PER_HOUR - 1; index += 1) {
      const res = await postFeedback(user.cookie, feedbackForm({}));
      expect(res.status).toBe(201);
    }
    const beforeRequests = githubRequests.length;
    githubDelayMs = 200;
    try {
      const [first, second] = await Promise.all([
        postFeedback(user.cookie, feedbackForm({})),
        postFeedback(user.cookie, feedbackForm({})),
      ]);
      const statuses = [first.status, second.status].sort((left, right) => left - right);
      expect(statuses).toEqual([201, 429]);
      const limited = first.status === 429 ? first : second;
      expect(((await limited.json()) as ErrorBody).code).toBe('FEEDBACK_RATE_LIMITED');
    } finally {
      githubDelayMs = 0;
    }

    expect(githubRequests).toHaveLength(beforeRequests + 1);
    expect(await notificationsOf(user.userId)).toHaveLength(FEEDBACK_RATE_LIMIT_PER_HOUR);
  });

  it('11 — échec de notification : l’issue GitHub est supprimée en compensation', async () => {
    const user = await signUp('comp');
    const beforeRequests = githubRequests.length;
    const beforeDeletes = githubDeletes.length;
    const beforeImages = await imageCount();
    const triggerName = `spec_feedback_fail_${crypto.randomUUID().slice(0, 8)}`;
    const functionName = `spec_feedback_fail_fn_${crypto.randomUUID().slice(0, 8)}`;

    await sql`create or replace function ${sql.id(functionName)}() returns trigger language plpgsql as $$
      begin
        raise exception 'échec de notification simulé';
      end;
    $$`.execute(db);
    await sql`create trigger ${sql.id(triggerName)} before insert on notifications
      for each row when (new.user_id = ${sql.lit(user.userId)})
      execute function ${sql.id(functionName)}()`.execute(db);

    try {
      const res = await postFeedback(
        user.cookie,
        feedbackForm({ screenshot: { data: PNG_BYTES, type: 'image/png' } }),
      );
      expect(res.status).toBe(500);
    } finally {
      await sql`drop trigger if exists ${sql.id(triggerName)} on notifications`.execute(db);
      await sql`drop function if exists ${sql.id(functionName)}()`.execute(db);
    }

    expect(githubRequests).toHaveLength(beforeRequests + 1);
    expect(githubDeletes).toHaveLength(beforeDeletes + 1);
    const deleted = githubDeletes.at(-1);
    expect(deleted?.method).toBe('DELETE');
    expect(deleted?.url).toBe(
      `https://api.github.com/repos/Raumain/hexamap/issues/${nextIssueNumber - 1}`,
    );
    expect(await notificationsOf(user.userId)).toHaveLength(0);
    expect(await imageCount()).toBe(beforeImages);
  });

  it('12 — envois concurrents avec capture : quota borné et aucune image orpheline', async () => {
    const user = await signUp('pool');
    const beforeRequests = githubRequests.length;
    const beforeImages = await imageCount();
    const startedAt = Date.now();
    githubDelayMs = 50;
    let responses: Response[] = [];
    try {
      responses = await Promise.all(
        Array.from({ length: 12 }, () =>
          postFeedback(
            user.cookie,
            feedbackForm({ screenshot: { data: PNG_BYTES, type: 'image/png' } }),
          ),
        ),
      );
    } finally {
      githubDelayMs = 0;
    }

    const statuses = responses.map((response) => response.status);
    const created = statuses.filter((status) => status === 201).length;
    const limited = statuses.filter((status) => status === 429).length;
    expect(Date.now() - startedAt).toBeLessThan(3000);
    expect(created).toBe(FEEDBACK_RATE_LIMIT_PER_HOUR);
    expect(limited).toBe(12 - FEEDBACK_RATE_LIMIT_PER_HOUR);
    expect(statuses.every((status) => status === 201 || status === 429)).toBe(true);
    expect(githubRequests).toHaveLength(beforeRequests + FEEDBACK_RATE_LIMIT_PER_HOUR);
    expect(await imageCount()).toBe(beforeImages + FEEDBACK_RATE_LIMIT_PER_HOUR);
    expect(await notificationsOf(user.userId)).toHaveLength(FEEDBACK_RATE_LIMIT_PER_HOUR);
  });
});
