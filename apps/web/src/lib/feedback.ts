import { type FeedbackType, sanitizeFeedbackPage } from '@hexamap/shared';
import { FEEDBACK_UI } from '../content/feedback';
import { currentRelease } from '../content/releases';
import { api } from './api';
import { notificationsQueryKey, unreadQueryKey } from './notifications';
import { isApiErrorValue } from './tickets';

export interface FeedbackRequest {
  type: FeedbackType;
  message: string;
  screenshot: File | null;
}

export interface FeedbackSubmissionResult {
  url: string;
  number: number;
}

export interface FeedbackContext {
  page: string;
  userAgent: string;
  language: string;
  release: string;
}

/** Corps unique transmis au contrat Eden, que la capture soit jointe ou non. */
export interface FeedbackBody extends FeedbackContext {
  type: FeedbackType;
  message: string;
  screenshot?: File;
}

export class FeedbackApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'FeedbackApiError';
    this.code = code;
  }
}

interface RouteMatchLike {
  readonly fullPath?: string;
}

/**
 * Motif de route courant (segments dynamiques intacts, ex. `/players/$playerId`)
 * plutôt que le pathname réel qui contient l'identifiant du joueur. Sans match
 * exploitable, retombe sur un chemin assaini.
 */
export function routePagePattern(
  matches: ReadonlyArray<RouteMatchLike> | undefined,
  pathname: string,
): string {
  const leaf = matches?.at(-1);
  const pattern = leaf?.fullPath?.trim();
  if (pattern && pattern.startsWith('/')) return pattern;
  return sanitizeFeedbackPage(pathname);
}

/** Contexte technique borné joint au signalement ; la page perd sa query. */
function feedbackContext(overrides: Partial<FeedbackContext> = {}): FeedbackContext {
  return {
    page: sanitizeFeedbackPage(window.location.pathname),
    userAgent: navigator.userAgent,
    language: navigator.language,
    release: currentRelease().id,
    ...overrides,
  };
}

export function buildFeedbackBody(
  request: FeedbackRequest,
  context: FeedbackContext = feedbackContext(),
): FeedbackBody {
  const body: FeedbackBody = {
    type: request.type,
    message: request.message,
    page: sanitizeFeedbackPage(context.page),
    userAgent: context.userAgent,
    language: context.language,
    release: context.release,
  };
  if (request.screenshot) {
    body.screenshot = request.screenshot;
  }
  return body;
}

interface FeedbackApiErrorInfo {
  code: string | null;
  status: number | null;
}

function toFeedbackApiErrorInfo(value: unknown): FeedbackApiErrorInfo {
  // Eden renvoie `error` sous la forme `{ status, value }` ; l'extraction suit.
  if (typeof value === 'object' && value !== null && 'value' in value) {
    const status = 'status' in value && typeof value.status === 'number' ? value.status : null;
    const body = value.value;
    if (isApiErrorValue(body)) {
      return { code: body.code, status };
    }
    return { code: null, status };
  }
  if (isApiErrorValue(value)) {
    return { code: value.code, status: null };
  }
  return { code: null, status: null };
}

function messageForFeedbackError(info: FeedbackApiErrorInfo): string {
  switch (info.code) {
    case 'FEEDBACK_UNAVAILABLE':
      return FEEDBACK_UI.errors.unavailable;
    case 'FEEDBACK_RATE_LIMITED':
      return FEEDBACK_UI.errors.rateLimited;
    case 'FEEDBACK_GITHUB_FAILED':
      return FEEDBACK_UI.errors.githubFailed;
    case 'VALIDATION':
      return FEEDBACK_UI.errors.validation;
    case 'UNAUTHORIZED':
      return FEEDBACK_UI.errors.unauthorized;
    default:
      return info.status === 422 ? FEEDBACK_UI.errors.validation : FEEDBACK_UI.errors.fallback;
  }
}

function throwFeedbackError(value: unknown): never {
  const info = toFeedbackApiErrorInfo(value);
  throw new FeedbackApiError(messageForFeedbackError(info), info.code);
}

export function feedbackErrorMessage(error: unknown): string {
  if (error instanceof FeedbackApiError) return error.message;
  return FEEDBACK_UI.errors.fallback;
}

function isFeedbackResult(value: unknown): value is FeedbackSubmissionResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    'url' in value &&
    typeof value.url === 'string' &&
    'number' in value &&
    typeof value.number === 'number'
  );
}

export type FeedbackTransport = (body: FeedbackBody) => Promise<{ data: unknown; error: unknown }>;

/**
 * Le client Eden sérialise lui-même un objet contenant un `File` en multipart :
 * le même corps typé est transmis par le transport par défaut et par un
 * transport injecté, sans seconde représentation en `FormData`.
 */
function edenTransport(body: FeedbackBody): Promise<{ data: unknown; error: unknown }> {
  return api.api.v1.feedback.post(body);
}

export async function submitFeedback(
  request: FeedbackRequest,
  transport: FeedbackTransport = edenTransport,
  contextOverrides: Partial<FeedbackContext> = {},
): Promise<FeedbackSubmissionResult> {
  const context = feedbackContext(contextOverrides);
  const body = buildFeedbackBody(request, context);
  const { data, error } = await transport(body);
  if (error) throwFeedbackError(error);
  if (isFeedbackResult(data)) return data;
  throwFeedbackError(data);
}

interface FeedbackQueryInvalidator {
  invalidateQueries(filters: { queryKey: readonly unknown[] }): Promise<unknown> | unknown;
}

export async function invalidateFeedbackQueries(
  queryClient: FeedbackQueryInvalidator,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: notificationsQueryKey }),
    queryClient.invalidateQueries({ queryKey: unreadQueryKey }),
  ]);
}
