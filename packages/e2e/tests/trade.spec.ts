import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test';
import { TROC } from '../../../apps/web/src/content/trade';
import { ensureTradeCards, FRIEND_TRADE_CARDS } from '../fixtures/trade-fixture';
import { E2E_PASSWORD, readAccountFixture } from './fixtures/auth';

/** Dossier des preuves visuelles, relatif à la racine du dépôt (montée sous `/app`). */
const CAPTURES_DIR = fileURLToPath(
  new URL('../../../.docs/sessions/troc-collection-complete/captures/', import.meta.url),
);

const COLLECTION_TABLE = 'Liste des cartes de votre collection';
const REGISTRATION_TIMEOUT = 30_000;

interface SessionBody {
  user: { id: string } | null;
}

async function sessionUserId(context: BrowserContext): Promise<string> {
  const response = await context.request.get('/api/auth/get-session');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as SessionBody;
  expect(body.user?.id).toBeTruthy();
  return body.user?.id ?? '';
}

async function registerFreshPlayer(context: BrowserContext, player: FreshPlayer): Promise<void> {
  const page = await context.newPage();
  try {
    await page.goto('/register', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Inscription' }).waitFor();

    await page.getByLabel('Pseudo').fill(player.pseudo);
    await page.getByLabel(/^Adresse e-mail/).fill(player.email);
    await page.getByLabel(/^Mot de passe/).fill(E2E_PASSWORD);
    await page.getByLabel(/^Confirmation du mot de passe/).fill(E2E_PASSWORD);
    await page.getByRole('button', { name: "S'inscrire" }).click();

    await page
      .getByRole('heading', { name: `Bienvenue, ${player.pseudo}.` })
      .waitFor({ timeout: REGISTRATION_TIMEOUT });
  } finally {
    await page.close();
  }
}

interface FreshPlayer {
  pseudo: string;
  email: string;
}

async function cardIds(page: Page): Promise<string[]> {
  const response = await page.request.get('/api/v1/cards?limit=5000');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as { items: Array<{ id: string }> };
  return body.items.map((item) => item.id);
}

/**
 * Les deux listes du troc sont virtualisées : une carte hors viewport n'existe
 * pas dans le DOM. Le défilement est ancré sur la **dernière ligne rendue** et
 * jamais sur le centre de la modale : la collection propre porte des dizaines
 * de cartes, donc un point fixe de la fenêtre ne garantit pas de tomber sur la
 * liste. Chaque tour descend le conteneur jusqu'à ce que la planche soit rendue.
 */
async function pickCard(page: Page, dialog: Locator, name: RegExp): Promise<void> {
  const target = dialog.getByRole('button', { name });

  for (let attempt = 0; attempt < 80; attempt += 1) {
    if ((await target.count()) > 0) break;

    const last = dialog.getByRole('button', { name: / pts$/ }).last();
    if ((await last.count()) === 0) break;
    await last.evaluate((node) => node.scrollIntoView({ block: 'end' }));
    await page.waitForTimeout(30);
  }

  await expect(target).toHaveCount(1);
  await target.click();
}

/**
 * Les noms des planches rendues, dans l'ordre du DOM (donc du tri courant).
 * Le nom accessible d'une planche est `Nom — Rareté — N pts` : la première
 * partie est le nom du lieu, celui que la fixture connaît.
 */
async function renderedCardNames(dialog: Locator): Promise<string[]> {
  const labels = await dialog
    .getByRole('button', { name: / pts$/ })
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label') ?? ''));
  return labels.map((label) => label.split(' — ')[0] ?? '');
}

/**
 * Une carte contre une carte, à deux comptes réels.
 *
 * Le banc réserve ses comptes aux fixtures de La Planche et de la Vitrine : le
 * troc consomme des cartes, donc ce cas inscrit son propre receveur et sème ses
 * deux cartes (`trade-fixture`). La proposition passe par le produit : les deux
 * joueurs deviennent amis, le proposant ouvre la collection troquable de l'autre
 * depuis `/friends` et choisit sa carte là, comme un joueur. L'acceptation se
 * fait ensuite dans Le Guichet.
 */
test.describe('Le Troc', () => {
  test('une proposition s’accepte et les deux cartes changent de main', async ({
    page,
    browser,
  }) => {
    await page.goto('/collection', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const origin = new URL(page.url()).origin;
    const proposerId = await sessionUserId(page.context());
    const account = readAccountFixture();

    const prefix = `troc-${randomUUID().slice(0, 8)}`;
    const player: FreshPlayer = { pseudo: prefix, email: `${prefix}@hexamap.test` };

    const receiverContext = await browser.newContext({
      baseURL: origin,
      ignoreHTTPSErrors: true,
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
    });
    let receiverId: string | null = null;

    try {
      // `newContext()` hérite du `storageState` de la configuration : sans ce
      // vidage, le contexte jouerait la session du joueur principal.
      await receiverContext.clearCookies();
      await registerFreshPlayer(receiverContext, player);
      receiverId = await sessionUserId(receiverContext);

      const { proposerCardId, receiverCardId } = await ensureTradeCards(proposerId, receiverId);
      expect(await cardIds(page)).toContain(proposerCardId);

      // 1. L'amitié est le seul chemin vers la collection de l'autre : le
      //    receveur demande, le proposant accepte dans la salle des Amis.
      const request = await receiverContext.request.post('/api/v1/friends/requests', {
        data: { pseudo: account.pseudo },
        headers: { origin },
      });
      expect(request.ok()).toBe(true);

      await page.goto('/friends', { waitUntil: 'domcontentloaded' });
      const incoming = page.getByRole('listitem').filter({ hasText: player.pseudo });
      await incoming.getByRole('button', { name: 'Accepter' }).click();

      const friendRow = page.getByRole('listitem').filter({ hasText: player.pseudo });
      await friendRow.getByRole('button', { name: 'Proposer un troc' }).click();

      // 2. Une seule modale, deux temps : la carte de l'ami à demander, puis la
      //    sienne. Les deux se choisissent en cliquant une planche de la liste.
      const dialog = page.getByRole('dialog', { name: TROC.dialogTitle });
      await expect(dialog).toBeVisible();
      await pickCard(page, dialog, /Commune E2E MYTHIQUE 1/);

      await expect(dialog).toContainText('Commune E2E MYTHIQUE 1');
      await pickCard(page, dialog, /Commune E2E LEGENDAIRE 1/);

      await expect(dialog).toContainText(
        '« Commune E2E MYTHIQUE 1 » contre « Commune E2E LEGENDAIRE 1 »',
      );
      await dialog.getByRole('button', { name: 'Envoyer la proposition' }).click();
      await expect(
        page.getByText('Proposition envoyée. La réponse arrivera au Guichet.'),
      ).toBeVisible();

      // 3. L'offre est bien en attente et réserve les deux cartes.
      const sent = await page.request.get('/api/v1/trades?box=sent');
      expect(sent.ok()).toBe(true);
      const sentBody = (await sent.json()) as {
        offers: Array<{ id: string; status: string; requestedCard: { id: string } }>;
      };
      const created = sentBody.offers.find((offer) => offer.requestedCard.id === receiverCardId);
      expect(created?.status).toBe('PENDING');

      // La carte demandée devient visible pour la partie adverse d'une offre ouverte.
      const requestedDetail = await page.request.get(`/api/v1/cards/${receiverCardId}`);
      expect(requestedDetail.ok()).toBe(true);
      const requestedNom = ((await requestedDetail.json()) as { card: { nom: string } }).card.nom;
      const offeredDetail = await page.request.get(`/api/v1/cards/${proposerCardId}`);
      const offeredNom = ((await offeredDetail.json()) as { card: { nom: string } }).card.nom;

      const receiver = await receiverContext.newPage();
      await receiver.goto('/guichet', { waitUntil: 'domcontentloaded' });
      // Le panneau du Troc vit dans la famille « Échanges » du Guichet.
      await receiver.getByRole('button', { name: 'Échanges', exact: true }).click();

      const troc = receiver.getByRole('region', { name: 'Le Troc' });
      await expect(troc).toContainText(offeredNom);
      await expect(troc).toContainText(requestedNom);

      await troc.getByRole('button', { name: 'Accepter' }).click();
      await expect(
        receiver.getByText('Échange accepté : les deux cartes ont changé de main.'),
      ).toBeVisible();

      // Le destinataire possède désormais la carte offerte, plus la sienne.
      const receiverCards = await cardIds(receiver);
      expect(receiverCards).toContain(proposerCardId);
      expect(receiverCards).not.toContain(receiverCardId);

      await receiver.goto('/collection', { waitUntil: 'domcontentloaded' });
      await expect(receiver.getByRole('table', { name: COLLECTION_TABLE })).toContainText(
        offeredNom,
      );

      // Le proposeur a reçu la carte demandée et perdu la sienne.
      await page.goto('/collection', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('table', { name: COLLECTION_TABLE })).toContainText(requestedNom);

      const authorCards = await cardIds(page);
      expect(authorCards).toContain(receiverCardId);
      expect(authorCards).not.toContain(proposerCardId);
    } finally {
      // Le compte principal est partagé par tout le banc : l'amitié de ce cas
      // ne doit pas survivre à l'exécution.
      if (receiverId !== null) {
        await page.request
          .delete(`/api/v1/friends/${receiverId}`, { headers: { origin } })
          .catch(() => undefined);
      }
      await receiverContext.close();
    }
  });

  test('le troc cherche, filtre et trie dans la collection de l’ami', async ({ page, browser }) => {
    await page.goto('/collection', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const origin = new URL(page.url()).origin;
    const proposerId = await sessionUserId(page.context());
    const account = readAccountFixture();

    const prefix = `troc-picker-${randomUUID().slice(0, 8)}`;
    const player: FreshPlayer = { pseudo: prefix, email: `${prefix}@hexamap.test` };

    const receiverContext = await browser.newContext({
      baseURL: origin,
      ignoreHTTPSErrors: true,
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
    });
    let receiverId: string | null = null;

    try {
      await receiverContext.clearCookies();
      await registerFreshPlayer(receiverContext, player);
      receiverId = await sessionUserId(receiverContext);

      // La collection troquable de l'ami : six cartes, six raretés, six scores.
      await ensureTradeCards(proposerId, receiverId);

      const request = await receiverContext.request.post('/api/v1/friends/requests', {
        data: { pseudo: account.pseudo },
        headers: { origin },
      });
      expect(request.ok()).toBe(true);

      await page.goto('/friends', { waitUntil: 'domcontentloaded' });
      const incoming = page.getByRole('listitem').filter({ hasText: player.pseudo });
      await incoming.getByRole('button', { name: 'Accepter' }).click();

      const friendRow = page.getByRole('listitem').filter({ hasText: player.pseudo });
      await friendRow.getByRole('button', { name: 'Proposer un troc' }).click();

      // 1. Le dialogue s'ouvre sur le temps « demandé » : c'est la collection de
      //    l'ami que la barre du sélecteur surmonte.
      const dialog = page.getByRole('dialog', { name: TROC.dialogTitle });
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(`Choisissez une carte de ${player.pseudo}`);

      const total = FRIEND_TRADE_CARDS.length;

      // 2. La barre existe : recherche, tri, bascule des filtres, compteur vivant,
      //    et l'ancien plafond de « cinquante » cartes a bien disparu.
      const search = dialog.getByLabel(/Rechercher dans les cartes/);
      await expect(search).toBeVisible();
      await expect(dialog.getByLabel(/Trier par/)).toBeVisible();
      const filtersToggle = dialog.getByRole('button', { name: /^Filtres/ });
      await expect(filtersToggle).toBeVisible();
      await expect(dialog.getByText(`${total} cartes sur ${total}`)).toBeVisible();
      await expect(dialog).not.toContainText(/cinquante/i);

      // 3. Toute la collection de l'ami est listée, et le compteur dit la vérité :
      //    `total` vient du serveur, pas de la page tronquée.
      for (const card of FRIEND_TRADE_CARDS) {
        await expect(dialog.getByRole('button', { name: card.nom })).toHaveCount(1);
      }

      // 4. Une sous-chaîne distinctive ne laisse que la carte attendue.
      await search.fill('INHABITUELLE 1');
      await expect(dialog.getByText(`1 carte sur ${total}`)).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Commune E2E INHABITUELLE 1' })).toHaveCount(
        1,
      );
      await expect(dialog.getByRole('button', { name: 'Commune E2E MYTHIQUE 1' })).toHaveCount(0);
      await search.fill('');
      await expect(dialog.getByText(`${total} cartes sur ${total}`)).toBeVisible();

      // 5. Une puce de rareté ne garde que son palier.
      await filtersToggle.click();
      const mythicChip = dialog.getByRole('checkbox', { name: 'Mythique' });
      await expect(mythicChip).toBeVisible();
      await mythicChip.click();
      await expect(dialog.getByText(`1 carte sur ${total}`)).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Commune E2E MYTHIQUE 1' })).toHaveCount(1);
      await expect(dialog.getByRole('button', { name: 'Commune E2E COMMUNE 0' })).toHaveCount(0);

      // 6. « Tout effacer » rend la liste entière.
      await dialog.getByRole('button', { name: 'Tout effacer' }).click();
      await expect(dialog.getByText(`${total} cartes sur ${total}`)).toBeVisible();
      for (const card of FRIEND_TRADE_CARDS) {
        await expect(dialog.getByRole('button', { name: card.nom })).toHaveCount(1);
      }

      // 7. Le tri « Score croissant » ordonne les deux premières lignes selon les
      //    scores semés — l'ordre attendu se lit dans la fixture, il n'est pas deviné.
      const byScore = [...FRIEND_TRADE_CARDS].sort((a, b) => a.score - b.score);
      const [first, second] = byScore;
      if (!first || !second) throw new Error('[e2e] la fixture du troc doit porter deux cartes.');
      await dialog.getByLabel(/Trier par/).selectOption({ label: 'Score croissant' });
      await expect
        .poll(async () => (await renderedCardNames(dialog)).slice(0, 2))
        .toEqual([first.nom, second.nom]);

      // 8. Les preuves visuelles : 1280 px (sélecteur ouvert), 390 px (filtres dépliés).
      mkdirSync(CAPTURES_DIR, { recursive: true });

      if ((await filtersToggle.getAttribute('aria-expanded')) === 'true') {
        await filtersToggle.click();
      }
      await page.screenshot({ path: path.join(CAPTURES_DIR, 'troc-picker-1280.png') });

      await page.setViewportSize({ width: 390, height: 844 });
      if ((await filtersToggle.getAttribute('aria-expanded')) !== 'true') {
        await filtersToggle.click();
      }
      await expect(mythicChip).toBeVisible();
      await page.screenshot({ path: path.join(CAPTURES_DIR, 'troc-picker-390.png') });
    } finally {
      // Le compte principal est partagé par tout le banc : l'amitié de ce cas
      // ne doit pas survivre à l'exécution.
      if (receiverId !== null) {
        await page.request
          .delete(`/api/v1/friends/${receiverId}`, { headers: { origin } })
          .catch(() => undefined);
      }
      await receiverContext.close();
    }
  });
});
