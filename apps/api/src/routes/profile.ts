import { SECRET_KEYS, secretByKey } from '@hexamap/shared/secrets';
import { Elysia, t } from 'elysia';
import { db } from '../db';
import { invalidatePlayerSeoCache } from '../lib/seo-body';
import { authPlugin } from '../middleware/auth';
import { loadAccountProfileSettings } from '../services/profile';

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

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

// `authPlugin` rend déjà le 401 ; le garde garde le type de `user` sûr.
const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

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
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const settings = await loadAccountProfileSettings(db, user.id);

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

      const bio =
        body.bio === undefined ? undefined : body.bio === null ? null : body.bio.trim() || null;

      await db
        .insertInto('user_profiles')
        .values({
          user_id: user.id,
          bio: bio ?? null,
          profile_public: body.profilePublic ?? true,
        })
        .onConflict((oc) =>
          oc.column('user_id').doUpdateSet({
            updated_at: new Date(),
            ...(bio === undefined ? {} : { bio }),
            ...(body.profilePublic === undefined ? {} : { profile_public: body.profilePublic }),
          }),
        )
        .execute();

      invalidatePlayerSeoCache();
      const settings = await loadAccountProfileSettings(db, user.id);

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

      if (body.title === null) {
        await db
          .insertInto('user_profiles')
          .values({ user_id: user.id, title: null })
          .onConflict((oc) =>
            oc.column('user_id').doUpdateSet({ title: null, updated_at: new Date() }),
          )
          .execute();
        invalidatePlayerSeoCache();
        return { title: null };
      }

      const unlocked = await db
        .selectFrom('user_secrets')
        .select('secret_key')
        .where('user_id', '=', user.id)
        .where('secret_key', '=', body.title)
        .executeTakeFirst();

      if (!unlocked) {
        set.status = 403;
        return {
          code: 'SECRET_NOT_UNLOCKED',
          message: "Ce titre n'est pas encore débloqué.",
        };
      }

      await db
        .insertInto('user_profiles')
        .values({ user_id: user.id, title: body.title })
        .onConflict((oc) =>
          oc.column('user_id').doUpdateSet({ title: body.title, updated_at: new Date() }),
        )
        .execute();

      invalidatePlayerSeoCache();
      // La clé reste en base ; la réponse ne porte que le libellé.
      return { title: secretByKey(body.title)?.title ?? null };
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
