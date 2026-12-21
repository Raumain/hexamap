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
