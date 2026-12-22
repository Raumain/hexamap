import { describe, expect, test } from 'bun:test';
import {
  HttpError,
  type HttpErrorSetter,
  httpErrorBody,
  sendHttpError,
} from '@hexamap/api/lib/http-error';

describe('http-error', () => {
  test('sendHttpError pose le statut de l’erreur et retourne la charge commune', () => {
    const set: HttpErrorSetter = {};
    const error = new HttpError(409, 'CONFLIT', 'Conflit détecté.', { eligible: 2, required: 3 });

    const body = sendHttpError(set, error);

    expect(set.status).toBe(409);
    expect(body).toEqual({ code: 'CONFLIT', message: 'Conflit détecté.' });
  });

  test('sendHttpError relance une erreur non HttpError sans modifier le statut', () => {
    const set: HttpErrorSetter = { status: 200 };
    const error = new Error('panne inattendue');
    let caught: unknown;

    try {
      sendHttpError(set, error);
    } catch (thrown) {
      caught = thrown;
    }

    expect(caught).toBe(error);
    expect(set.status).toBe(200);
  });

  test('httpErrorBody n’inclut pas les details', () => {
    const error = new HttpError(409, 'FONTE_INSUFFISANTE', 'Pas assez de doublons.', {
      eligible: 2,
      required: 5,
    });

    expect(httpErrorBody(error)).toEqual({
      code: 'FONTE_INSUFFISANTE',
      message: 'Pas assez de doublons.',
    });
  });
});
