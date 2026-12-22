/**
 * Erreur applicative transportant un statut HTTP et un code machine stable.
 * Les routes l'attrapent pour construire une réponse `{ code, message }` typée.
 */
export class HttpError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 405 | 409 | 422 | 429 | 500 | 502 | 503,
    readonly code: string,
    message: string,
    /** Champs supplémentaires à joindre à la réponse d'erreur (ex. compteurs de fonte). */
    readonly details?: Readonly<Record<string, unknown>>,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

/** Charge d'erreur commune renvoyée par les routes. */
export type HttpErrorBody = { code: string; message: string };

/** Surface minimale du contexte Elysia permettant de poser le statut HTTP. */
export type HttpErrorSetter = { status?: number | string };

/** Construit la charge d'erreur commune `{ code, message }`. */
export function httpErrorBody(error: HttpError): HttpErrorBody {
  return { code: error.code, message: error.message };
}

/** Pose le statut HTTP puis retourne la charge d'erreur ; relance les erreurs non HttpError. */
export function sendHttpError(set: HttpErrorSetter, error: unknown): HttpErrorBody {
  if (!(error instanceof HttpError)) throw error;
  set.status = error.status;
  return httpErrorBody(error);
}
