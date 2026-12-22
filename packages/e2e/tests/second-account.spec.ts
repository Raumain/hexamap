import {
  readSecondAccountFixture,
  secondAccountIdentity,
  secondStorageStatePath,
} from '../fixtures/second-account';
import { expect, test } from '../fixtures/test';
import { currentWorkerIndex } from '../fixtures/worker-pool';

// Le second compte n'est pas une ligne SQL : il est inscrit par la vraie route
// d'authentification, et sa session est déposée sur disque. Ce cas prouve que
// le fichier produit est réellement consommable — un cookie mal formé, un
// domaine faux ou un état vide laisseraient la salle retomber sur Le Seuil.

test.describe('Le second compte du banc', () => {
  // Le fixture de test fournit le compte principal du worker : ce fichier le
  // remplace par celui du second compte du même worker.
  test.use({ storageState: secondStorageStatePath() });

  test('second compte — la session du vendeur est réellement authentifiée', async ({ page }) => {
    const fixture = readSecondAccountFixture();

    await page.goto('/collection', { waitUntil: 'domcontentloaded' });

    // Une session absente redirigerait vers Le Seuil : l'URL est le premier
    // signe que le cookie a été accepté.
    await expect(page).toHaveURL(/\/collection/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Aucun formulaire de connexion ne doit subsister dans la page.
    await expect(page.locator('input[type=password]')).toHaveCount(0);

    // La carte semée par la fixture est la seule du compte : le compteur de la
    // collection relie la session à la donnée, pas seulement au cookie.
    const cards = page.getByRole('table', { name: 'Liste des cartes de votre collection' });
    await expect(cards).toBeVisible();
    await expect(cards.getByRole('row')).not.toHaveCount(0);
    await expect(page.getByText(/1 carte au total/)).toBeVisible();

    // Le pseudo est l'identité du compte ; l'état enregistré doit désigner le même.
    expect(fixture.pseudo).toBe(secondAccountIdentity(currentWorkerIndex()).pseudo);
  });
});
