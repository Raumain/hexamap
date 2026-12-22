import { t } from 'elysia';

/** Contrat d'erreur commun à toutes les routes : un code stable et un message lisible. */
export const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);
