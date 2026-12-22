import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { accountPath, currentWorkerIndex } from '../../fixtures/worker-pool';

export {
  accountPath,
  authDirectory,
  currentWorkerIndex,
  e2ePackageRoot,
  storageStatePath,
  workerAuthDirectory,
} from '../../fixtures/worker-pool';

// Contrat partagé entre `global-setup.ts` (qui provisionne un compte principal
// et un second compte par worker) et les specs (qui consomment les états
// enregistrés de leur worker). Aucune donnée n'est devinée : chaque worker
// possède ses propres identifiants dans `.auth/workers/<index>/`.

export const E2E_PASSWORD = 'Grattage-E2E-2026!9';

const REGISTRATION_TIMEOUT = 30_000;
const MAX_REGISTRATION_ATTEMPTS = 3;

interface PlayerIdentity {
  pseudo: string;
  email: string;
}

/**
 * Attend le formulaire d'inscription puis remplit ses quatre champs. Le mot de
 * passe est paramétrable car le parcours critique garde le sien.
 */
export async function fillRegistrationFields(
  page: Page,
  player: PlayerIdentity,
  password = E2E_PASSWORD,
): Promise<void> {
  await page.getByRole('heading', { name: 'Inscription' }).waitFor();

  await page.getByLabel('Pseudo').fill(player.pseudo);
  await page.getByLabel(/^Adresse e-mail/).fill(player.email);
  await page.getByLabel(/^Mot de passe/).fill(password);
  await page.getByLabel(/^Confirmation du mot de passe/).fill(password);
}

/**
 * Soumet le formulaire d'inscription en absorbant la limitation de débit.
 *
 * Better Auth plafonne `/sign-up/email` à trois requêtes par fenêtre glissante
 * de dix secondes et par IP (règle de production). Le banc E2E partage une
 * seule IP et enchaîne parfois plusieurs inscriptions rapprochées : un 429 est
 * un comportement attendu du serveur, pas un échec du parcours. La requête est
 * donc rejouée une fois la fenêtre écoulée, avec le `X-Retry-After` annoncé par
 * le serveur — sans relâcher aucune assertion sur le compte créé.
 */
export async function clickRegistrationSubmit(page: Page): Promise<void> {
  const submit = page.getByRole('button', { name: "S'inscrire" });

  for (let attempt = 0; attempt < MAX_REGISTRATION_ATTEMPTS; attempt += 1) {
    const responsePromise = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/auth/sign-up/email' &&
        response.request().method() === 'POST',
    );
    await submit.click();
    const response = await responsePromise;

    if (response.status() === 429) {
      const retryAfter = Number(response.headers()['x-retry-after']);
      const delaySeconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 10;
      await page.waitForTimeout(delaySeconds * 1000 + 250);
      continue;
    }

    if (!response.ok()) {
      throw new Error(`Inscription E2E refusée (${response.status()}) : ${await response.text()}`);
    }
    return;
  }

  throw new Error('Inscription E2E toujours limitée par le débit après trois tentatives.');
}

/** Inscrit un compte neuf par l'interface réelle et attend son accueil. */
export async function registerFreshPlayerThroughUi(
  page: Page,
  player: PlayerIdentity,
  password = E2E_PASSWORD,
): Promise<void> {
  await page.goto('/register', { waitUntil: 'domcontentloaded' });
  await fillRegistrationFields(page, player, password);
  await clickRegistrationSubmit(page);

  await page
    .getByRole('heading', { name: `Bienvenue, ${player.pseudo}.` })
    .waitFor({ timeout: REGISTRATION_TIMEOUT });
}

export const CATEGORIES = ['REGION', 'DEPARTEMENT', 'COMMUNE', 'RUE'] as const;

export type Category = (typeof CATEGORIES)[number];

/** Libellés affichés dans le filtre de la collection (`COLLECTION.categoryLabel`). */
export const CATEGORY_LABELS: Record<Category, string> = {
  REGION: 'Région',
  DEPARTEMENT: 'Département',
  COMMUNE: 'Commune',
  RUE: 'Rue',
};

export interface AccountFixture {
  /** Identifiant Better Auth du compte principal du worker. */
  userId: string;
  pseudo: string;
  email: string;
  password: string;
  /** Catégories dont l'inscription a réellement obtenu au moins une carte. */
  categories: Category[];
  ticketsScratched: number;
  createdAt: string;
}

export function readAccountFixture(workerIndex = currentWorkerIndex()): AccountFixture {
  const path = accountPath(workerIndex);
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as AccountFixture;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Compte E2E introuvable (${path}). Le « globalSetup » n'a pas abouti : ${detail}`,
    );
  }
}
