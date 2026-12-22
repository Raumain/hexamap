import { SECRET_KEYS } from '@hexamap/shared/secrets';
import { Elysia, t } from 'elysia';
import { errorSchema } from '../lib/error-schema';
import { invalidatePlayerSeoCache } from '../lib/seo-body-loader';
import { unauthorized } from '../lib/unauthorized';
import { authPlugin } from '../middleware/auth';
import { loadProfileSettings, saveProfileSettings, setProfileTitle } from '../services/profile';

const profileSchema = t.Object(
  {
    pseudo: t.Union([t.String(), t.Null()]),
    bio: t.Union([t.String(), t.Null()]),
    profilePublic: t.Boolean(),
    // Le titre est rendu en libellé, jamais en clé : la clé ne quitte pas l'API.
    title: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

/**
 * Le corps accepte `null` — effacer son titre — ou une des dix clés du
 * catalogue. Une clé inventée est donc refusée par le schéma (422) avant
 * d'atteindre le service : la liste fermée reste l'autorité.
 */
const titleBodySchema = t.Union([t.Null(), ...SECRET_KEYS.map((key) => t.Literal(key))]);

const titleSchema = t.Object(
  { title: t.Union([t.String(), t.Null()]) },
  { additionalProperties: false },
);

/**
 * Réglages de la vitrine : biographie et visibilité. Le pseudo n'est pas
 * modifiable ici — il reste l'identité Better Auth, validée à l'inscription.
 * La lecture et l'écriture vivent sur la même paire route/service : les
 * réglages se relisent ici, jamais depuis l'export du compte.
 */
export const profileRoutes = new Elysia({ name: 'routes.profile' })
  .use(authPlugin)
  .get(
    '/profile',
    async ({ user, set }) => {
      // `authPlugin` rend déjà le 401 ; le garde garde le type de `user` sûr.
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const settings = await loadProfileSettings(user.id);

      return {
        profile: {
          pseudo: user.pseudo,
          bio: settings.bio,
          profilePublic: settings.profilePublic,
          title: settings.title,
        },
      };
    },
    {
      response: {
        200: t.Object({ profile: profileSchema }, { additionalProperties: false }),
        401: errorSchema,
      },
    },
  )
  .patch(
    '/profile',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      await saveProfileSettings(user.id, {
        bio: body.bio,
        profilePublic: body.profilePublic,
      });
      invalidatePlayerSeoCache();
      const settings = await loadProfileSettings(user.id);

      return {
        profile: {
          pseudo: user.pseudo,
          bio: settings.bio,
          profilePublic: settings.profilePublic,
          title: settings.title,
        },
      };
    },
    {
      body: t.Object(
        {
          bio: t.Optional(t.Union([t.String({ maxLength: 280 }), t.Null()])),
          profilePublic: t.Optional(t.Boolean()),
        },
        { additionalProperties: false },
      ),
      response: {
        200: t.Object({ profile: profileSchema }, { additionalProperties: false }),
        401: errorSchema,
      },
    },
  )
  /**
   * Le titre de profil : un cosmétique choisi parmi les secrets **débloqués**.
   * L'appartenance à `user_secrets` est vérifiée côté serveur — le client ne
   * décide jamais de ce qu'il possède. `null` efface le titre.
   */
  .patch(
    '/profile/title',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const result = await setProfileTitle(user.id, body.title);

      if (!result.ok) {
        set.status = 403;
        return {
          code: 'SECRET_NOT_UNLOCKED',
          message: "Ce titre n'est pas encore débloqué.",
        };
      }

      invalidatePlayerSeoCache();
      // La clé reste en base ; la réponse ne porte que le libellé.
      return { title: result.title };
    },
    {
      body: t.Object({ title: titleBodySchema }, { additionalProperties: false }),
      response: {
        200: titleSchema,
        401: errorSchema,
        403: errorSchema,
      },
    },
  );
