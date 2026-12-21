import { type FeedbackType, sanitizeFeedbackPage } from '@hexamap/shared';

/**
 * Création d'une issue GitHub pour un signalement joueur.
 *
 * Le dépôt est public : le corps ne contient jamais de pseudo, d'adresse
 * électronique ni d'identifiant joueur. Seuls le message saisi, un contexte
 * technique borné et le lien public de la capture y figurent.
 */

export interface GithubFeedbackContext {
  page: string;
  userAgent: string;
  language: string;
  release: string;
}

export interface CreateGithubIssueInput {
  token: string;
  repo: string;
  type: FeedbackType;
  message: string;
  context: GithubFeedbackContext;
  screenshotUrl: string | null;
  fetchImpl: typeof fetch;
}

export interface GithubIssue {
  number: number;
  html_url: string;
}

export interface DeleteGithubIssueInput {
  token: string;
  repo: string;
  number: number;
  fetchImpl: typeof fetch;
}

/** Erreur nommée quand l'API GitHub refuse ou ne répond pas correctement. */
class GithubFeedbackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GithubFeedbackError';
  }
}

const GITHUB_API_VERSION = '2022-11-28';
const GITHUB_TIMEOUT_MS = 10_000;
const TITLE_MAX_LENGTH = 70;

function issueTitle(type: FeedbackType, message: string): string {
  const prefix = type === 'bug' ? '[Bug]' : '[Suggestion]';
  const firstLine =
    message
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? '';
  const compact = firstLine.replace(/\s+/g, ' ');
  const clipped =
    compact.length > TITLE_MAX_LENGTH
      ? `${compact.slice(0, TITLE_MAX_LENGTH - 1).trimEnd()}…`
      : compact;
  return clipped.length > 0 ? `${prefix} ${clipped}` : prefix;
}

function githubHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': GITHUB_API_VERSION,
  };
}

function issueBody(input: CreateGithubIssueInput): string {
  const { context } = input;
  const page = sanitizeFeedbackPage(context.page);
  const lines = [
    '## Signalement joueur',
    '',
    input.message.trim(),
    '',
    '## Contexte technique',
    '',
    `- Page : ${page || 'inconnue'}`,
    `- Navigateur : ${context.userAgent || 'inconnu'}`,
    `- Langue : ${context.language || 'inconnue'}`,
    `- Version : ${context.release || 'inconnue'}`,
    `- Date : ${new Date().toISOString()}`,
  ];

  if (input.screenshotUrl !== null) {
    lines.push('', '## Capture d’écran', '', `![Capture d’écran](${input.screenshotUrl})`);
  }

  return lines.join('\n');
}

function isGithubIssue(value: unknown): value is GithubIssue {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.number === 'number' &&
    Number.isInteger(record.number) &&
    typeof record.html_url === 'string'
  );
}

export async function createGithubIssue(input: CreateGithubIssueInput): Promise<GithubIssue> {
  const endpoint = `https://api.github.com/repos/${input.repo}/issues`;
  const label = input.type === 'bug' ? 'bug' : 'enhancement';

  let response: Response;
  try {
    response = await input.fetchImpl(endpoint, {
      method: 'POST',
      headers: githubHeaders(input.token),
      body: JSON.stringify({
        title: issueTitle(input.type, input.message),
        body: issueBody(input),
        labels: [label],
      }),
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'erreur inconnue';
    throw new GithubFeedbackError(`Appel GitHub impossible : ${detail}`);
  }

  if (!response.ok) {
    throw new GithubFeedbackError(`GitHub a refusé l’issue (HTTP ${response.status}).`);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new GithubFeedbackError('Réponse GitHub illisible.');
  }

  if (!isGithubIssue(payload)) {
    throw new GithubFeedbackError('Réponse GitHub inattendue.');
  }

  return payload;
}

/** Suppression d'une issue créée : utilisée en compensation, best-effort côté appelant. */
export async function deleteGithubIssue(input: DeleteGithubIssueInput): Promise<void> {
  const endpoint = `https://api.github.com/repos/${input.repo}/issues/${input.number}`;

  let response: Response;
  try {
    response = await input.fetchImpl(endpoint, {
      method: 'DELETE',
      headers: githubHeaders(input.token),
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'erreur inconnue';
    throw new GithubFeedbackError(`Appel GitHub impossible : ${detail}`);
  }

  if (!response.ok && response.status !== 404) {
    throw new GithubFeedbackError(
      `GitHub a refusé la suppression de l’issue (HTTP ${response.status}).`,
    );
  }
}
