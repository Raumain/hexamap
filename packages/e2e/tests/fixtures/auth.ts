import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';

// Contrat partagé entre `global-setup.ts` (qui crée le compte et enregistre la
// collection de démonstration) et les specs (qui consomment l'état enregistré).
// Aucune donnée n'est devinée : un compte unique est créé par exécution, puis
// son `storageState` est réutilisé par tous les tests.

const e2ePackageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Répertoire ignoré par Git : il contient un cookie de session valide. */
export const authDirectory = path.join(e2ePackageRoot, '.auth');

/** Fichier `storageState` attendu par `use.storageState` dans la configuration. */
export const storageStatePath = path.join(authDirectory, 'state.json');

/** Compte créé par le `globalSetup`, avec les catégories réellement obtenues. */
export const accountPath = path.join(authDirectory, 'account.json');

export const E2E_PASSWORD = 'Grattage-E2E-2026!9';

const REGISTRATION_TIMEOUT = 30_000;

/**
 * Inscrit un compte neuf par l'interface réelle.
 *
 * Better Auth plafonne `/sign-up/email` à trois requêtes par fenêtre glissante
 * de dix secondes et par IP (règle de production). Le banc E2E partage une
 * seule IP et enchaîne parfois plusieurs inscriptions rapprochées : un 429 est
 * un comportement attendu du serveur, pas un échec du parcours. La requête est
 * donc rejouée une fois la fenêtre écoulée, avec le `X-Retry-After` annoncé par
 * le serveur — sans relâcher aucune assertion sur le compte créé.
 */
export async function registerFreshPlayerThroughUi(
  page: Page,
  player: { pseudo: string; email: string },
): Promise<void> {
  await page.goto('/register', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Inscription' }).waitFor();

  await page.getByLabel('Pseudo').fill(player.pseudo);
  await page.getByLabel(/^Adresse e-mail/).fill(player.email);
  await page.getByLabel(/^Mot de passe/).fill(E2E_PASSWORD);
  await page.getByLabel(/^Confirmation du mot de passe/).fill(E2E_PASSWORD);

  const submit = page.getByRole('button', { name: "S'inscrire" });
  let accepted = false;
  for (let attempt = 0; attempt < 3; attempt += 1) {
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
    accepted = true;
    break;
  }

  if (!accepted) {
    throw new Error('Inscription E2E toujours limitée par le débit après trois tentatives.');
  }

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
  pseudo: string;
  email: string;
  password: string;
  /** Catégories dont l'inscription a réellement obtenu au moins une carte. */
  categories: Category[];
  ticketsScratched: number;
  createdAt: string;
}

export function readAccountFixture(): AccountFixture {
  try {
    return JSON.parse(readFileSync(accountPath, 'utf8')) as AccountFixture;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Compte E2E introuvable (${accountPath}). Le « globalSetup » n'a pas abouti : ${detail}`,
    );
  }
}
