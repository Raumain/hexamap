/**
 * Second compte du banc E2E : un joueur **réel**, inscrit par l'API, avec une
 * session réutilisable et une carte à lui.
 *
 * Plusieurs parcours de la v2 exigent deux sessions simultanées — accepter une
 * demande d'ami, troquer, observer la vitrine d'un autre compte. Chaque worker
 * Playwright reçoit donc son propre second compte (identité fixe dérivée de
 * l'index du worker), avec un `storageState` de la même forme que celui du
 * compte principal : `test.use({ storageState })` peut le consommer tel quel.
 *
 * Le fichier est importable depuis `global-setup.ts` sans effet de bord : la
 * création n'a lieu que si la fonction est appelée, ou si le fichier est
 * exécuté directement.
 */

import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type APIRequestContext, type APIResponse, request } from '@playwright/test';
import { CURRENT_RELEASE_ID } from '../../../apps/web/src/content/releases';
import { releaseNotesSeenKey } from '../../../apps/web/src/lib/release-notes';
import { createDb } from '../../db/src/index';
import {
  currentWorkerIndex,
  resolveWorkerCount,
  secondAccountPath,
  secondStorageStatePath,
  workerAuthDirectory,
} from './worker-pool';

export { secondAccountPath, secondStorageStatePath } from './worker-pool';

/** Commune du référentiel E2E : `${PREFIX}-C-${rarete}-${district}`. */
const CARD_REF = 'E2E-C-RARE-0';
const CARD_SCORE = 1000;
const SECOND_ACCOUNT_PASSWORD = 'Second-E2E-2026!9';
const MAX_AUTH_ATTEMPTS = 3;

export interface SecondAccountIdentity {
  email: string;
  password: string;
  pseudo: string;
}

/**
 * Identité fixe du second compte d'un worker donné. Le pseudo est unique sans
 * tenir compte de la casse (`user_pseudo_lower_idx`), donc il reste stable
 * d'une exécution à l'autre pour chaque worker.
 */
export function secondAccountIdentity(workerIndex: number): SecondAccountIdentity {
  return {
    email: `second-e2e-w${workerIndex}@hexamap.test`,
    password: SECOND_ACCOUNT_PASSWORD,
    pseudo: `e2e-second-w${workerIndex}`,
  };
}

export interface SecondAccountFixture {
  userId: string;
  pseudo: string;
  email: string;
  password: string;
  cardId: string;
}

export interface StorageCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires: number;
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'Lax';
}

export interface StorageState {
  cookies: StorageCookie[];
  origins: { origin: string; localStorage: { name: string; value: string }[] }[];
}

/**
 * Inscrit le second compte du worker (ou le reconnecte s'il existe déjà),
 * enregistre sa session et lui garantit une carte. Idempotent : deux exécutions
 * laissent le même joueur, la même carte et aucun doublon.
 */
export async function ensureSecondAccount(
  workerIndex: number,
  options: {
    baseURL: string;
  },
): Promise<SecondAccountFixture> {
  const { baseURL } = options;
  const identity = secondAccountIdentity(workerIndex);
  const context = await request.newContext({ baseURL, ignoreHTTPSErrors: true });
  let db: ReturnType<typeof createDb> | null = null;

  try {
    const authenticated = await authenticate(context, baseURL, identity);
    const { cookieHeader, cookies } = sessionCookies(authenticated, baseURL);
    const userId = await resolveUserId(context, cookieHeader);

    db = createDb(databaseUrl());
    const cardId = await ensureCard(db, userId);

    await mkdir(workerAuthDirectory(workerIndex), { recursive: true });

    // Ce compte est créé par l’API et ne réclame jamais le carnet de bienvenue :
    // sa modale reste donc en attente et prime sur les notes de version. La
    // version courante est tout de même marquée vue pour que les specs du
    // second compte ne rencontrent jamais la modale des nouveautés.
    const state: StorageState = {
      cookies,
      origins: [
        {
          origin: new URL(baseURL).origin,
          localStorage: [{ name: releaseNotesSeenKey(CURRENT_RELEASE_ID), value: '1' }],
        },
      ],
    };
    await writeFile(
      secondStorageStatePath(workerIndex),
      `${JSON.stringify(state, null, 2)}\n`,
      'utf8',
    );

    const fixture: SecondAccountFixture = {
      userId,
      pseudo: identity.pseudo,
      email: identity.email,
      password: identity.password,
      cardId,
    };
    await writeFile(
      secondAccountPath(workerIndex),
      `${JSON.stringify(fixture, null, 2)}\n`,
      'utf8',
    );

    return fixture;
  } finally {
    await context.dispose();
    if (db !== null) await db.destroy();
  }
}

/**
 * Connexion d'abord : le compte fixe du worker survit d'une exécution à l'autre.
 * Un 429 sur la connexion est attendu quand plusieurs workers se reconnectent
 * ensemble ; il est réessayé après `X-Retry-After` avant de conclure à un échec.
 * L'inscription ne prend le relais que si la connexion a échoué pour une raison
 * autre qu'une limitation de débit persistante.
 */
async function authenticate(
  context: APIRequestContext,
  baseURL: string,
  identity: SecondAccountIdentity,
): Promise<APIResponse> {
  const signIn = await signInWithRetry(context, baseURL, identity);

  if (signIn.ok()) return signIn;

  if (signIn.status() === 429) {
    throw new Error(
      `Connexion du second compte E2E toujours limitée par le débit après ` +
        `${MAX_AUTH_ATTEMPTS} tentatives (statut 429).`,
    );
  }

  const signUp = await signUpWithRetry(context, baseURL, identity);

  if (signUp.ok()) return signUp;

  throw new Error(
    `Second compte E2E du worker inutilisable : connexion refusée (statut ${signIn.status()}) ` +
      `et inscription refusée (statut ${signUp.status()}).`,
  );
}

async function signInWithRetry(
  context: APIRequestContext,
  baseURL: string,
  identity: SecondAccountIdentity,
): Promise<APIResponse> {
  const headers = { origin: baseURL };
  let last: APIResponse | null = null;

  for (let attempt = 0; attempt < MAX_AUTH_ATTEMPTS; attempt += 1) {
    const response = await context.post('/api/auth/sign-in/email', {
      headers,
      data: { email: identity.email, password: identity.password },
    });
    last = response;

    if (response.status() !== 429) return response;

    await waitRetryAfter(response);
  }

  if (last === null) {
    throw new Error('Connexion du second compte E2E : aucune réponse reçue.');
  }

  return last;
}

async function signUpWithRetry(
  context: APIRequestContext,
  baseURL: string,
  identity: SecondAccountIdentity,
): Promise<APIResponse> {
  const headers = { origin: baseURL };
  let last: APIResponse | null = null;

  for (let attempt = 0; attempt < MAX_AUTH_ATTEMPTS; attempt += 1) {
    const response = await context.post('/api/auth/sign-up/email', {
      headers,
      data: {
        email: identity.email,
        password: identity.password,
        name: identity.pseudo,
        pseudo: identity.pseudo,
      },
    });
    last = response;

    if (response.status() !== 429) return response;

    await waitRetryAfter(response);
  }

  if (last === null) {
    throw new Error('Inscription du second compte E2E : aucune réponse reçue.');
  }

  return last;
}

/** Attend la fenêtre annoncée par `X-Retry-After`, avec une marge courte. */
async function waitRetryAfter(response: APIResponse): Promise<void> {
  const retryAfter = Number(response.headers()['x-retry-after']);
  const delaySeconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 10;
  await sleep(delaySeconds * 1000 + 250);
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

/**
 * Cookies de session rendus par la réponse d'authentification, convertis dans
 * la forme attendue par Playwright. `headersArray()` est le seul accès sûr :
 * plusieurs `Set-Cookie` y restent séparés, alors qu'un `Expires` contient une
 * virgule qui casserait un découpage naïf.
 */
export function sessionCookies(
  response: APIResponse,
  baseURL: string,
): { cookieHeader: string; cookies: StorageCookie[] } {
  const domain = new URL(baseURL).hostname;
  const secure = new URL(baseURL).protocol === 'https:';
  const cookies: StorageCookie[] = [];

  for (const header of response.headersArray()) {
    if (header.name.toLowerCase() !== 'set-cookie') continue;
    const parsed = parseSetCookie(header.value, { domain, secure });
    if (parsed !== null) cookies.push(parsed);
  }

  if (cookies.length === 0) {
    throw new Error('La réponse d’authentification E2E ne porte aucun cookie de session.');
  }

  const cookieHeader = cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
  return { cookieHeader, cookies };
}

function parseSetCookie(
  raw: string,
  options: { domain: string; secure: boolean },
): StorageCookie | null {
  const [pair, ...attributes] = raw.split(';');
  if (pair === undefined) return null;

  const separator = pair.indexOf('=');
  if (separator <= 0) return null;

  const name = pair.slice(0, separator).trim();
  const value = pair.slice(separator + 1).trim();
  if (name.length === 0) return null;

  return {
    name,
    value,
    domain: options.domain,
    path: '/',
    expires: expiresOf(attributes),
    httpOnly: true,
    secure: options.secure,
    sameSite: 'Lax',
  };
}

/** `-1` désigne un cookie de session ; `Max-Age` prime sur `Expires`. */
function expiresOf(attributes: string[]): number {
  let maxAge: number | null = null;
  let expires: number | null = null;

  for (const attribute of attributes) {
    const [rawKey, rawValue] = attribute.split('=');
    const key = rawKey?.trim().toLowerCase() ?? '';
    const value = rawValue?.trim() ?? '';

    if (key === 'max-age') {
      const seconds = Number.parseInt(value, 10);
      if (Number.isFinite(seconds)) maxAge = seconds;
    }

    if (key === 'expires') {
      const timestamp = Date.parse(attribute.slice(attribute.indexOf('=') + 1).trim());
      if (Number.isFinite(timestamp)) expires = Math.floor(timestamp / 1000);
    }
  }

  if (maxAge !== null) return Math.floor(Date.now() / 1000) + maxAge;
  if (expires !== null) return expires;
  return -1;
}

async function resolveUserId(context: APIRequestContext, cookieHeader: string): Promise<string> {
  const response = await context.get('/api/auth/get-session', {
    headers: { cookie: cookieHeader },
  });

  if (!response.ok()) {
    throw new Error(
      `Lecture de session impossible pour le second compte E2E (statut ${response.status()}).`,
    );
  }

  const userId = userIdOf(await response.json());

  if (userId === null) {
    throw new Error(
      'Session du second compte E2E sans identifiant utilisateur : sa carte ne peut pas être semée.',
    );
  }

  return userId;
}

/** Extraction défensive : `get-session` rend `null` ou `{ user: { id } }`. */
function userIdOf(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null) return null;

  const user: unknown = Reflect.get(payload, 'user');
  if (typeof user !== 'object' || user === null) return null;

  const id: unknown = Reflect.get(user, 'id');
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/**
 * Une carte, et une seule : suppression ciblée puis insertion, donc un rejeu ne
 * duplique rien. Les annonces du compte partent d'abord, sans quoi la carte
 * resterait référencée par une annonce ouverte.
 */
async function ensureCard(db: ReturnType<typeof createDb>, userId: string): Promise<string> {
  await db.deleteFrom('market_listings').where('seller_id', '=', userId).execute();
  await db.deleteFrom('user_cards').where('user_id', '=', userId).execute();

  const inserted = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: 'COMMUNE',
      ref_code: CARD_REF,
      rarity: 'RARE',
      score: CARD_SCORE,
    })
    .returning('id')
    .executeTakeFirstOrThrow();

  return inserted.id;
}

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;

  if (!url) {
    throw new Error('DATABASE_URL manquant : le second compte E2E ne peut pas recevoir sa carte.');
  }

  return url;
}

export function readSecondAccountFixture(workerIndex = currentWorkerIndex()): SecondAccountFixture {
  const path = secondAccountPath(workerIndex);
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as SecondAccountFixture;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Second compte E2E introuvable (${path}). Le « globalSetup » n'a pas ` + `abouti : ${detail}`,
    );
  }
}

async function main(): Promise<void> {
  const baseURL = process.env.E2E_BASE_URL ?? 'https://hexamap.test';
  const workers = resolveWorkerCount();

  for (let index = 0; index < workers; index += 1) {
    const fixture = await ensureSecondAccount(index, { baseURL });
    console.log(
      `[e2e] Second compte prêt (worker ${index}) : ${fixture.pseudo} ` +
        `(${secondStorageStatePath(index)} → ${fixture.cardId}).`,
    );
  }
}

// Garde d'exécution directe, sans effet de bord à l'import : Playwright charge ce
// module depuis `global-setup.ts`, et `process.argv[1]` y désigne son lanceur.
const entryPoint = process.argv[1];
const isDirectRun =
  entryPoint !== undefined && path.resolve(entryPoint) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
