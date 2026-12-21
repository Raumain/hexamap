import { FEEDBACK_MESSAGE_MAX, FEEDBACK_MESSAGE_MIN } from '@hexamap/shared';
import { Elysia, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import { type FeedbackScreenshot, submitFeedback } from '../services/feedback';

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

const feedbackTypeSchema = t.Union([t.Literal('bug'), t.Literal('suggestion')]);

const IMAGE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const imageNotFound = { code: 'FEEDBACK_IMAGE_NOT_FOUND', message: 'Image introuvable.' };

async function readScreenshot(file: File): Promise<FeedbackScreenshot> {
  return {
    mimeType: file.type,
    data: new Uint8Array(await file.arrayBuffer()),
  };
}

/**
 * Route protégée de signalement : un multipart avec le type, le message, le
 * contexte technique borné et une capture facultative. La capture est revalidée
 * côté service (taille exacte en octets et MIME autorisé).
 */
export function feedbackRoutes({ fetchImpl }: { fetchImpl: typeof fetch }) {
  return new Elysia({ name: 'routes.feedback', prefix: '/feedback' }).use(authPlugin).post(
    '/',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        const screenshot = body.screenshot ? await readScreenshot(body.screenshot) : null;
        const result = await submitFeedback({
          userId: user.id,
          type: body.type,
          message: body.message,
          context: {
            page: body.page ?? '',
            userAgent: body.userAgent ?? '',
            language: body.language ?? '',
            release: body.release ?? '',
          },
          screenshot,
          fetchImpl,
        });
        set.status = 201;
        return result;
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        throw error;
      }
    },
    {
      body: t.Object({
        type: feedbackTypeSchema,
        message: t.String({
          minLength: FEEDBACK_MESSAGE_MIN,
          maxLength: FEEDBACK_MESSAGE_MAX,
        }),
        page: t.Optional(t.String({ maxLength: 500 })),
        userAgent: t.Optional(t.String({ maxLength: 500 })),
        language: t.Optional(t.String({ maxLength: 32 })),
        release: t.Optional(t.String({ maxLength: 64 })),
        screenshot: t.Optional(t.File({ maxSize: '2m' })),
      }),
      response: {
        201: t.Object({ url: t.String(), number: t.Integer() }, { additionalProperties: false }),
        401: errorSchema,
        403: errorSchema,
        422: errorSchema,
        429: errorSchema,
        500: errorSchema,
        502: errorSchema,
        503: errorSchema,
      },
    },
  );
}

/**
 * Image publique d'une capture : identifiant aléatoire non devinable, servie
 * avec son MIME stocké et un cache immuable d'un an.
 */
export const feedbackImageRoutes = new Elysia({ name: 'routes.feedback-images' }).get(
  '/feedback/images/:id',
  async ({ params, set }) => {
    const row = await db
      .selectFrom('feedback_images')
      .select(['mime_type', 'data'])
      .where('id', '=', params.id)
      .executeTakeFirst();

    if (!row) {
      set.status = 404;
      return imageNotFound;
    }

    return new Response(new Uint8Array(row.data), {
      status: 200,
      headers: {
        'Content-Type': row.mime_type,
        'Cache-Control': IMAGE_CACHE_CONTROL,
        'Content-Length': String(row.data.byteLength),
      },
    });
  },
  {
    params: t.Object({ id: t.String({ minLength: 1, maxLength: 128 }) }),
  },
);
