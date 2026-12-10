import { Elysia } from 'elysia';
import {
  appendVary,
  COMPRESSION_MIN_BYTES,
  compressBytes,
  type Encoding,
  negotiateEncoding,
} from './compression';

export interface CompressionOptions {
  minBytes?: number;
}

// Forme JSON nue rendue par une route : objet simple ou tableau. Tout le reste
// (Response, Blob, Date, flux, fichier, null, chaîne, nombre, booléen) est
// laissé intact : resérialiser `"foo"` en JSON produirait `"\"foo\""`.
const isJsonPayload = (value: unknown): boolean => {
  if (value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return true;

  // `Date`, `Blob`, `Response` et `ReadableStream` portent leur propre
  // prototype : ils ne passent jamais le test ci-dessous.
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

const isJsonType = (contentType: string | null): boolean =>
  contentType !== null &&
  (contentType.split(';')[0] ?? '').trim().toLowerCase() === 'application/json';

// En-têtes que la négociation réécrit elle-même : jamais recopiés tels quels,
// sinon la longueur ou l'encodage d'origine survivraient au nouveau corps.
const estEnteteDeNegociation = (key: string): boolean => {
  const lowered = key.toLowerCase();
  return lowered === 'content-length' || lowered === 'content-encoding';
};

// Copie en conservant les en-têtes répétés : `.set()` n'en garderait qu'un,
// alors que `set-cookie` peut légitimement apparaître plusieurs fois.
const appendHeaders = (target: Headers, source: Headers): void => {
  for (const [key, value] of source.entries()) {
    if (estEnteteDeNegociation(key)) continue;
    target.append(key, value);
  }
};

// Rien de ce qu'un hook précédent a posé dans `set.headers` n'est perdu.
const recopierEntetesDeclares = (target: Headers, declares: Record<string, unknown>): void => {
  for (const [key, value] of Object.entries(declares)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const item of value) target.append(key, String(item));
      continue;
    }
    target.append(key, String(value));
  }
};

// Jamais de double encodage : un hook précédent a déjà posé l'en-tête.
const aUnDoubleEncodage = (headers: Record<string, unknown>): boolean => {
  const declaredEncoding = headers['Content-Encoding'] ?? headers['content-encoding'];
  return typeof declaredEncoding === 'string' && declaredEncoding !== '';
};

const lireVary = (headers: Record<string, unknown>): string | null =>
  typeof headers.Vary === 'string' ? headers.Vary : null;

// Variante identité : elle partage l'URL avec la variante compressée et doit
// donc annoncer la dimension, sinon un cache partagé sert l'une pour l'autre.
// Sans JSON nu, c'est Elysia qui porte l'en-tête, rien à faire ici.
const annoncerIdentite = (
  headers: Record<string, unknown>,
  currentVary: string | null,
  isBareJson: boolean,
): void => {
  if (!isBareJson) return;
  headers.Vary = appendVary(currentVary, 'accept-encoding');
};

// Corps prêt à être mesuré puis encodé, quelle que soit son origine.
interface CorpsPrepare {
  status: number;
  statusText: string | undefined;
  existingVary: string | null;
  source: Uint8Array<ArrayBuffer>;
}

// Sans corps, il n'y a rien à encoder : 204 et 304 n'en portent pas, et un
// statut hors 2xx/3xx n'en porte pas non plus côté `Response`.
const aUnCorps = (status: number): boolean => status >= 200 && status !== 204 && status !== 304;

// JSON nu : la réponse n'est pas encore sérialisée, c'est nous qui produisons
// le corps. Le statut vient du hook, jamais de la valeur.
const preparerJsonNu = (
  response: unknown,
  declaredStatus: unknown,
  currentVary: string | null,
  headers: Headers,
): CorpsPrepare | null => {
  const status = typeof declaredStatus === 'number' ? declaredStatus : 200;
  if (!aUnCorps(status)) return null;

  headers.set('content-type', 'application/json; charset=utf-8');

  return {
    status,
    statusText: undefined,
    existingVary: currentVary,
    source: new TextEncoder().encode(JSON.stringify(response)),
  };
};

// `Response` déjà matérialisée : seules les réponses JSON non encodées et
// porteuses d'un corps sont reprises.
const preparerReponse = async (
  response: Response,
  headers: Headers,
): Promise<CorpsPrepare | null> => {
  if (response.headers.get('content-encoding')) return null;
  if (!isJsonType(response.headers.get('content-type'))) return null;

  const status = response.status;
  if (!aUnCorps(status)) return null;

  appendHeaders(headers, response.headers);

  return {
    status,
    statusText: response.statusText,
    existingVary: response.headers.get('vary'),
    source: new Uint8Array(await response.arrayBuffer()),
  };
};

// Forme rendue par le hook et en-têtes déjà déclarés : tout ce qu'il faut pour
// choisir la source du corps.
interface CandidatCorps {
  response: unknown;
  isBareJson: boolean;
  declaredStatus: unknown;
  currentVary: string | null;
  headers: Headers;
}

// Choix de la source selon la forme rendue : JSON nu, `Response`, ou rien.
const preparerCorps = async ({
  response,
  isBareJson,
  declaredStatus,
  currentVary,
  headers,
}: CandidatCorps): Promise<CorpsPrepare | null> => {
  if (isBareJson) return preparerJsonNu(response, declaredStatus, currentVary, headers);
  if (!(response instanceof Response)) return null;
  return preparerReponse(response, headers);
};

const compresserReponse = (corps: CorpsPrepare, encoding: Encoding, headers: Headers): Response => {
  const body = compressBytes(corps.source, encoding);

  const result = new Headers();
  appendHeaders(result, headers);
  result.set('content-type', 'application/json; charset=utf-8');
  result.set('content-encoding', encoding);
  result.set('content-length', String(body.byteLength));
  result.set('vary', appendVary(corps.existingVary ?? headers.get('vary'), 'accept-encoding'));

  return new Response(body, {
    status: corps.status,
    statusText: corps.statusText,
    headers: result,
  });
};

// Compression des réponses JSON de l'API. Les fichiers statiques ne passent pas
// ici : `static.ts` et `routes/blasons.ts` compressent eux-mêmes, avec un cache
// indexé sur le mtime.
export const compressionPlugin = (options: CompressionOptions = {}) => {
  const minBytes = options.minBytes ?? COMPRESSION_MIN_BYTES;

  return new Elysia({ name: 'compression' }).onAfterHandle(
    { as: 'global' },
    async ({ response, request, set }) => {
      // Une réponse HEAD n'a pas de corps à encoder.
      if (request.method === 'HEAD') return;
      if (aUnDoubleEncodage(set.headers)) return;

      const currentVary = lireVary(set.headers);
      // JSON nu : nous produisons le corps nous-mêmes. Toute autre forme est
      // laissée à Elysia.
      const isBareJson = !(response instanceof Response) && isJsonPayload(response);

      const encoding = negotiateEncoding(request.headers.get('accept-encoding'));

      if (!encoding) {
        annoncerIdentite(set.headers, currentVary, isBareJson);
        return;
      }

      const headers = new Headers();
      recopierEntetesDeclares(headers, set.headers);

      const corps = await preparerCorps({
        response,
        isBareJson,
        declaredStatus: set.status,
        currentVary,
        headers,
      });
      if (!corps) return;

      if (corps.source.byteLength >= minBytes) {
        return compresserReponse(corps, encoding, headers);
      }

      // Corps trop petit : jamais compressé. Le JSON nu repart par Elysia, la
      // `Response` est rendue telle quelle, avec ses en-têtes.
      annoncerIdentite(set.headers, currentVary, isBareJson);
      if (isBareJson) return;

      // Le corps a déjà été lu pour mesurer sa taille : le renvoyer tel quel,
      // sinon Elysia émettrait une Response dont le flux est consommé
      // (`TypeError: Body object should not be disturbed or locked`).
      return new Response(corps.source, {
        status: corps.status,
        statusText: corps.statusText,
        headers,
      });
    },
  );
};
