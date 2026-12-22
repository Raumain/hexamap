import { mkdir, rm, writeFile } from 'node:fs/promises';
import { type APIRequestContext, type APIResponse, request } from '@playwright/test';
import { CURRENT_RELEASE_ID } from '../../apps/web/src/content/releases';
import { releaseNotesSeenKey } from '../../apps/web/src/lib/release-notes';
import { createDb } from '../db/src/index';
import {
  ensureSecondAccount,
  type StorageState,
  secondStorageStatePath,
  sessionCookies,
} from './fixtures/second-account';
import { ensureComboCards } from './fixtures/tableau-fixture';
import {
  accountPath,
  authDirectory,
  authLocksDirectory,
  resolveWorkerCount,
  storageStatePath,
  workerAuthDirectory,
} from './fixtures/worker-pool';
import { type AccountFixture, CATEGORIES, E2E_PASSWORD } from './tests/fixtures/auth';

// Préparation du banc E2E parallèle : pour chaque worker Playwright, un compte
// principal neuf et son second compte sont provisionnés par l'API, sans
// navigateur. Leurs sessions et métadonnées sont enregistrées sous
// `.auth/workers/<index>/` : chaque worker démarre avec sa propre session déjà
// ouverte, sans polluer ni dépendre des comptes des autres workers.

const STACK_TIMEOUT = 30_000;
const SIGN_UP_MAX_ATTEMPTS = 3;

export default async function globalSetup(): Promise<void> {
  const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:8080';

  // Des verrous laissés par une exécution interrompue bloqueraient les fichiers
  // sérialisés dès le premier `beforeAll`.
  await rm(authLocksDirectory, { recursive: true, force: true });
  await mkdir(authDirectory, { recursive: true });

  const workers = resolveWorkerCount();
  console.log(`[e2e] Préparation de ${workers} worker(s) isolé(s) sur ${baseURL}.`);

  for (let index = 0; index < workers; index += 1) {
    await provisionWorker(index, baseURL);
  }
}

async function provisionWorker(index: number, baseURL: string): Promise<void> {
  const context = await request.newContext({ baseURL, ignoreHTTPSErrors: true });

  try {
    const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    const pseudo = `e2e-w${index}-${stamp}`.slice(0, 24);
    const email = `${pseudo}@hexamap.test`;

    const signUp = await signUpWithRetry(context, baseURL, { pseudo, email });

    // Le compte principal du worker réclame son carnet de bienvenue avant tout
    // parcours : les specs existantes n'ont pas à composer avec la modale, et
    // le test dédié s'inscrit son propre compte neuf.
    const { cookieHeader, cookies } = sessionCookies(signUp, baseURL);
    const welcomeClaim = await context.post('/api/v1/welcome/claim', {
      headers: { origin: baseURL, cookie: cookieHeader },
      timeout: STACK_TIMEOUT,
    });
    if (!welcomeClaim.ok()) {
      throw new Error(
        `Réclamation du carnet de bienvenue impossible (statut ${welcomeClaim.status()}).`,
      );
    }

    const userId = await sessionUserId(context, cookieHeader, baseURL);

    // Le claim du carnet crédite deux charges bonus qui seraient consommées
    // avant le seau normal, sans armer le compte à rebours ni décrémenter le
    // seau normal. `charges.spec.ts` repose sur l'invariant inverse (seau bonus
    // à zéro, seau normal au plafond) : on neutralise donc les deux charges
    // bonus, comme le faisaient les deux tickets grattés de l'ancien setup.
    await neutralizeWelcomeBonusCharges(userId);

    // Garantit au compte la géographie complète (région, département, commune
    // et rue) que les specs attendent sans dépendre du hasard des tirages.
    await ensureComboCards(userId);

    const state: StorageState = {
      cookies,
      origins: [
        {
          origin: new URL(baseURL).origin,
          localStorage: [{ name: releaseNotesSeenKey(CURRENT_RELEASE_ID), value: '1' }],
        },
      ],
    };

    await mkdir(workerAuthDirectory(index), { recursive: true });
    await writeFile(storageStatePath(index), `${JSON.stringify(state, null, 2)}\n`, 'utf8');

    const account: AccountFixture = {
      userId,
      pseudo,
      email,
      password: E2E_PASSWORD,
      categories: [...CATEGORIES],
      ticketsScratched: 0,
      createdAt: new Date().toISOString(),
    };
    await writeFile(accountPath(index), `${JSON.stringify(account, null, 2)}\n`, 'utf8');

    // Second compte du worker, inscrit par la vraie API : plusieurs parcours
    // exigent deux sessions à la fois (demande d'ami, troc, vitrine d'un autre
    // joueur). Il n'a pas besoin du navigateur ouvert ici, seulement d'une
    // session et d'une carte.
    const second = await ensureSecondAccount(index, { baseURL });
    console.log(
      `[e2e] Worker ${index} prêt : ${pseudo} + second compte ${second.pseudo} ` +
        `(${secondStorageStatePath(index)}).`,
    );
  } finally {
    await context.dispose();
  }
}

/**
 * Remet le seau bonus du carnet à zéro sans toucher au seau normal. La ligne
 * `user_scratch_charges` est créée par `creditBonusCharges` lors du claim ; si
 * elle était absente, `UPDATE` ne modifie aucune ligne et le bonus reste à zéro
 * par défaut, ce qui satisfait le même invariant.
 */
async function neutralizeWelcomeBonusCharges(userId: string): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      '[e2e] DATABASE_URL manquant : les charges bonus du carnet de bienvenue ne peuvent pas être neutralisées.',
    );
  }

  const db = createDb(databaseUrl);
  try {
    await db
      .updateTable('user_scratch_charges')
      .set({ bonus_charges: 0 })
      .where('user_id', '=', userId)
      .execute();
  } finally {
    await db.destroy();
  }
}

async function signUpWithRetry(
  context: APIRequestContext,
  baseURL: string,
  credentials: { pseudo: string; email: string },
): Promise<APIResponse> {
  const headers = { origin: baseURL };
  let last: APIResponse | null = null;

  for (let attempt = 0; attempt < SIGN_UP_MAX_ATTEMPTS; attempt += 1) {
    let response: APIResponse;
    try {
      response = await context.post('/api/auth/sign-up/email', {
        headers,
        data: {
          email: credentials.email,
          password: E2E_PASSWORD,
          name: credentials.pseudo,
          pseudo: credentials.pseudo,
        },
        timeout: STACK_TIMEOUT,
      });
    } catch (error: unknown) {
      throw unreachable(baseURL, error);
    }

    last = response;

    if (response.status() >= 500) {
      throw new Error(
        `La pile E2E répond mal sur ${baseURL} (statut ${response.status()}). ` +
          'Démarrez-la avec `docker compose -f docker-compose.e2e.yml up -d --build db api proxy` ' +
          'puis relancez Playwright.',
      );
    }

    if (response.status() !== 429) return response;

    await waitRetryAfter(response);
  }

  if (last === null) {
    throw new Error('Inscription du compte principal E2E : aucune réponse reçue.');
  }

  throw new Error(
    `Inscription du compte principal E2E refusée après ${SIGN_UP_MAX_ATTEMPTS} tentatives ` +
      `(statut ${last.status()}).`,
  );
}

/** Attend la fenêtre annoncée par `X-Retry-After`, avec une marge courte. */
async function waitRetryAfter(response: APIResponse): Promise<void> {
  const retryAfter = Number(response.headers()['x-retry-after']);
  const delaySeconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 10;
  await sleep(delaySeconds * 1000 + 250);
}

/**
 * Identifiant du joueur inscrit, lu sur la session Better Auth. La fixture a
 * besoin de `user_id` pour rattacher le combo, et le compte est créé à chaque
 * exécution : l'identifiant ne peut pas être deviné.
 */
async function sessionUserId(
  context: APIRequestContext,
  cookieHeader: string,
  baseURL: string,
): Promise<string> {
  let response: APIResponse;
  try {
    response = await context.get('/api/auth/get-session', {
      headers: { cookie: cookieHeader },
      timeout: STACK_TIMEOUT,
    });
  } catch (error: unknown) {
    throw unreachable(baseURL, error);
  }

  if (!response.ok()) {
    throw new Error(
      `Lecture de session impossible pour la fixture de La Planche (statut ${response.status()}).`,
    );
  }

  const userId = userIdOf(await response.json());

  if (userId === null) {
    throw new Error(
      'Session E2E sans identifiant utilisateur : le combo de La Planche ne peut pas être semé.',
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

function unreachable(baseURL: string, error: unknown): Error {
  return new Error(
    `La pile E2E est injoignable sur ${baseURL} (${describeError(error)}). ` +
      'Démarrez-la avec `docker compose -f docker-compose.e2e.yml up -d --build db api proxy` ' +
      'puis relancez Playwright.',
  );
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
