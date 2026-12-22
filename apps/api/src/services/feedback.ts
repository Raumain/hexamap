import { randomBytes } from 'node:crypto';
import {
  FEEDBACK_RATE_LIMIT_PER_HOUR,
  FEEDBACK_SCREENSHOT_MAX_BYTES,
  FEEDBACK_SCREENSHOT_MIMES,
  type FeedbackScreenshotMime,
  type FeedbackType,
} from '@hexamap/shared';
import { sql } from 'kysely';
import { db } from '../db';
import { env, readGithubEnv } from '../env';
import { HttpError } from '../lib/http-error';
import {
  createGithubIssue,
  deleteGithubIssue,
  type GithubFeedbackContext,
  type GithubIssue,
} from './github-feedback';
import { emitNotification, type NotificationExecutor } from './notifications';

export interface FeedbackScreenshot {
  mimeType: string;
  data: Uint8Array;
}

export interface SubmitFeedbackInput {
  userId: string;
  type: FeedbackType;
  message: string;
  context: GithubFeedbackContext;
  screenshot: FeedbackScreenshot | null;
  fetchImpl: typeof fetch;
}

export interface SubmittedFeedback {
  url: string;
  number: number;
}

interface FeedbackImage {
  mimeType: string;
  data: Uint8Array<ArrayBuffer>;
}

/** Image publique d'une capture, ou `null` si l'identifiant est inconnu. */
export async function loadFeedbackImage(id: string): Promise<FeedbackImage | null> {
  const row = await db
    .selectFrom('feedback_images')
    .select(['mime_type', 'data'])
    .where('id', '=', id)
    .executeTakeFirst();

  if (!row) {
    return null;
  }
  return { mimeType: row.mime_type, data: new Uint8Array(row.data) };
}

function isAllowedMime(value: string): value is FeedbackScreenshotMime {
  return (FEEDBACK_SCREENSHOT_MIMES as readonly string[]).includes(value);
}

function validateScreenshot(screenshot: FeedbackScreenshot): FeedbackScreenshotMime {
  if (!isAllowedMime(screenshot.mimeType)) {
    throw new HttpError(
      422,
      'FEEDBACK_SCREENSHOT_INVALID',
      'Format de capture non pris en charge (png, jpeg ou webp).',
    );
  }
  if (screenshot.data.byteLength === 0) {
    throw new HttpError(422, 'FEEDBACK_SCREENSHOT_INVALID', 'La capture est vide.');
  }
  if (screenshot.data.byteLength > FEEDBACK_SCREENSHOT_MAX_BYTES) {
    throw new HttpError(
      422,
      'FEEDBACK_SCREENSHOT_INVALID',
      'La capture dépasse la taille maximale de 2 Mo.',
    );
  }
  return screenshot.mimeType;
}

async function countRecentFeedbackIssues(
  exec: NotificationExecutor,
  userId: string,
): Promise<number> {
  const row = await exec
    .selectFrom('notifications')
    .select(exec.fn.countAll<string>().as('total'))
    .where('user_id', '=', userId)
    .where('kind', '=', 'FEEDBACK_ISSUE')
    .where(sql<boolean>`created_at >= now() - interval '1 hour'`)
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

async function compensateNotificationFailure(
  issue: GithubIssue,
  github: { token: string; repo: string },
  fetchImpl: typeof fetch,
): Promise<void> {
  try {
    await deleteGithubIssue({
      token: github.token,
      repo: github.repo,
      number: issue.number,
      fetchImpl,
    });
  } catch (error) {
    console.error(`[feedback] suppression de l’issue GitHub #${issue.number} en échec`, error);
  }
}

/**
 * Orchestration d'un signalement joueur :
 * 1. verrou par joueur et plafond horaire atomique (compté sur les notifications `FEEDBACK_ISSUE`) ;
 * 2. configuration GitHub relue à l'appel ;
 * 3. validation et stockage éventuel de la capture dans la transaction ;
 * 4. création de l'issue (la capture est annulée par le rollback en cas d'échec) ;
 * 5. notification `FEEDBACK_ISSUE` dans le Guichet ; si elle échoue, l'issue GitHub
 *    est supprimée en best-effort puis le rollback annule notification et capture.
 */
export async function submitFeedback(input: SubmitFeedbackInput): Promise<SubmittedFeedback> {
  const github = readGithubEnv();
  if (github === null) {
    throw new HttpError(
      503,
      'FEEDBACK_UNAVAILABLE',
      'Le signalement est momentanément indisponible.',
    );
  }

  const screenshotMime = input.screenshot === null ? null : validateScreenshot(input.screenshot);

  return db.transaction().execute(async (trx): Promise<SubmittedFeedback> => {
    // Le verrou est propre au joueur et tenu jusqu'au commit : deux envois
    // concurrents sérialisent leur comptage, le second voit la notification du premier.
    // Risque assumé : la transaction et le verrou restent ouverts pendant l'appel
    // GitHub, borné par GITHUB_TIMEOUT_MS (10 s), pour garantir l'atomicité du quota.
    await sql`select pg_advisory_xact_lock(hashtextextended(${`feedback:${input.userId}`}, 0))`.execute(
      trx,
    );

    const recent = await countRecentFeedbackIssues(trx, input.userId);
    if (recent >= FEEDBACK_RATE_LIMIT_PER_HOUR) {
      throw new HttpError(
        429,
        'FEEDBACK_RATE_LIMITED',
        'Vous avez déjà envoyé plusieurs signalements récemment. Réessayez dans une heure.',
      );
    }

    let screenshotUrl: string | null = null;
    if (input.screenshot !== null && screenshotMime !== null) {
      const imageId = randomBytes(16).toString('hex');
      await trx
        .insertInto('feedback_images')
        .values({
          id: imageId,
          mime_type: screenshotMime,
          data: Buffer.from(input.screenshot.data),
        })
        .execute();
      screenshotUrl = `${env.PUBLIC_ORIGIN}/api/v1/feedback/images/${imageId}`;
    }

    let issue: GithubIssue;
    try {
      issue = await createGithubIssue({
        token: github.token,
        repo: github.repo,
        type: input.type,
        message: input.message,
        context: input.context,
        screenshotUrl,
        fetchImpl: input.fetchImpl,
      });
    } catch {
      throw new HttpError(
        502,
        'FEEDBACK_GITHUB_FAILED',
        'La création de l’issue GitHub a échoué. Réessayez plus tard.',
      );
    }

    try {
      await emitNotification(trx, {
        userId: input.userId,
        kind: 'FEEDBACK_ISSUE',
        ref: String(issue.number),
        payload: { url: issue.html_url, type: input.type },
      });
    } catch (error) {
      await compensateNotificationFailure(issue, github, input.fetchImpl);
      throw error;
    }

    return { url: issue.html_url, number: issue.number };
  });
}
