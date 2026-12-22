import { palmaresArchiveKind } from '@hexamap/shared';
import { Elysia, t } from 'elysia';
import { errorSchema } from '../lib/error-schema';
import { HttpError } from '../lib/http-error';
import { loadArchiveWeeks, loadPalmaresArchive } from '../services/palmares-archive';
import { palmaresCardSchema, playerSchema } from './palmares';

/**
 * Les archives du Palmarès, **publiques** : une page indexable ne peut pas
 * demander une session. Elles lisent le règlement gelé et ne portent que ce
 * qu'une vitrine publique accepte déjà de montrer — un pseudo, un score, des
 * planches. Le lien vers la vitrine est décidé par le web (`profilePublic`).
 */

const archiveWinnerSchema = t.Object(
  {
    rank: t.Integer(),
    score: t.Integer(),
    tableauId: t.Union([t.String(), t.Null()]),
    player: playerSchema,
    cards: t.Array(palmaresCardSchema),
  },
  { additionalProperties: false },
);

const weekSchema = t.Object(
  { label: t.String(), settledAt: t.String() },
  { additionalProperties: false },
);

const weeksSchema = t.Object({ weeks: t.Array(weekSchema) }, { additionalProperties: false });

const archiveSchema = t.Object(
  {
    kind: t.Union([t.Literal('WEEK'), t.Literal('DAY')]),
    label: t.String(),
    settledAt: t.String(),
    winners: t.Array(archiveWinnerSchema),
  },
  { additionalProperties: false },
);

export const palmaresArchiveRoutes = new Elysia({ name: 'routes.palmares-archive' })
  .get(
    '/archives/palmares',
    async () => {
      const weeks = await loadArchiveWeeks();
      return {
        weeks: weeks.map((week) => ({
          label: week.label,
          settledAt: week.settledAt.toISOString(),
        })),
      };
    },
    { response: { 200: weeksSchema } },
  )
  .get(
    '/archives/palmares/:label',
    async ({ params, set }) => {
      if (palmaresArchiveKind(params.label) === null) {
        set.status = 400;
        return {
          code: 'PALMARES_INVALID_LABEL',
          message: `La période ${params.label} n'est pas valide.`,
        };
      }

      try {
        return await loadPalmaresArchive(params.label);
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        throw error;
      }
    },
    {
      params: t.Object({ label: t.String({ minLength: 1, maxLength: 10 }) }),
      response: {
        200: archiveSchema,
        400: errorSchema,
        404: errorSchema,
      },
    },
  );
