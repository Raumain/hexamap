import type { BrowserContext, Page } from '@playwright/test';
import { CRAFT_THRESHOLD, craftedScore } from '../../shared/src/atelier';
import {
  ATELIER_RARITY,
  ATELIER_REFS,
  ATELIER_SCORE,
  ATELIER_TABLEAU_NAME,
  clearAtelierCards,
  clearAtelierTableaux,
  seedAtelierGroup,
  seedAtelierTableau,
} from '../fixtures/atelier-fixture';
import { acquireExclusiveLock, LOCK_TIMEOUT_MS } from '../fixtures/exclusive';
import { secondStorageStatePath } from '../fixtures/second-account';
import { expect, test } from '../fixtures/test';
import { readAccountFixture } from './fixtures/auth';

// L'Atelier — la fusion des exemplaires.
//
// Les cas partagent le compte principal du worker et la fusion **consomme** ses
// cartes : ils se jouent donc en série, chacun réinstallant son propre groupe
// avant de fusionner. Les références sont dédiées (`atelier-fixture.ts`) : aucune
// n'est le combo de La Planche, ni une carte du marché ou du troc.
//
// `E2E-C-RARE-1` porte une ligne de `ref_communes` et se lit donc par son nom.
// Les quatre autres références n'en ont pas : la salle les rend sans nom, et le
// banc les désigne par le code que la planche affiche (`INSEE E2E-C-RARE-3`).
// C'est le seul chemin honnête — inventer une commune dans le référentiel du
// banc ajouterait des cartes tirables aux autres specs.

test.describe.configure({ mode: 'serial' });

// Les tableaux de L'Atelier sont éligibles au Palmarès de la semaine : même
// verrou que les fichiers du Palmarès pour ne pas fausser leur classement.
let releasePalmaresLock: (() => void) | null = null;

test.beforeAll(async () => {
  test.setTimeout(LOCK_TIMEOUT_MS + 60_000);
  releasePalmaresLock = await acquireExclusiveLock('palmares');
});

test.afterAll(async () => {
  try {
    await clearAtelierCards(readAccountFixture().userId);
  } finally {
    releasePalmaresLock?.();
  }
});

const COLLECTION_TABLE = 'Liste des cartes de votre collection';

/** Le score qu'annonce la salle et que la fusion produit, calculé par le domaine. */
const CRAFTED_SCORE = craftedScore('EPIQUE', [ATELIER_SCORE, ATELIER_SCORE, ATELIER_SCORE]);

interface OwnedCard {
  id: string;
  category: string;
  refCode: string;
  nom: string;
  rarity: string;
  score: number;
  source: string;
}

async function sessionUserId(context: BrowserContext): Promise<string> {
  const response = await context.request.get('/api/auth/get-session');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as { user: { id: string } | null };
  expect(body.user?.id).toBeTruthy();
  return body.user?.id ?? '';
}

async function ownedCards(page: Page): Promise<OwnedCard[]> {
  const response = await page.request.get('/api/v1/cards?limit=5000');
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { items: OwnedCard[] }).items;
}

/** Une grappe, désignée par le code de référence que sa planche affiche. */
function groupOf(page: Page, refCode: string) {
  return page
    .locator('main')
    .getByRole('listitem')
    .filter({ hasText: `INSEE ${refCode}` });
}

interface ListedSlotCard {
  id: string;
  category: string;
  refCode: string;
  rarity: string;
  score: number;
}

interface ListedTableau {
  id: string;
  name: string;
  total: number;
  cards: {
    region: ListedSlotCard | null;
    departement: ListedSlotCard | null;
    commune: ListedSlotCard | null;
    rue: ListedSlotCard | null;
  };
}

/**
 * Les tableaux du joueur tels que la route les rend : le slot d'une carte est
 * un objet `{ id, refCode, rarity, score }`, et `total` est le score **figé**.
 * La route ne publie pas `source` : la provenance se lit sur `/api/v1/cards`.
 */
async function tableauxOf(page: Page): Promise<ListedTableau[]> {
  const response = await page.request.get('/api/v1/tableaux');
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { items: ListedTableau[] }).items;
}

/** Le refus de la salle : `role="alert"`, avec le message du serveur tel quel. */
function refusal(page: Page) {
  return page.getByRole('alert').filter({ hasText: 'exemplaires libres' });
}

test.describe("L'Atelier", () => {
  test('trois doublons fusionnent en une carte du palier supérieur, marquée à la fusion', async ({
    page,
  }) => {
    const userId = await sessionUserId(page.context());
    await seedAtelierGroup(userId, ATELIER_REFS.craft, CRAFT_THRESHOLD);

    await page.goto('/atelier', { waitUntil: 'domcontentloaded' });

    // Cette référence porte un nom dans le référentiel du banc : la grappe est
    // une `region` étiquetée par le lieu, et c'est ce nom que l'API publie.
    const group = page.getByRole('region', { name: 'Commune E2E RARE 1' });
    await expect(group).toBeVisible();
    await expect(group).toContainText('Prête à fusionner');
    await expect(group).toContainText('×3');
    // L'aperçu de la carte produite est là avant le geste : la salle annonce le
    // score que la fusion écrira, il n'est pas découvert après coup.
    await expect(group).toContainText(/\d[\d\s\u202f]*pts/);

    await group
      .getByRole('button', { name: 'Fusionner 3 exemplaires de Commune E2E RARE 1' })
      .click();
    await group
      .getByRole('button', { name: 'Confirmer la fusion de Commune E2E RARE 1 en Épique' })
      .click();

    // Le résultat s'annonce en `role="status"`, et il nomme la carte produite.
    await expect(page.getByRole('status').filter({ hasText: 'Fusion réussie' })).toContainText(
      'Commune E2E RARE 1',
    );

    // Preuve visuelle du lot C : la salle après la fusion, au bureau.
    await page.screenshot({ path: 'test-results/atelier-1280.png', fullPage: true });

    const cards = await ownedCards(page);
    const sameRef = cards.filter((card) => card.refCode === ATELIER_REFS.craft);

    expect(sameRef.filter((card) => card.rarity === ATELIER_RARITY)).toHaveLength(0);

    const crafted = sameRef.filter((card) => card.rarity === 'EPIQUE');
    expect(crafted).toHaveLength(1);
    expect(crafted[0]?.source).toBe('CRAFT');
    expect(crafted[0]?.score).toBe(CRAFTED_SCORE);
  });

  test('la fusion élève la carte d’un tableau', async ({ page }) => {
    const userId = await sessionUserId(page.context());
    const seeded = await seedAtelierGroup(userId, ATELIER_REFS.craft, CRAFT_THRESHOLD);

    // La première copie est posée dans un tableau : elle n'est plus « retenue »,
    // la fusion la consomme et élève l'emplacement.
    const firstId = seeded.ids[0] ?? '';
    expect(firstId).toBeTruthy();
    await seedAtelierTableau(userId, firstId, ATELIER_TABLEAU_NAME);

    try {
      await page.goto('/atelier', { waitUntil: 'domcontentloaded' });

      const before = (await tableauxOf(page)).find(
        (tableau) => tableau.name === ATELIER_TABLEAU_NAME,
      );
      expect(before).toBeTruthy();
      expect(before?.cards.commune?.id).toBe(firstId);
      const previousTotal = before?.total ?? 0;
      expect(previousTotal).toBe(ATELIER_SCORE);

      // Une copie posée dans un tableau ne bloque plus la grappe.
      const group = page.getByRole('region', { name: 'Commune E2E RARE 1' });
      await expect(group).toContainText('Prête à fusionner');
      await expect(group).toContainText('×3');

      await group
        .getByRole('button', { name: 'Fusionner 3 exemplaires de Commune E2E RARE 1' })
        .click();
      await group
        .getByRole('button', { name: 'Confirmer la fusion de Commune E2E RARE 1 en Épique' })
        .click();

      await expect(page.getByRole('status').filter({ hasText: 'Fusion réussie' })).toContainText(
        'Commune E2E RARE 1',
      );

      const cards = await ownedCards(page);
      const crafted = cards.filter(
        (card) => card.refCode === ATELIER_REFS.craft && card.rarity === 'EPIQUE',
      );
      expect(crafted).toHaveLength(1);
      expect(crafted[0]?.source).toBe('CRAFT');
      const craftedId = crafted[0]?.id ?? '';
      expect(craftedId).not.toBe(firstId);

      // Le tableau porte la carte produite, et son score figé a monté.
      const elevated = (await tableauxOf(page)).find(
        (tableau) => tableau.name === ATELIER_TABLEAU_NAME,
      );
      expect(elevated).toBeTruthy();
      expect(elevated?.cards.commune?.id).toBe(craftedId);
      expect(elevated?.cards.commune?.rarity).toBe('EPIQUE');
      expect(elevated?.total).toBeGreaterThan(previousTotal);

      // Les deux autres copies ont disparu : la grappe est consommée en entier.
      const remaining = cards.filter(
        (card) => card.refCode === ATELIER_REFS.craft && card.rarity === ATELIER_RARITY,
      );
      expect(remaining).toHaveLength(0);

      await page.screenshot({ path: 'test-results/atelier-tableau-eleve.png' });
    } finally {
      // Le tableau du banc ne doit pas peser sur les salles qui listent les
      // tableaux du compte ; la carte produite, elle, est celle du cas précédent.
      await clearAtelierTableaux(userId);
    }
  });

  test('la marque de fusion se lit au Cadastre, et pas sur une carte grattée', async ({ page }) => {
    const userId = await sessionUserId(page.context());
    // Le contrôle négatif a son propre groupe, laissé intact : trois cartes
    // ordinaires, aucune fusion, donc aucune marque.
    await seedAtelierGroup(userId, ATELIER_REFS.intact, CRAFT_THRESHOLD);

    await page.goto(`/collection?q=${ATELIER_REFS.craft}`, { waitUntil: 'domcontentloaded' });

    const table = page.getByRole('table', { name: COLLECTION_TABLE });
    await expect(table).toBeVisible();

    const crafted = table.locator('article.exhibit[data-source="CRAFT"]');
    await expect(crafted).toHaveCount(1);
    await expect(crafted).toContainText('Commune E2E RARE 1');

    // Le sceau de fusion : un nœud nommé dans le pied de la planche, pas un
    // ornement de pseudo-élément. Preuve visuelle au Cadastre.
    const seal = crafted.locator('[role="img"][aria-label="Fusionnée à l’Atelier"]');
    await expect(seal).toBeVisible();
    // La planche vit sous les filtres : la capture ne prouve le sceau que si la
    // ligne est dans le cadre.
    await crafted.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'test-results/sceau-cadastre.png' });

    // Le Cartel rend la même marque, sur la planche détaillée. `CardLink` enveloppe
    // la planche : le lien est l'ancêtre de l'article, jamais son descendant.
    await page.locator('a:has(article.exhibit[data-source="CRAFT"])').first().click();
    await expect(
      page.locator('main').locator('[role="img"][aria-label="Fusionnée à l’Atelier"]'),
    ).toBeVisible();
    await page.screenshot({ path: 'test-results/sceau-cartel.png' });

    // Contrôle négatif : le groupe laissé intact porte trois cartes ordinaires,
    // et aucune ne reçoit la marque.
    await page.goto(`/collection?q=${ATELIER_REFS.intact}`, { waitUntil: 'domcontentloaded' });
    await expect(table).toBeVisible();

    const ordinary = table.locator('article.exhibit:not([data-source="CRAFT"])').first();
    await expect(ordinary).toBeVisible();
    // La planche d'une carte ordinaire porte `data-source="TICKET"` : la marque
    // suit `source`, elle ne décore pas la collection.
    await expect(ordinary).toHaveAttribute('data-source', 'TICKET');
    await expect(ordinary).toContainText(ATELIER_REFS.intact);
    await expect(table.locator('article.exhibit[data-source="CRAFT"]')).toHaveCount(0);
  });

  test('une grappe retenue reste listée et le refus est celui du serveur', async ({ page }) => {
    const userId = await sessionUserId(page.context());
    const seeded = await seedAtelierGroup(userId, ATELIER_REFS.blocked, 4);

    await page.goto('/atelier', { waitUntil: 'domcontentloaded' });
    const ready = groupOf(page, ATELIER_REFS.blocked);
    await expect(ready).toContainText('Prête à fusionner');
    await expect(ready).toContainText('×4');

    // La mise en vente est le seul engagement que le banc peut produire par une
    // vraie route : elle verrouille la carte, donc la fusion ne peut plus la
    // consommer. Aucune donnée de jeu n'est écrite à la main.
    const listings: string[] = [];
    try {
      for (const id of seeded.ids.slice(0, 2)) {
        const listed = await page.request.post('/api/v1/market/listings', {
          data: { userCardId: id, price: 100 },
        });
        expect(listed.status()).toBe(201);
        listings.push(((await listed.json()) as { listing: { id: string } }).listing.id);
      }

      // L'écran n'a pas été rechargé : il montre encore la grappe fusible, et
      // c'est le serveur qui tranche au moment du clic. Le message affiché est
      // le sien, non réécrit.
      await ready.getByRole('button', { name: /^Fusionner 3 exemplaires/ }).click();
      await ready.getByRole('button', { name: /^Confirmer la fusion/ }).click();

      await expect(refusal(page)).toContainText(
        'Il faut 3 exemplaires libres : il en manque 1 (2 en vente, 0 en troc).',
      );

      // Rechargée, la grappe reste listée — elle change de statut, pas de place.
      await page.reload({ waitUntil: 'domcontentloaded' });
      const held = groupOf(page, ATELIER_REFS.blocked);
      await expect(held).toBeVisible();
      await expect(held).toContainText('Retenue');
      await expect(held).toContainText(
        'Aucune fusion possible : 2 en vente. Il faut 3 copies libres. Il manque 1 exemplaire.',
      );
      // Une grappe retenue n'offre aucune action, et dit où aller la débloquer.
      await expect(held.getByRole('button', { name: /^Fusionner/ })).toHaveCount(0);
      await expect(held.getByRole('link', { name: 'Voir Le Comptoir' })).toBeVisible();
    } finally {
      for (const id of listings) {
        const cancelled = await page.request.delete(`/api/v1/market/listings/${id}`);
        expect(cancelled.ok()).toBe(true);
      }
    }
  });

  test('une grappe incomplète dit ce qu’il manque, et les règles restent accessibles', async ({
    page,
  }) => {
    const userId = await sessionUserId(page.context());
    await seedAtelierGroup(userId, ATELIER_REFS.near, 2);

    await page.goto('/atelier', { waitUntil: 'domcontentloaded' });

    // Plus d'encadré de règle par défaut : le « ? » de l'en-tête ouvre les règles.
    await expect(page.getByRole('region', { name: 'La règle' })).toHaveCount(0);
    await page.getByRole('button', { name: "Règles : L'Atelier" }).click();
    const rule = page.getByRole('region', { name: "Règles de la salle L'Atelier" });
    await expect(rule).toBeVisible();
    await expect(rule).toContainText('3 exemplaires identiques');
    await expect(rule).toContainText('moyenne des scores détruits');

    const group = groupOf(page, ATELIER_REFS.near);
    await expect(group).toBeVisible();
    await expect(group).toContainText('Incomplète');
    await expect(group).toContainText('×2');
    await expect(group).toContainText('Il manque 1 exemplaire.');
    await expect(group.getByRole('button', { name: /^Fusionner/ })).toHaveCount(0);

    // Seconde preuve du lot C : la même salle à 390 px, après rechargement.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: /^L.Atelier$/ })).toBeVisible();
    await expect(groupOf(page, ATELIER_REFS.near)).toContainText('×2');
    await page.screenshot({ path: 'test-results/atelier-390.png', fullPage: true });
  });
});

test.describe("L'Atelier d'un compte sans doublon", () => {
  // Le second compte du banc possède une carte, donc aucune grappe : `having
  // count(*) >= 2` ne lui rend rien, et c'est l'état vide qu'il éprouve. Le
  // compte principal, lui, porte les cartes du combo semé par `global-setup.ts`.
  test.use({ storageState: secondStorageStatePath() });

  test('la règle et l’état vide restent lisibles sans grappe', async ({ page }) => {
    await page.goto('/atelier', { waitUntil: 'domcontentloaded' });

    await expect(page.getByRole('heading', { level: 1, name: /^L.Atelier$/ })).toBeVisible();
    await expect(page.getByRole('region', { name: 'La règle' })).toHaveCount(0);
    await page.getByRole('button', { name: "Règles : L'Atelier" }).click();
    await expect(page.getByRole('region', { name: "Règles de la salle L'Atelier" })).toContainText(
      '3 exemplaires identiques',
    );
    await expect(page.getByText('Aucune grappe à fusionner.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Fusionner/ })).toHaveCount(0);
  });
});
