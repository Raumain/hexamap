import { Elysia, t } from 'elysia';
import { db } from '../db';
import { authPlugin } from '../middleware/auth';
import { listUnlockedSecrets, loadActiveTitle } from '../services/secrets';

/** Un secret acquis, tel qu'il sort sur le réseau ; partagé avec les tableaux. */
export const unlockedSecretSchema = t.Object(
  {
    key: t.String(),
    label: t.String(),
    description: t.String(),
    payout: t.Number(),
    title: t.Optional(t.String()),
  },
  { additionalProperties: false },
);

const secretsViewSchema = t.Object(
  {
    secrets: t.Array(unlockedSecretSchema),
    // Le titre actif est déjà public une fois choisi ; il évite au front un
    // second appel au profil pour l'afficher en tête de la section privée.
    activeTitle: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

/**
 * Les succès secrets du joueur courant. Aucun secret verrouillé n'est rendu :
 * seules les clés réellement présentes dans `user_secrets` sortent, avec leur
 * libellé résolu côté serveur. Le catalogue reste dans `apps/api`.
 */
export const secretRoutes = new Elysia({ name: 'routes.secrets', prefix: '/secrets' })
  .use(authPlugin)
  .get(
    '/',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const [secrets, activeTitle] = await Promise.all([
        listUnlockedSecrets(db, user.id),
        loadActiveTitle(db, user.id),
      ]);
      return { secrets, activeTitle };
    },
    {
      response: {
        200: secretsViewSchema,
        401: errorSchema,
      },
    },
  );
