import { expect, type Locator, type Page, test } from '@playwright/test';
import { ACCOUNT_ROOM } from '../../../apps/web/src/content/account';
import { ALBUM_CATEGORY_LABELS, ALBUMS_ROOM } from '../../../apps/web/src/content/albums';
import { COLLECTION, COLLECTION_FILTERS } from '../../../apps/web/src/content/collection';
import { PLAYER_PROFILE } from '../../../apps/web/src/content/player-profile';
import { CATEGORY_LABELS } from '../../../apps/web/src/content/tickets';
import { createDb } from '../../db/src/index';
import { secondStorageStatePath } from '../fixtures/second-account';
import {
  clearVitrineTableaux,
  ensureVitrineTableaux,
  type VitrineFixture,
} from '../fixtures/vitrine-fixture';
import { readAccountFixture } from './fixtures/auth';

// P2 phase 3 — Albums personnalisés, vitrine épinglée et cadres gagnables.
//
// Le compte principal du banc compose un album sur `/albums`, épingle deux
// cartes et choisit le cadre `CUIVRE` sur `/compte`. Le second compte réel
// consulte ensuite la vitrine publique : le cadre, les épingles dans leur
// section distincte, et le meilleur tableau qui garde ses quatre emplacements.
//
// Le cadre Cuivre exige 100 cartes différentes : la fixture SQL insère 100
// cartes COMMUNE préfixées `E2E-ALB-` pour le compte principal, puis les retire
// en `afterAll`. Pour garantir une entrée non possédée, la commune E2E
// `E2E-C-MYTHIQUE-1` lui est retirée le temps du cas. Le tableau de la vitrine
// vient de `fixtures/vitrine-fixture.ts`, qui le nettoie lui-même.

const BASE_URL = process.env.E2E_BASE_URL ?? 'https://hexamap.test';

const ALBUM_PREFIX = 'E2E Album';
const FIXTURE_CARD_PREFIX = 'E2E-ALB-';
const FIXTURE_CARD_COUNT = 100;

const OWNED_CODE = 'E2E-C-RARE-0';
const OWNED_NAME = 'Commune E2E RARE 0';
const NON_OWNED_CODE = 'E2E-C-MYTHIQUE-1';
const NON_OWNED_NAME = 'Commune E2E MYTHIQUE 1';
const SECOND_PIN_NAME = 'Région E2E A';
const THIRD_PIN_NAME = 'Département E2E A';
const RUE_PIN_NAME = 'Rue E2E INHABITUELLE 0';
const FIXTURE_CARD_CODE = `${FIXTURE_CARD_PREFIX}001`;

// Recopiés depuis `RARITY_LABELS` (`packages/shared/src/rarity.ts`) : `packages/e2e`
// ne déclare pas de dépendance vers `@hexamap/shared`.
const RARITY_LABELS = {
  inhabituelle: 'Peu commune',
  rare: 'Rare',
} as const;

const VITRINE_BIO = 'Biographie E2E de la vitrine.';

let primaryUserId = '';
let vitrine: VitrineFixture | null = null;
let originalBio: string | null = null;

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('[e2e] DATABASE_URL absente : les albums ne peuvent pas semer.');
  return url;
}

async function cleanupPrimary(userId: string): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    await db.deleteFrom('user_pinned_cards').where('user_id', '=', userId).execute();
    await db
      .updateTable('user_profiles')
      .set({ frame: null })
      .where('user_id', '=', userId)
      .execute();
    await db
      .deleteFrom('user_albums')
      .where('user_id', '=', userId)
      .where('name', 'like', `${ALBUM_PREFIX} %`)
      .execute();
    await db
      .deleteFrom('user_cards')
      .where('user_id', '=', userId)
      .where('ref_code', 'like', `${FIXTURE_CARD_PREFIX}%`)
      .execute();
    await db
      .deleteFrom('user_cards')
      .where('user_id', '=', userId)
      .where('category', '=', 'COMMUNE')
      .where('ref_code', '=', NON_OWNED_CODE)
      .execute();
  } finally {
    await db.destroy();
  }
}

async function seedFixtureCards(userId: string): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    const rows = Array.from({ length: FIXTURE_CARD_COUNT }, (_, index) => ({
      user_id: userId,
      category: 'COMMUNE' as const,
      ref_code: `${FIXTURE_CARD_PREFIX}${String(index + 1).padStart(3, '0')}`,
      rarity: 'RARE' as const,
      score: 100,
    }));
    await db.insertInto('user_cards').values(rows).execute();
  } finally {
    await db.destroy();
  }
}

async function countPrimaryCards(userId: string): Promise<number> {
  const db = createDb(databaseUrl());
  try {
    const row = await db
      .selectFrom('user_cards')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('user_id', '=', userId)
      .executeTakeFirst();
    return Number(row?.count ?? 0);
  } finally {
    await db.destroy();
  }
}

async function readPrimaryBio(userId: string): Promise<string | null> {
  const db = createDb(databaseUrl());
  try {
    const row = await db
      .selectFrom('user_profiles')
      .select('bio')
      .where('user_id', '=', userId)
      .executeTakeFirst();
    return row?.bio ?? null;
  } finally {
    await db.destroy();
  }
}

async function setPrimaryBio(userId: string, bio: string | null): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    await db
      .insertInto('user_profiles')
      .values({ user_id: userId, bio })
      .onConflict((oc) => oc.column('user_id').doUpdateSet({ bio }))
      .execute();
  } finally {
    await db.destroy();
  }
}

async function expectPrecedes(first: Locator, second: Locator, label: string): Promise<void> {
  const firstHandle = await first.elementHandle();
  const secondHandle = await second.elementHandle();
  if (firstHandle === null || secondHandle === null) {
    throw new Error(`[e2e] ${label} : un des deux éléments est absent`);
  }
  try {
    const follows = await firstHandle.evaluate(
      (element, other) =>
        (element.compareDocumentPosition(other as Node) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
      secondHandle,
    );
    expect(follows, label).toBe(true);
  } finally {
    await firstHandle.dispose();
    await secondHandle.dispose();
  }
}

async function expectNoOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, 'La salle ne doit pas déborder horizontalement').toBeLessThanOrEqual(0);
}

/**
 * La bio de la vitrine vit dans la carte d'identité : sous `sm`, à droite du
 * monogramme, au-dessus du bloc identité ; elle ne déborde ni de la carte ni de
 * la page et ne chevauche jamais le sceau.
 */
async function expectBioInCardBesideCrest(
  card: Locator,
  bioText: string,
  width: number,
): Promise<void> {
  const bio = card.getByText(bioText, { exact: true });
  await expect(bio).toBeVisible();
  const [cardBox, crestBox, bioBox, headingBox] = await Promise.all([
    card.boundingBox(),
    card.locator('.profile-card-crest').boundingBox(),
    bio.boundingBox(),
    card.getByRole('heading', { level: 1 }).boundingBox(),
  ]);
  expect(cardBox, `Carte mesurable à ${width} px`).not.toBeNull();
  expect(crestBox, `Monogramme mesurable à ${width} px`).not.toBeNull();
  expect(bioBox, `Bio mesurable à ${width} px`).not.toBeNull();
  expect(headingBox, `Nom mesurable à ${width} px`).not.toBeNull();
  if (!cardBox || !crestBox || !bioBox || !headingBox) return;
  expect(bioBox.x, `À ${width} px, la bio commence à droite du monogramme.`).toBeGreaterThanOrEqual(
    crestBox.x + crestBox.width - 1,
  );
  expect(bioBox.x + bioBox.width, `À ${width} px, la bio reste dans la carte.`).toBeLessThanOrEqual(
    cardBox.x + cardBox.width + 1,
  );
  expect(
    bioBox.y + bioBox.height,
    `À ${width} px, le bloc identité passe sous la rangée monogramme/bio.`,
  ).toBeLessThanOrEqual(headingBox.y + 1);
}

async function expectTouchTargets(locator: Locator, label: string): Promise<void> {
  const sizes = await locator.evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    }),
  );
  expect(sizes.length, `${label} : aucune cible trouvée`).toBeGreaterThan(0);
  for (const [index, size] of sizes.entries()) {
    expect(size.width, `${label} ${index + 1} : largeur ${size.width} px`).toBeGreaterThanOrEqual(
      44,
    );
    expect(size.height, `${label} ${index + 1} : hauteur ${size.height} px`).toBeGreaterThanOrEqual(
      44,
    );
  }
}

function sectionByHeading(page: Page, title: string) {
  return page
    .locator('section', {
      has: page.getByRole('heading', { name: title, exact: true }),
    })
    .last();
}

test.describe.configure({ mode: 'serial' });

test.describe('Albums, épingles et cadres', () => {
  test.beforeAll(async () => {
    vitrine = await ensureVitrineTableaux();
    primaryUserId = vitrine.primaryUserId;
    await cleanupPrimary(primaryUserId);
    await seedFixtureCards(primaryUserId);
    originalBio = await readPrimaryBio(primaryUserId);
    await setPrimaryBio(primaryUserId, VITRINE_BIO);
  });

  test.afterAll(async () => {
    if (primaryUserId) {
      await setPrimaryBio(primaryUserId, originalBio);
      await cleanupPrimary(primaryUserId);
    }
    await clearVitrineTableaux();
  });

  test('albums — créer un album, ajouter des cartes, épingler et choisir un cadre', async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/albums', { waitUntil: 'domcontentloaded' });

    await expect(page.getByRole('heading', { level: 1, name: ALBUMS_ROOM.title })).toBeVisible();
    await expect(page.getByText(ALBUMS_ROOM.list.empty)).toBeVisible();

    // 1. Création de l'album.
    const albumName = `${ALBUM_PREFIX} ${Date.now()}`;
    await page.getByLabel(ALBUMS_ROOM.create.label).fill(albumName);
    await page.getByRole('button', { name: ALBUMS_ROOM.create.submit }).click();
    await expect(page.getByText(ALBUMS_ROOM.create.success(albumName))).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: albumName })).toBeVisible();

    // 2. Ajout d'une carte possédée puis d'une non possédée, badges à l'appui.
    const search = page.getByLabel(ALBUMS_ROOM.add.searchLabel);
    await search.fill(OWNED_NAME);
    const addOwned = page.getByRole('button', {
      name: ALBUMS_ROOM.add.addAria(OWNED_NAME, ALBUM_CATEGORY_LABELS.COMMUNE),
    });
    await expect(addOwned).toBeVisible();
    await addOwned.click();

    const entries = page.getByRole('list', { name: ALBUMS_ROOM.detail.entriesAriaLabel });
    await expect(entries.getByRole('listitem')).toHaveCount(1);
    const ownedItem = entries.getByRole('listitem').filter({ hasText: OWNED_NAME });
    await expect(ownedItem.getByText(ALBUMS_ROOM.detail.owned, { exact: true })).toBeVisible();

    await search.fill(NON_OWNED_NAME);
    const addNotOwned = page.getByRole('button', {
      name: ALBUMS_ROOM.add.addAria(NON_OWNED_NAME, ALBUM_CATEGORY_LABELS.COMMUNE),
    });
    await expect(addNotOwned).toBeVisible();
    await addNotOwned.click();

    await expect(entries.getByRole('listitem')).toHaveCount(2);
    const notOwnedItem = entries.getByRole('listitem').filter({ hasText: NON_OWNED_NAME });
    await expect(
      notOwnedItem.getByText(ALBUMS_ROOM.detail.notOwned, { exact: true }),
    ).toBeVisible();

    // 3. Retrait de l'entrée non possédée : l'album garde la carte possédée.
    await page.getByRole('button', { name: ALBUMS_ROOM.detail.removeAria(NON_OWNED_NAME) }).click();
    await expect(page.getByText(ALBUMS_ROOM.detail.removed(NON_OWNED_NAME))).toBeVisible();
    await expect(entries.getByRole('listitem')).toHaveCount(1);
    await expect(entries.getByRole('listitem')).toContainText(OWNED_NAME);

    // 3 bis. Le panneau de détail (en-tête et actions) ne déborde pas à 320 px.
    await page.setViewportSize({ width: 320, height: 844 });
    await expect(page.getByRole('heading', { level: 1, name: ALBUMS_ROOM.title })).toBeVisible();
    await expectNoOverflow(page);

    // 4. Sur /compte : cadre CUIVRE débloqué par les 100 cartes de la fixture.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/compte', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: ACCOUNT_ROOM.title })).toBeVisible();

    const frameSection = page.getByRole('region', { name: ACCOUNT_ROOM.frame.title });
    await expect(frameSection).toBeVisible();
    await expect(frameSection.getByText(ACCOUNT_ROOM.frame.current(null))).toBeVisible();
    await expect(frameSection.getByText(ACCOUNT_ROOM.frame.threshold(100))).toBeVisible();

    const cuivre = frameSection.getByRole('radio', { name: /Cuivre/ });
    const argent = frameSection.getByRole('radio', { name: /Argent/ });
    await expect(cuivre).toBeEnabled();
    await expect(argent).toBeDisabled();
    await cuivre.click();
    await expect(page.getByText(ACCOUNT_ROOM.frame.success('Cuivre'))).toBeVisible();
    await expect(frameSection.getByText(ACCOUNT_ROOM.frame.current('Cuivre'))).toBeVisible();

    // 5. Épingles : cartes visuelles, filtres partagés et ordre depuis la collection.
    const pinsSection = page.getByRole('region', { name: ACCOUNT_ROOM.pins.title });
    await expect(pinsSection).toBeVisible();
    await expect(pinsSection.getByText(ACCOUNT_ROOM.pins.empty)).toBeVisible();

    const pinSearch = pinsSection.getByRole('searchbox', {
      name: COLLECTION_FILTERS.recherche,
    });
    await expect(pinSearch).toBeVisible();
    await expect(pinSearch).toHaveAttribute('placeholder', COLLECTION_FILTERS.recherchePlaceholder);

    const categoryAll = pinsSection.getByRole('button', {
      name: COLLECTION.allValues,
      exact: true,
    });
    const categoryRegion = pinsSection.getByRole('button', {
      name: CATEGORY_LABELS.REGION,
      exact: true,
    });
    const rareCheckbox = pinsSection.getByRole('checkbox', {
      name: RARITY_LABELS.rare,
      exact: true,
    });
    await expect(categoryAll).toHaveAttribute('aria-pressed', 'true');
    await expect(rareCheckbox).toHaveAttribute('aria-checked', 'false');

    const candidateList = pinsSection.getByRole('list', {
      name: ACCOUNT_ROOM.pins.candidatesListLabel,
    });
    await expect(candidateList).toBeVisible();
    const candidatePlates = candidateList.locator('article.exhibit:not([aria-hidden="true"])');
    await expect(candidatePlates.first()).toBeVisible();
    const initialCandidates = await candidatePlates.count();
    expect(initialCandidates, 'La collection doit proposer des cartes à épingler').toBeGreaterThan(
      0,
    );
    const resultsLine = pinsSection.getByText(/^\d+ cartes? disponibles?$/);
    await expect(resultsLine).toHaveText(ACCOUNT_ROOM.pins.results(initialCandidates));

    // Filtre partagé — catégorie : seules les planches de la catégorie restent.
    await categoryRegion.click();
    await expect(categoryRegion).toHaveAttribute('aria-pressed', 'true');
    await expect(categoryAll).toHaveAttribute('aria-pressed', 'false');
    await expect(
      candidateList.getByRole('heading', { name: SECOND_PIN_NAME, exact: true }),
    ).toBeVisible();
    await expect(candidateList.getByRole('heading', { name: OWNED_NAME, exact: true })).toHaveCount(
      0,
    );
    await categoryAll.click();
    await expect(categoryAll).toHaveAttribute('aria-pressed', 'true');

    // Filtre partagé — rareté : la commune RARE reste, la rue INHABITUELLE sort.
    await rareCheckbox.click();
    await expect(rareCheckbox).toHaveAttribute('aria-checked', 'true');
    await expect(
      candidateList.getByRole('heading', { name: OWNED_NAME, exact: true }),
    ).toBeVisible();
    await expect(
      candidateList.getByRole('heading', { name: RUE_PIN_NAME, exact: true }),
    ).toHaveCount(0);
    await rareCheckbox.click();
    await expect(rareCheckbox).toHaveAttribute('aria-checked', 'false');

    // Filtre partagé — recherche par code, puis réinitialisation complète.
    await pinSearch.fill(OWNED_CODE);
    await expect(candidatePlates).toHaveCount(1);
    await expect(
      candidateList.getByRole('heading', { name: OWNED_NAME, exact: true }),
    ).toBeVisible();
    await expect(
      candidateList.getByRole('heading', { name: SECOND_PIN_NAME, exact: true }),
    ).toHaveCount(0);
    await pinSearch.fill('recherche-sans-resultat-e2e');
    await expect(pinsSection.getByText(ACCOUNT_ROOM.pins.filteredEmptyTitle)).toBeVisible();
    await pinsSection.getByRole('button', { name: COLLECTION_FILTERS.reset }).first().click();
    await expect(pinSearch).toHaveValue('');
    await expect(categoryAll).toHaveAttribute('aria-pressed', 'true');
    await expect(rareCheckbox).toHaveAttribute('aria-checked', 'false');
    await expect(candidatePlates).toHaveCount(initialCandidates);
    await expect(resultsLine).toHaveText(ACCOUNT_ROOM.pins.results(initialCandidates));

    await pinSearch.fill(OWNED_NAME);
    await pinsSection.getByRole('button', { name: ACCOUNT_ROOM.pins.addAria(OWNED_NAME) }).click();

    const pinnedList = pinsSection.getByRole('list', { name: ACCOUNT_ROOM.pins.listLabel });
    const pinnedItems = pinnedList.getByRole('listitem');
    const pinnedPlates = pinnedList.locator('article.exhibit:not([aria-hidden="true"])');
    await expect(pinnedItems).toHaveCount(1);
    await expect(pinnedPlates).toHaveCount(1);
    await expect(pinnedPlates.first()).toBeVisible();
    await expect(
      pinnedItems.nth(0).getByRole('heading', { name: OWNED_NAME, exact: true }),
    ).toBeVisible();
    await expect(pinnedPlates.first()).toContainText('pts');
    await expect(pinsSection.getByText(ACCOUNT_ROOM.pins.limit(1))).toBeVisible();

    await pinSearch.fill(SECOND_PIN_NAME);
    await pinsSection
      .getByRole('button', { name: ACCOUNT_ROOM.pins.addAria(SECOND_PIN_NAME) })
      .click();
    await expect(pinnedItems).toHaveCount(2);
    await expect(pinnedPlates).toHaveCount(2);
    await expect(pinnedItems.nth(0)).toContainText(OWNED_NAME);
    await expect(pinnedItems.nth(1)).toContainText(SECOND_PIN_NAME);
    await expect(
      pinnedItems.nth(0).getByRole('heading', { name: OWNED_NAME, exact: true }),
    ).toBeVisible();
    await expect(
      pinnedItems.nth(1).getByRole('heading', { name: SECOND_PIN_NAME, exact: true }),
    ).toBeVisible();
    await expectTouchTargets(pinnedList.getByRole('button'), 'Actions des cartes épinglées');

    // Ordre : descendre puis remonter la première épingle, la liste suit.
    await pinsSection
      .getByRole('button', { name: ACCOUNT_ROOM.pins.moveDownAria(OWNED_NAME) })
      .click();
    await expect(pinnedItems.nth(0)).toContainText(SECOND_PIN_NAME);
    await expect(pinnedItems.nth(1)).toContainText(OWNED_NAME);
    await pinsSection
      .getByRole('button', { name: ACCOUNT_ROOM.pins.moveUpAria(OWNED_NAME) })
      .click();
    await expect(pinnedItems.nth(0)).toContainText(OWNED_NAME);
    await expect(pinnedItems.nth(1)).toContainText(SECOND_PIN_NAME);

    // Limite : cinq épingles désactivent les candidates avec un message explicite.
    await pinSearch.fill(THIRD_PIN_NAME);
    await pinsSection
      .getByRole('button', { name: ACCOUNT_ROOM.pins.addAria(THIRD_PIN_NAME) })
      .click();
    await expect(pinnedItems).toHaveCount(3);

    await pinSearch.fill(RUE_PIN_NAME);
    await pinsSection
      .getByRole('button', { name: ACCOUNT_ROOM.pins.addAria(RUE_PIN_NAME) })
      .click();
    await expect(pinnedItems).toHaveCount(4);

    await pinSearch.fill(FIXTURE_CARD_CODE);
    await expect(candidateList.getByRole('listitem')).toHaveCount(1);
    await candidateList.getByRole('button').click();
    await expect(pinnedItems).toHaveCount(5);
    await expect(pinsSection.getByText(ACCOUNT_ROOM.pins.limit(5))).toBeVisible();

    await pinsSection.getByRole('button', { name: COLLECTION_FILTERS.reset }).first().click();
    await expect(pinSearch).toHaveValue('');
    await expect(pinsSection.getByText(ACCOUNT_ROOM.pins.maxReached)).toBeVisible();
    await expect(candidateList.getByRole('listitem').first()).toBeVisible();
    const addDisabled = await candidateList
      .getByRole('button')
      .evaluateAll((buttons) => buttons.map((button) => button.hasAttribute('disabled')));
    expect(addDisabled.length, 'La limite doit laisser des candidates visibles').toBeGreaterThan(0);
    expect(
      addDisabled.every(Boolean),
      'Toutes les candidates sont désactivées à cinq épingles',
    ).toBe(true);

    // Retrait : la dernière épingle libère la limite ; les suivantes rendent la vitrine à deux.
    await pinnedItems
      .nth(4)
      .getByRole('button', { name: /^Retirer/ })
      .click();
    await expect(pinnedItems).toHaveCount(4);
    await expect(page.getByText(ACCOUNT_ROOM.pins.removed)).toBeVisible();
    await expect(pinsSection.getByText(ACCOUNT_ROOM.pins.maxReached)).toHaveCount(0);
    await expect(candidateList.getByRole('button').first()).toBeEnabled();

    await pinsSection
      .getByRole('button', { name: ACCOUNT_ROOM.pins.removeAria(RUE_PIN_NAME) })
      .click();
    await expect(pinnedItems).toHaveCount(3);
    await pinsSection
      .getByRole('button', { name: ACCOUNT_ROOM.pins.removeAria(THIRD_PIN_NAME) })
      .click();
    await expect(pinnedItems).toHaveCount(2);
    await expect(pinnedItems.nth(0)).toContainText(OWNED_NAME);
    await expect(pinnedItems.nth(1)).toContainText(SECOND_PIN_NAME);
    await expect(pinnedPlates).toHaveCount(2);

    // 6. Le second compte réel consulte la vitrine publique.
    const secondContext = await browser.newContext({
      baseURL: BASE_URL,
      storageState: secondStorageStatePath,
      ignoreHTTPSErrors: true,
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
      viewport: { width: 1280, height: 900 },
    });
    const secondPage = await secondContext.newPage();
    try {
      await secondPage.goto(`/players/${primaryUserId}`, { waitUntil: 'domcontentloaded' });
      await expect(secondPage.getByRole('heading', { level: 1 }).first()).toBeVisible();

      const frameBox = secondPage.locator('.profile-frame[data-frame="CUIVRE"]');
      await expect(frameBox).toBeVisible();
      await expect(frameBox).not.toContainText('Cuivre');
      await expect(secondPage.getByText('Cuivre', { exact: true })).toHaveCount(0);

      // La carte d'identité : rôle nommé, un seul h1, statistiques et ancienneté.
      // Le cadre reste visuel (`data-frame="CUIVRE"`), son nom n'est plus écrit.
      const identityCard = secondPage.getByRole('group', {
        name: PLAYER_PROFILE.identityCardLabel,
      });
      await expect(identityCard).toBeVisible();
      await expect(identityCard).toHaveAttribute('data-profile-card', 'true');
      await expect(identityCard).toHaveAttribute('data-frame', 'CUIVRE');
      await expect(identityCard.locator('h1')).toHaveCount(1);
      await expect(identityCard.getByRole('heading', { level: 1 })).toHaveText(
        readAccountFixture().pseudo,
      );
      await expect(identityCard.getByText('Cadre', { exact: true })).toHaveCount(0);
      await expect(identityCard.getByText('Cuivre', { exact: true })).toHaveCount(0);
      const cardsTile = identityCard
        .locator('dl div')
        .filter({ hasText: PLAYER_PROFILE.cardsOwnedLabel });
      const goldTile = identityCard
        .locator('dl div')
        .filter({ hasText: PLAYER_PROFILE.goldBadgesLabel });
      await expect(cardsTile.locator('dt')).toHaveText(PLAYER_PROFILE.cardsOwnedLabel);
      await expect(cardsTile.locator('dd')).toHaveText(
        new Intl.NumberFormat('fr-FR').format(await countPrimaryCards(primaryUserId)),
      );
      await expect(goldTile.locator('dt')).toHaveText(PLAYER_PROFILE.goldBadgesLabel);
      await expect(goldTile.locator('dd')).toHaveText(
        new Intl.NumberFormat('fr-FR').format(vitrine?.primaryGoldBadges ?? 0),
      );
      await expect(identityCard).toContainText(PLAYER_PROFILE.memberSinceLabel);
      const cardInsideForbidden = await identityCard.evaluate(
        (element) => element.closest('article.exhibit') !== null || element.closest('ol') !== null,
      );
      expect(
        cardInsideForbidden,
        'La carte d’identité reste hors article.exhibit et hors ol.',
      ).toBe(false);

      // Le meilleur tableau garde exactement quatre emplacements.
      const bestSection = sectionByHeading(secondPage, PLAYER_PROFILE.bestTableauTitle);
      await expect(bestSection).toBeVisible();
      await expect(bestSection.locator('ol > li')).toHaveCount(4);

      // Les épingles vivent dans leur propre section, rendue en Cartes visuelles
      // dans l'ordre enregistré, juste sous l'en-tête du joueur.
      const playerHeader = secondPage
        .locator('header', { has: secondPage.getByRole('heading', { level: 1 }) })
        .first();
      const pinnedSection = sectionByHeading(secondPage, PLAYER_PROFILE.pinnedCardsTitle);
      await expect(pinnedSection).toBeVisible();
      const publicPins = pinnedSection.getByRole('list', {
        name: PLAYER_PROFILE.pinnedCardsAriaLabel,
      });
      const publicPinItems = publicPins.getByRole('listitem');
      const publicPinPlates = publicPins.locator('article.exhibit:not([aria-hidden="true"])');
      await expect(publicPinItems).toHaveCount(2);
      await expect(publicPinPlates).toHaveCount(2);
      await expect(publicPinItems.nth(0)).toContainText(OWNED_NAME);
      await expect(publicPinItems.nth(1)).toContainText(SECOND_PIN_NAME);

      for (const [index, name] of [OWNED_NAME, SECOND_PIN_NAME].entries()) {
        const plate = publicPinPlates.nth(index);
        await expect(plate).toBeVisible();
        await expect(plate.getByRole('heading', { name, exact: true })).toBeVisible();
        await expect(plate).toContainText('pts');
        await expect(
          plate.getByRole('img', { name: `Rareté : ${RARITY_LABELS.rare}` }),
        ).toBeVisible();
      }

      // Ordre des sections : la bio vit dans la carte d'identité de l'en-tête,
      // puis viennent les cartes épinglées, les compteurs et le meilleur tableau.
      const bioSection = identityCard.getByText(VITRINE_BIO, { exact: true });
      const listingsCounter = secondPage.getByText(PLAYER_PROFILE.listingsLabel, { exact: true });
      const friendsCounter = secondPage.getByText(PLAYER_PROFILE.friendsLabel, { exact: true });
      await expect(bioSection).toBeVisible();
      await expect(secondPage.getByText(VITRINE_BIO, { exact: true })).toHaveCount(1);
      await expect(listingsCounter).toBeVisible();
      await expect(friendsCounter).toBeVisible();
      await expectPrecedes(playerHeader, pinnedSection, 'en-tête avant cartes épinglées');
      await expectPrecedes(bioSection, pinnedSection, 'bio dans l’en-tête avant cartes épinglées');
      await expectPrecedes(pinnedSection, listingsCounter, 'cartes épinglées avant les annonces');
      await expectPrecedes(pinnedSection, friendsCounter, 'cartes épinglées avant les amis');
      await expectPrecedes(
        pinnedSection,
        bestSection,
        'cartes épinglées avant le meilleur tableau',
      );

      // 390 px : la vitrine garde le cadre, les quatre emplacements et ses épingles
      // en grille de deux colonnes, sans débordement.
      await secondPage.setViewportSize({ width: 390, height: 844 });
      await secondPage.reload({ waitUntil: 'domcontentloaded' });
      await expect(secondPage.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await expect(secondPage.locator('.profile-frame[data-frame="CUIVRE"]')).toBeVisible();
      await expect(identityCard).toBeVisible();
      await expect(identityCard).toContainText(PLAYER_PROFILE.cardsOwnedLabel);
      await expect(identityCard).toContainText(PLAYER_PROFILE.goldBadgesLabel);
      await expect(bestSection.locator('ol > li')).toHaveCount(4);
      await expect(publicPinItems).toHaveCount(2);
      await expect(publicPinPlates).toHaveCount(2);
      await expect(publicPinItems.nth(0)).toContainText(OWNED_NAME);
      await expect(publicPinItems.nth(1)).toContainText(SECOND_PIN_NAME);
      await expectBioInCardBesideCrest(identityCard, VITRINE_BIO, 390);
      const mobileColumns = await publicPins.evaluate(
        (element) =>
          getComputedStyle(element).gridTemplateColumns.split(' ').filter(Boolean).length,
      );
      expect(mobileColumns, 'Les épingles sont en grille de deux colonnes sur mobile').toBe(2);
      await expectNoOverflow(secondPage);

      // 320 px : ni débordement horizontal, ni perte des épingles ou du tableau.
      await secondPage.setViewportSize({ width: 320, height: 844 });
      await secondPage.reload({ waitUntil: 'domcontentloaded' });
      await expect(secondPage.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await expect(
        secondPage.getByRole('group', { name: PLAYER_PROFILE.identityCardLabel }),
      ).toBeVisible();
      await expect(identityCard).toContainText(PLAYER_PROFILE.cardsOwnedLabel);
      await expect(identityCard).toContainText(PLAYER_PROFILE.goldBadgesLabel);
      await expectBioInCardBesideCrest(identityCard, VITRINE_BIO, 320);
      await expect(pinnedSection).toBeVisible();
      await expect(publicPinItems).toHaveCount(2);
      await expect(publicPinPlates).toHaveCount(2);
      await expect(bestSection.locator('ol > li')).toHaveCount(4);
      await expectNoOverflow(secondPage);
    } finally {
      await secondContext.close();
    }
  });

  test('albums — accessible depuis la feuille mobile et sans débordement à 390 px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/releve', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

    await page.getByRole('button', { name: 'Plus', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Autres salles' });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('link', { name: 'Mes Albums' }).click();

    await expect(page).toHaveURL(/\/albums$/);
    await expect(page.getByRole('heading', { level: 1, name: ALBUMS_ROOM.title })).toBeVisible();
    await expectNoOverflow(page);

    await page.goto('/compte', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: ACCOUNT_ROOM.title })).toBeVisible();
    await expect(page.getByRole('region', { name: ACCOUNT_ROOM.frame.title })).toBeVisible();
    const mobilePins = page.getByRole('region', { name: ACCOUNT_ROOM.pins.title });
    await expect(mobilePins).toBeVisible();
    await expect(
      mobilePins.getByRole('searchbox', { name: COLLECTION_FILTERS.recherche }),
    ).toBeVisible();
    await expect(
      mobilePins.getByRole('list', { name: ACCOUNT_ROOM.pins.candidatesListLabel }),
    ).toBeVisible();
    await expect(
      mobilePins.locator('article.exhibit:not([aria-hidden="true"])').first(),
    ).toBeVisible();
    await expectNoOverflow(page);

    // 320 px : les planches, les filtres et leurs actions ne débordent pas non plus.
    await page.setViewportSize({ width: 320, height: 844 });
    await expect(mobilePins).toBeVisible();
    await expectNoOverflow(page);
  });
});
