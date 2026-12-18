import { SECRET_KEYS, secretByKey } from '@hexamap/shared/secrets';
import { Elysia, status, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import { setCommuneCoeur } from '../services/commune-coeur';
import { loadAccountProfileSettings } from '../services/profile';
import { setFrame, setPins } from '../services/showcase';

const communeCoeurSchema = t.Object(
  { codeInsee: t.String(), nom: t.String() },
  { additionalProperties: false },
);

const communeCoeurNullableSchema = t.Union([communeCoeurSchema, t.Null()]);

const showcaseCategorySchema = t.Union([
  t.Literal('REGION'),
  t.Literal('DEPARTEMENT'),
  t.Literal('COMMUNE'),
  t.Literal('RUE'),
  t.Literal('MONUMENT'),
]);

const pinRaritySchema = t.Union([
  t.Literal('COMMUNE'),
  t.Literal('INHABITUELLE'),
  t.Literal('RARE'),
  t.Literal('EPIQUE'),
  t.Literal('LEGENDAIRE'),
  t.Literal('MYTHIQUE'),
  t.Null(),
]);

const pinnedCardSchema = t.Object(
  {
    position: t.Integer(),
    userCardId: t.String(),
    category: showcaseCategorySchema,
    refCode: t.String(),
    rarity: pinRaritySchema,
    nom: t.String(),
    score: t.Union([t.Integer(), t.Null()]),
    blasonUrl: t.Union([t.String(), t.Null()]),
    blasonCredit: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

const profileSchema = t.Object(
  {
    pseudo: t.Union([t.String(), t.Null()]),
    bio: t.Union([t.String(), t.Null()]),
    profilePublic: t.Boolean(),
    // Le titre est rendu en libellé, jamais en clé : la clé ne quitte pas l'API.
    title: t.Union([t.String(), t.Null()]),
    communeCoeur: communeCoeurNullableSchema,
    pins: t.Array(pinnedCardSchema),
    frame: t.Union([t.String(), t.Null()]),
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
  {
    title: t.Union([t.String(), t.Null()]),
    communeCoeur: communeCoeurNullableSchema,
  },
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
          communeCoeur: settings.communeCoeur,
          pins: settings.pins,
          frame: settings.frame,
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

      const settings = await loadAccountProfileSettings(db, user.id);

      return {
        profile: {
          pseudo: user.pseudo,
          bio: settings.bio,
          profilePublic: settings.profilePublic,
          title: settings.title,
          communeCoeur: settings.communeCoeur,
          pins: settings.pins,
          frame: settings.frame,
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
        const settings = await loadAccountProfileSettings(db, user.id);
        return { title: null, communeCoeur: settings.communeCoeur };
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

      // La clé reste en base ; la réponse ne porte que le libellé.
      const settings = await loadAccountProfileSettings(db, user.id);
      return {
        title: secretByKey(body.title)?.title ?? null,
        communeCoeur: settings.communeCoeur,
      };
    },
    {
      body: t.Object({ title: titleBodySchema }, { additionalProperties: false }),
      response: {
        200: titleSchema,
        401: errorSchema,
        403: errorSchema,
      },
    },
  )
  /**
   * Commune de cœur : `null` la retire. Le code est validé contre
   * `ref_communes` par le service ; un code inconnu répond 404 sans rien écrire.
   */
  .put(
    '/profile/commune-coeur',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        const communeCoeur = await setCommuneCoeur(db, user.id, body.codeInsee);
        return { communeCoeur };
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        throw error;
      }
    },
    {
      body: t.Object(
        { codeInsee: t.Union([t.String(), t.Null()]) },
        { additionalProperties: false },
      ),
      transform({ body }) {
        // Elysia filtre les propriétés inconnues avant validation : refuser
        // explicitement une clé hors schéma sans changer le comportement global.
        if (
          typeof body === 'object' &&
          body !== null &&
          Object.keys(body).some((key) => key !== 'codeInsee')
        ) {
          throw status(422, { code: 'VALIDATION', message: 'Corps invalide.' });
        }
      },
      response: {
        200: t.Object(
          { communeCoeur: communeCoeurNullableSchema },
          { additionalProperties: false },
        ),
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        422: errorSchema,
      },
    },
  )
  /** Cartes épinglées de la vitrine : tableau ordonné, cinq cartes au plus. */
  .put(
    '/profile/pins',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await setPins(db, user.id, body.userCardIds);
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        throw error;
      }
    },
    {
      body: t.Object({ userCardIds: t.Array(t.String()) }, { additionalProperties: false }),
      transform({ body }) {
        if (
          typeof body === 'object' &&
          body !== null &&
          Object.keys(body).some((key) => key !== 'userCardIds')
        ) {
          throw status(422, { code: 'VALIDATION', message: 'Corps invalide.' });
        }
      },
      response: {
        200: t.Object({ pins: t.Array(pinnedCardSchema) }, { additionalProperties: false }),
        401: errorSchema,
        403: errorSchema,
        409: errorSchema,
        422: errorSchema,
      },
    },
  )
  /** Cadre de profil : `null` le retire, une clé connue et débloquée le choisit. */
  .put(
    '/profile/frame',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await setFrame(db, user.id, body.frame);
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        throw error;
      }
    },
    {
      body: t.Object({ frame: t.Union([t.String(), t.Null()]) }, { additionalProperties: false }),
      transform({ body }) {
        if (
          typeof body === 'object' &&
          body !== null &&
          Object.keys(body).some((key) => key !== 'frame')
        ) {
          throw status(422, { code: 'VALIDATION', message: 'Corps invalide.' });
        }
      },
      response: {
        200: t.Object({ frame: t.Union([t.String(), t.Null()]) }, { additionalProperties: false }),
        401: errorSchema,
        403: errorSchema,
        422: errorSchema,
      },
    },
  );
