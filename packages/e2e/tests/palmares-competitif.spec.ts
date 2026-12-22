import type { Page } from '@playwright/test';
import { createDb } from '../../db/src/index';
import { badgePeriodLabel } from '../../shared/src/badges';
import { addWeeks, currentWeekLabel } from '../../shared/src/palmares';
import type { Category, Rarity } from '../../shared/src/rarity';
import { tableauSignature } from '../../shared/src/tableau-signature';
import { acquireExclusiveLock, LOCK_TIMEOUT_MS } from '../fixtures/exclusive';
import { expect, test } from '../fixtures/test';

// Le Palmarès compétitif ne se prouve pas sur une réponse HTTP : il faut voir
// deux onglets changer d'échelle, un podium porter ses métaux, un badge survivre
// à la suppression du tableau qui l'a gagné, et le seau bonus du carnet
// s'épuiser avant le seau normal. Ce fichier regarde la salle jouer ce que les
// specs serveur ont déjà verrouillé.
//
// Les trois joueurs du podium et les deux cartes du jour viennent de
// `fixtures/palmares-fixture.ts`, exécutée par le service `seed` de
// `docker-compose.e2e.yml` : le compte du `globalSetup` n'existe qu'après, donc
// il ne peut pas porter le règlement semé. Leurs identifiants sont stables et
// nommés ici en clair — la fixture les supprime et les réinsère à chaque passage.
//
// L'ordre d'exécution est celui du fichier (`fullyParallel: false`) : chaque
// cas nettoie ses propres lignes avant de les recréer, pour qu'un retry ne
// laisse pas deux « Tableau du concours ». Entre workers, le verrou `palmares`
// sérialise ce fichier avec `palmares.spec.ts` et `archives.spec.ts`.

const ORIGIN = process.env.E2E_BASE_URL ?? 'https://hexamap.test';

const PODIUM_IDS = ['e2e-podium-or', 'e2e-podium-argent', 'e2e-podium-bronze'] as const;
const PODIUM_PSEUDOS = ['e2e-podium-or', 'e2e-podium-argent', 'e2e-podium-bronze'] as const;
const PODIUM_METALS = ['Or', 'Argent', 'Bronze'] as const;
const DAY_SCORE = 3_600;
const FOLLOWER_ID = 'e2e-jour-suiveur';
const FOLLOWER_SCORE = 1_600;
const CONTEST_TABLEAU = 'Tableau du concours';
const CROWNED_TABLEAU = 'Tableau couronné';

const REGION_CODE = 'E2E-R1';
const DEPARTEMENT_ALIGNE = 'E2E-D1';
const DEPARTEMENT_DISPENSE = 'E2E-D2';
const COMMUNE_CODE = 'E2E-C-RARE-0';
const RUE_NOM = 'Rue E2E INHABITUELLE 0';

interface CollectionCard {
  id: string;
  category: string;
  refCode: string;
  nom: string;
  rarity: string;
  score: number;
}

interface PalmaresCard {
  cardId: string;
  category: string;
  refCode: string;
  nom: string;
  rarity: string;
  score: number;
}

interface PalmaresItem {
  rank: number;
  tableauId: string;
  name: string;
  score: number;
  yours: boolean;
  player: { id: string; pseudo: string; profilePublic: boolean };
  cards: PalmaresCard[];
  card: PalmaresCard | null;
}

interface PalmaresBody {
  period: 'week' | 'day';
  week: string;
  day: string | null;
  current: boolean;
  total: number;
  items: PalmaresItem[];
}

interface SlotCard {
  id: string;
  category: Category;
  refCode: string;
  nom: string;
  rarity: Rarity;
  score: number;
  locked: boolean;
}

interface WrittenTableau {
  id: string;
  name: string;
  total: number;
  eligibility: { eligible: boolean; retryFromPeriod: string | null };
  cards: Record<'region' | 'departement' | 'commune' | 'rue', SlotCard>;
}

interface TableauRow {
  id: string;
  name: string;
  total: number;
  eligibility: { eligible: boolean; retryFromPeriod: string | null };
}

interface ChargesBody {
  charges: number;
  bonusCharges: number;
  cap: number;
  nextChargeAt: string | null;
}

const databaseUrl = process.env.DATABASE_URL;
const db = createDb(databaseUrl ?? 'postgres://hexamap:hexamap@db:5432/hexamap_e2e');

let releasePalmaresLock: (() => void) | null = null;

test.beforeAll(async () => {
  test.setTimeout(LOCK_TIMEOUT_MS + 60_000);
  releasePalmaresLock = await acquireExclusiveLock('palmares');
});

test.afterAll(async () => {
  releasePalmaresLock?.();
  await db.destroy();
});

async function currentUserId(page: Page): Promise<string> {
  const response = await page.request.get('/api/auth/get-session');
  expect(response.status(), 'la session du compte E2E doit être lisible').toBe(200);

  const payload = (await response.json()) as { user?: { id?: string } } | null;
  const id = payload?.user?.id;
  expect(id, 'la session E2E doit porter un identifiant').toBeTruthy();

  return id ?? '';
}

async function readPalmares(page: Page, period: 'week' | 'day'): Promise<PalmaresBody> {
  const url = period === 'day' ? '/api/v1/palmares?period=day' : '/api/v1/palmares';
  const response = await page.request.get(url);
  const body = (await response.json()) as PalmaresBody;
  expect(response.status(), `lecture ${period} refusée : ${JSON.stringify(body)}`).toBe(200);

  return body;
}

async function readTableaux(page: Page): Promise<TableauRow[]> {
  const response = await page.request.get('/api/v1/tableaux');
  const body = (await response.json()) as { items: TableauRow[] };
  expect(response.status(), `lecture des tableaux refusée : ${JSON.stringify(body)}`).toBe(200);

  return body.items;
}

async function readCharges(page: Page): Promise<ChargesBody> {
  const response = await page.request.get('/api/v1/charges');
  const body = (await response.json()) as ChargesBody;
  expect(response.status(), `lecture du carnet refusée : ${JSON.stringify(body)}`).toBe(200);

  return body;
}

async function collection(page: Page): Promise<CollectionCard[]> {
  const response = await page.request.get('/api/v1/cards?limit=1000');
  expect(response.ok(), 'la collection du compte E2E doit être lisible').toBe(true);
  return ((await response.json()) as { items: CollectionCard[] }).items;
}

function pickCard(
  cards: CollectionCard[],
  matches: (card: CollectionCard) => boolean,
  label: string,
): CollectionCard {
  const candidates = cards.filter(matches);
  expect(candidates.length, `${label} absente de la collection du compte E2E`).toBeGreaterThan(0);

  return candidates.reduce((best, card) => (card.score > best.score ? card : best));
}

interface SubmitInput {
  name: string;
  regionCardId: string;
  departementCardId: string;
  communeCardId: string;
  rueCardId: string;
}

async function submitTableau(page: Page, input: SubmitInput): Promise<WrittenTableau> {
  const response = await page.request.post('/api/v1/tableaux', {
    headers: { origin: ORIGIN },
    data: input,
  });
  const body = (await response.json()) as { tableau: WrittenTableau };
  expect(response.status(), `soumission refusée : ${JSON.stringify(body)}`).toBe(201);

  return body.tableau;
}

/** Les quatre cartes du compte, choisies pour le combo aligné du référentiel E2E. */
async function comboInput(page: Page, name: string): Promise<SubmitInput> {
  const cards = await collection(page);
  const region = pickCard(
    cards,
    (card) => card.category === 'REGION' && card.refCode === REGION_CODE,
    `Région ${REGION_CODE}`,
  );
  const departement = pickCard(
    cards,
    (card) => card.category === 'DEPARTEMENT' && card.refCode === DEPARTEMENT_ALIGNE,
    `Département ${DEPARTEMENT_ALIGNE}`,
  );
  const commune = pickCard(
    cards,
    (card) => card.category === 'COMMUNE' && card.refCode === COMMUNE_CODE,
    `Commune ${COMMUNE_CODE}`,
  );
  const rue = pickCard(
    cards,
    (card) => card.category === 'RUE' && card.nom === RUE_NOM,
    `Rue ${RUE_NOM}`,
  );

  return {
    name,
    regionCardId: region.id,
    departementCardId: departement.id,
    communeCardId: commune.id,
    rueCardId: rue.id,
  };
}

/** Efface les tableaux que ce fichier nomme, sur le seul compte courant. */
async function clearOwnTableaux(userId: string): Promise<void> {
  await db
    .deleteFrom('tableaux')
    .where('user_id', '=', userId)
    .where('name', 'in', [CONTEST_TABLEAU, CROWNED_TABLEAU])
    .execute();
}

/** Toute planche compacte de liste : `article.exhibit` non décorative. */
function compactPlates(page: Page) {
  return page.locator('article.exhibit:not([aria-hidden="true"])');
}

test('palmarès compétitif — deux onglets, un podium semé et une entrée par joueur', async ({
  page,
}) => {
  const week = await readPalmares(page, 'week');
  expect(week.period, 'la lecture par défaut doit être la semaine').toBe('week');

  // Une entrée par joueur : le serveur a dédupliqué avant de classer.
  const playerIds = week.items.map((item) => item.player.id);
  expect(new Set(playerIds).size, 'un joueur ne peut occuper deux rangs').toBe(playerIds.length);

  // Le podium semé occupe les trois premiers rangs : ses scores dépassent le
  // plafond théorique d'un tableau réel, donc aucune soumission du banc ne peut
  // le déplacer.
  expect(week.items.slice(0, 3).map((item) => item.player.id)).toEqual([...PODIUM_IDS]);
  expect(week.items.slice(0, 3).map((item) => item.score)).toEqual([72_000, 71_000, 70_000]);

  await page.goto('/palmares');
  await expect(page.getByRole('heading', { name: 'Le Palmarès' })).toBeVisible();

  const tablist = page.getByRole('tablist', { name: 'Échelles du classement' });
  const weekTab = tablist.getByRole('tab', { name: 'La Semaine' });
  const dayTab = tablist.getByRole('tab', { name: 'Le Jour' });
  await expect(weekTab).toHaveAttribute('aria-selected', 'true');
  await expect(dayTab).toHaveAttribute('aria-selected', 'false');

  await expect(page.getByText(new RegExp(`^Semaine ${week.week}\\b`)).first()).toBeVisible();

  const podium = page
    .locator('section', {
      has: page.getByRole('heading', { name: 'Podium de la semaine' }),
    })
    .last();
  await expect(podium.locator('ol > li')).toHaveCount(3);

  // Métal et période sont écrits, jamais portés par la couleur seule.
  const weekPeriod = badgePeriodLabel('WEEK', week.week);
  for (const [index, metal] of PODIUM_METALS.entries()) {
    const row = podium.locator('ol > li').nth(index);
    await expect(row).toContainText(PODIUM_PSEUDOS[index] ?? '');
    await expect(row.locator('[data-metal]').first()).toHaveAttribute(
      'aria-label',
      `${metal} — ${weekPeriod}`,
    );
  }

  // La liste complète reprend le classement du serveur, une ligne par joueur.
  const list = page
    .locator('section', {
      has: page.getByRole('heading', { name: 'Classement de la semaine' }),
    })
    .last();
  await expect(list.locator('ol > li')).toHaveCount(week.items.length);
  for (const pseudo of PODIUM_PSEUDOS) {
    await expect(
      list.getByText(pseudo, { exact: true }),
      `« ${pseudo} » doit figurer une seule fois dans le classement`,
    ).toHaveCount(1);
  }

  // L'onglet du jour est une autre échelle, portée par l'URL : le retour arrière
  // revient à la semaine, donc ce n'est pas un état React.
  await dayTab.click();
  await expect(page).toHaveURL(/[?&]period=day/);
  await expect(dayTab).toHaveAttribute('aria-selected', 'true');
  await expect(weekTab).toHaveAttribute('aria-selected', 'false');
  await expect(page.getByRole('heading', { name: 'Le classement du jour' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Podium de la semaine' })).toHaveCount(0);

  await page.goBack();
  await expect(page).not.toHaveURL(/[?&]period=day/);
  await expect(weekTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'Podium de la semaine' })).toBeVisible();

  await test.info().attach('palmares-podium', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
});

test('palmarès compétitif — le jour classe tous les joueurs, les ex æquo restent premiers', async ({
  page,
}) => {
  const day = await readPalmares(page, 'day');
  expect(day.period, 'la lecture `period=day` doit rendre le jour').toBe('day');
  expect(day.day, 'la réponse du jour doit porter sa date').not.toBeNull();

  // Le jour classe tous les joueurs, sans plafond : le total annoncé est le
  // nombre de lignes rendues.
  expect(day.total, 'le total compte les joueurs du jour').toBe(day.items.length);
  expect(
    day.items.length,
    'le classement du jour doit porter au moins les trois semés',
  ).toBeGreaterThanOrEqual(3);

  // L'ordre vient du serveur, strictement décroissant.
  const scores = day.items.map((item) => item.score);
  expect(scores).toEqual([...scores].sort((a, b) => b - a));

  const topScore = Math.max(...scores);
  expect(
    day.items.filter((item) => item.score === topScore).every((item) => item.rank === 1),
    'tous les ex æquo du sommet sont premiers',
  ).toBe(true);

  const seeded = day.items.filter((item) =>
    (PODIUM_IDS as readonly string[]).includes(item.player.id),
  );
  const leaders = seeded.filter((item) => item.score === topScore);
  expect(
    leaders.map((item) => item.player.id).sort(),
    'les deux cartes semées doivent être au sommet',
  ).toEqual(['e2e-podium-argent', 'e2e-podium-or']);
  expect(
    topScore,
    'le score semé vient de la carte grattée, jamais recalculé',
  ).toBeGreaterThanOrEqual(DAY_SCORE);
  for (const item of leaders) {
    expect(item.card, 'une entrée du jour porte la carte gagnante').not.toBeNull();
    expect(item.card?.nom, 'la carte du jour vient du référentiel').toBe('Commune E2E MYTHIQUE 0');
  }

  // Le joueur moins bien classé est rendu, après les deux ex æquo, sans badge.
  const follower = day.items.find((item) => item.player.id === FOLLOWER_ID);
  expect(follower, 'le joueur moins bien classé doit être rendu').toBeDefined();
  expect(follower?.score).toBe(FOLLOWER_SCORE);
  expect(follower?.rank, 'le suiveur n’est jamais premier').toBeGreaterThan(1);
  const followerIndex = day.items.findIndex((item) => item.player.id === FOLLOWER_ID);
  for (const leader of leaders) {
    const leaderIndex = day.items.findIndex((item) => item.player.id === leader.player.id);
    expect(leaderIndex, `« ${leader.player.id} » précède le suiveur`).toBeLessThan(followerIndex);
  }

  await page.goto('/palmares?period=day');
  await expect(page.getByRole('heading', { name: 'Le classement du jour' })).toBeVisible();

  const dayLabel = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${day.day ?? ''}T00:00:00.000Z`));
  await expect(page.getByText(dayLabel, { exact: false })).toBeVisible();
  await expect(page.getByText(/^\d+ joueurs? en compétition$/)).toBeVisible();

  const list = page
    .locator('section', {
      has: page.getByRole('heading', { name: 'Le classement du jour' }),
    })
    .last();
  await expect(list.locator('ol > li')).toHaveCount(day.items.length);

  const dayPeriod = badgePeriodLabel('DAY', day.day ?? '');
  for (const pseudo of ['e2e-podium-or', 'e2e-podium-argent']) {
    const row = list.locator('ol > li', { has: page.getByText(pseudo, { exact: true }) });
    await expect(row, `« ${pseudo} » doit être au sommet du jour`).toHaveCount(1);
    await expect(row.locator('[data-metal]').first()).toHaveAttribute(
      'aria-label',
      `Or — ${dayPeriod}`,
    );
    await expect(row.locator('article.exhibit').first()).toBeVisible();
    await expect(
      row.getByText(new Intl.NumberFormat('fr-FR').format(topScore), { exact: false }).first(),
    ).toBeVisible();
  }

  // Le joueur moins bien classé est listé, et ne porte jamais l'or du sommet.
  const followerRow = list.locator('ol > li', {
    has: page.getByText(FOLLOWER_ID, { exact: true }),
  });
  await expect(followerRow, 'le suiveur doit figurer au classement du jour').toHaveCount(1);
  await expect(followerRow.locator('[data-metal]'), 'seul le rang 1 porte l’or').toHaveCount(0);
  await expect(
    followerRow
      .getByText(new Intl.NumberFormat('fr-FR').format(FOLLOWER_SCORE), { exact: false })
      .first(),
  ).toBeVisible();

  // Le rang est écrit à côté du nom, en rang de compétition : les ex æquo
  // partagent le numéro, et le suiveur porte celui qui suit les deux premiers.
  for (const leader of leaders) {
    const row = list.locator('ol > li', {
      has: page.getByText(leader.player.pseudo, { exact: true }),
    });
    await expect(row.getByText(`#${leader.rank}`, { exact: true })).toBeVisible();
  }
  await expect(followerRow.getByText(`#${follower?.rank ?? 0}`, { exact: true })).toBeVisible();

  // Le badge du concours descend sur la planche du gagnant : le budget s'élargit
  // d'un seul nœud (le sceau), donc ≤ 19 sur une planche badgée, ≤ 18 sinon.
  const counts = await list.locator('article.exhibit').evaluateAll((elements) =>
    elements.map((element) => {
      const descendants = element.querySelectorAll('*').length;
      const svgInternals = element.querySelectorAll('svg *').length;
      return {
        name: (element.querySelector('h3')?.textContent ?? '').trim(),
        nodes: descendants + 1 - svgInternals,
        badged: element.querySelector('.palmares-badge') !== null,
        crafted: element.querySelector('.craft-seal') !== null,
      };
    }),
  );
  expect(counts.length).toBeGreaterThanOrEqual(2);
  // Budget §4.9 : ≤ 18 ordinaire, ≤ 19 badgée, ≤ 20 badgée + marque de fusion.
  for (const plate of counts) {
    const limit = plate.badged ? (plate.crafted ? 20 : 19) : 18;
    expect(
      plate.nodes,
      `planche « ${plate.name} » : ${plate.nodes} nœuds (limite ${limit})`,
    ).toBeLessThanOrEqual(limit);
  }

  await test.info().attach('palmares-jour', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
});

test('palmarès compétitif — le badge se lit sur la planche du gagnant du jour', async ({
  page,
}) => {
  // La feuille des badges reste la surface nominative de la semaine.
  await page.goto('/players/e2e-podium-or');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

  const badges = page
    .locator('section', {
      has: page.getByRole('heading', { name: 'Badges de concours' }),
    })
    .last();
  await expect(badges, 'la feuille des badges doit être montée').toBeVisible();

  const weekPeriod = badgePeriodLabel('WEEK', currentWeekLabel());
  await expect(badges.locator('[data-metal]').first()).toHaveAttribute(
    'aria-label',
    `Or — ${weekPeriod}`,
  );

  // Revirement assumé de la phase : le badge descend sur la planche du gagnant
  // du jour. Une planche = un sceau, et il porte la période de sa carte.
  const day = await readPalmares(page, 'day');
  expect(day.day, 'la réponse du jour doit porter sa date').not.toBeNull();
  const dayPeriod = badgePeriodLabel('DAY', day.day ?? '');

  await page.goto('/palmares?period=day');
  await expect(page.getByRole('heading', { name: 'Le classement du jour' })).toBeVisible();

  const list = page
    .locator('section', {
      has: page.getByRole('heading', { name: 'Le classement du jour' }),
    })
    .last();
  const winner = list.locator('ol > li', { has: page.getByText('e2e-podium-or', { exact: true }) });
  await expect(winner, 'le gagnant du jour doit être listé').toHaveCount(1);

  const winnerPlate = winner.locator('article.exhibit').first();
  await expect(winnerPlate).toBeVisible();
  await expect(
    winnerPlate.locator('.palmares-badge'),
    'la planche du gagnant doit porter son badge',
  ).toHaveCount(1);
  await expect(winnerPlate.locator('.palmares-badge')).toHaveAttribute(
    'aria-label',
    `Or — ${dayPeriod}`,
  );

  // Une planche ordinaire, sans distinction, n'en porte aucun — le budget
  // reprend à 18 nœuds et la preuve est le comptage de nœuds plus haut.
  await page.goto('/palmares?period=week');
  await expect(page.getByRole('heading', { name: 'Podium de la semaine' })).toBeVisible();
  const weekPlates = compactPlates(page);
  expect(await weekPlates.count()).toBeGreaterThan(0);
  for (const plate of await weekPlates.all()) {
    await expect(plate.locator('.palmares-badge')).toHaveCount(0);
  }

  await test.info().attach('palmares-planche-badge', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
});

test('palmarès compétitif — un tableau se modifie, se supprime, et son badge survit', async ({
  page,
}) => {
  const userId = await currentUserId(page);
  await clearOwnTableaux(userId);

  const week = await readPalmares(page, 'week');
  const initial = await submitTableau(page, await comboInput(page, CONTEST_TABLEAU));

  // Un badge semé pour ce tableau : il doit survivre à la suppression, et il est
  // la preuve visible sur la vitrine du joueur.
  await db
    .insertInto('user_badges')
    .values({
      user_id: userId,
      period_kind: 'WEEK',
      period_label: week.week,
      badge_key: 'OR',
      source_tableau_id: initial.id,
      source_card_id: null,
    })
    .onConflict((oc) => oc.columns(['user_id', 'period_kind', 'period_label']).doNothing())
    .execute();

  await page.goto(`/players/${userId}`);
  const badgeSheet = page
    .locator('section', {
      has: page.getByRole('heading', { name: 'Badges de concours' }),
    })
    .last();
  const badge = badgeSheet.locator('[data-metal]').first();
  await expect(badge).toBeVisible();
  const badgeLabel = await badge.getAttribute('aria-label');
  expect(badgeLabel, 'le badge de la vitrine porte son métal et sa période').toBe(
    `Or — ${badgePeriodLabel('WEEK', week.week)}`,
  );

  // 1. Modification depuis La Planche : le département aligné devient le témoin,
  //    donc le multiplicateur du serveur baisse et le score est refigé.
  await page.goto('/tableaux');
  await page.getByRole('link', { name: `Modifier le tableau ${CONTEST_TABLEAU}` }).click();
  await expect(page).toHaveURL(new RegExp(`/tableau\\?tableau=${initial.id}`));
  await expect(page.getByRole('heading', { name: 'Modifier votre tableau' })).toBeVisible();

  await page.getByRole('button', { name: 'Retirer la carte Département E2E A' }).click();

  // Le tiroir interroge le serveur : la compatibilité n'est jamais calculée ici.
  const candidates = page.waitForResponse(
    (response) => response.url().includes('/tableaux/candidates') && response.status() === 200,
  );
  await page.getByRole('button', { name: /Emplacement libre\s+Département/i }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByLabel('Recherche').fill('Département E2E B');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Département E2E B/ })
    .first()
    .click();
  await candidates;

  const patched = page.waitForResponse(
    (response) =>
      response.url().includes(`/api/v1/tableaux/${initial.id}`) &&
      response.request().method() === 'PATCH',
  );
  await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  const patchResponse = await patched;
  expect(patchResponse.status(), 'le PATCH doit être accepté').toBe(200);
  const patchedBody = (await patchResponse.json()) as { tableau: WrittenTableau };

  expect(
    patchedBody.tableau.total,
    'changer de département doit rendre le tableau moins aligné',
  ).toBeLessThan(initial.total);

  const listed = (await readTableaux(page)).find((row) => row.id === initial.id);
  expect(listed, 'le tableau modifié doit rester dans la liste du joueur').toBeDefined();
  expect(listed?.total, 'le score figé est celui de la modification').toBe(
    patchedBody.tableau.total,
  );

  // 2. Suppression avec confirmation : le tableau disparaît, le badge reste.
  await page.goto('/tableaux');
  await page.getByRole('button', { name: `Supprimer le tableau ${CONTEST_TABLEAU}` }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Supprimer ce tableau ?' })).toBeVisible();
  await expect(
    dialog.getByText(
      'Le tableau sera retiré de vos planches. Sa couronne et son badge restent acquis.',
    ),
  ).toBeVisible();

  const deleted = page.waitForResponse(
    (response) =>
      response.url().includes(`/api/v1/tableaux/${initial.id}`) &&
      response.request().method() === 'DELETE',
  );
  await dialog.getByRole('button', { name: 'Supprimer', exact: true }).click();
  expect((await deleted).status(), 'le DELETE doit répondre 204').toBe(204);
  await expect(dialog).toBeHidden();

  const remaining = await readTableaux(page);
  expect(
    remaining.some((row) => row.id === initial.id),
    'le tableau supprimé ne doit plus figurer dans la liste',
  ).toBe(false);

  const badgeRow = await db
    .selectFrom('user_badges')
    .select(['badge_key', 'source_tableau_id'])
    .where('user_id', '=', userId)
    .where('period_kind', '=', 'WEEK')
    .where('period_label', '=', week.week)
    .executeTakeFirst();
  expect(badgeRow, 'le badge survit à la suppression de son tableau').toBeDefined();
  expect(badgeRow?.source_tableau_id, 'la référence au tableau supprimé est effacée').toBeNull();

  await page.goto(`/players/${userId}`);
  await expect(
    page
      .locator('section', { has: page.getByRole('heading', { name: 'Badges de concours' }) })
      .last()
      .locator('[data-metal]')
      .first(),
    'le badge reste lisible sur la vitrine, sans lien mort',
  ).toHaveAttribute('aria-label', `Or — ${badgePeriodLabel('WEEK', week.week)}`);

  // Nettoyage : le badge de test ne doit pas survivre au passage.
  await db
    .deleteFrom('user_badges')
    .where('user_id', '=', userId)
    .where('period_kind', '=', 'WEEK')
    .where('period_label', '=', week.week)
    .execute();
});

test('palmarès compétitif — une composition couronnée affiche sa semaine de retour', async ({
  page,
}) => {
  const userId = await currentUserId(page);
  await clearOwnTableaux(userId);
  // Un retry du cas ne doit pas trouver la composition déjà couronnée : on rend
  // au compte du banc ses compositions telles qu'elles étaient avant le cas.
  await db
    .updateTable('tableau_compositions')
    .set({ last_crowned_period: null })
    .where('user_id', '=', userId)
    .execute();

  const week = await readPalmares(page, 'week');
  const cards = await collection(page);
  const region = pickCard(
    cards,
    (card) => card.category === 'REGION' && card.refCode === REGION_CODE,
    `Région ${REGION_CODE}`,
  );
  const departement = pickCard(
    cards,
    (card) => card.category === 'DEPARTEMENT' && card.refCode === DEPARTEMENT_DISPENSE,
    `Département ${DEPARTEMENT_DISPENSE}`,
  );
  const commune = pickCard(
    cards,
    (card) => card.category === 'COMMUNE' && card.refCode === COMMUNE_CODE,
    `Commune ${COMMUNE_CODE}`,
  );
  const rue = pickCard(
    cards,
    (card) => card.category === 'RUE' && card.nom === RUE_NOM,
    `Rue ${RUE_NOM}`,
  );

  const tableau = await submitTableau(page, {
    name: CROWNED_TABLEAU,
    regionCardId: region.id,
    departementCardId: departement.id,
    communeCardId: commune.id,
    rueCardId: rue.id,
  });
  expect(tableau.eligibility.eligible, 'une composition neuve est éligible').toBe(true);

  // La couronne est écrite par le règlement, jamais par le client : on la pose
  // en base, puis on relit ce que le serveur en déduit.
  const signature = tableauSignature(
    [tableau.cards.region, tableau.cards.departement, tableau.cards.commune, tableau.cards.rue].map(
      (card) => ({
        category: card.category,
        ref_code: card.refCode,
        rarity: card.rarity,
      }),
    ),
  );
  const crowned = await db
    .updateTable('tableau_compositions')
    .set({ last_crowned_period: week.week })
    .where('user_id', '=', userId)
    .where('signature', '=', signature)
    .executeTakeFirst();
  expect(Number(crowned.numUpdatedRows), 'la composition soumise doit être enregistrée').toBe(1);

  const retry = addWeeks(week.week, 2);
  const row = (await readTableaux(page)).find((item) => item.id === tableau.id);
  expect(row, 'le tableau couronné reste dans la collection').toBeDefined();
  expect(row?.eligibility.eligible, 'une composition couronnée en S est inéligible en S').toBe(
    false,
  );
  expect(row?.eligibility.retryFromPeriod, 'le retour est calculé par le serveur').toBe(retry);

  // Une couronne posée en S par le règlement de S ne retire pas la composition
  // du classement de S (le second règlement relit les gagnants du premier).
  const sameWeek = await readPalmares(page, 'week');
  expect(
    sameWeek.items.some((item) => item.tableauId === tableau.id),
    'une couronne de S reste classée en S',
  ).toBe(true);

  // L'interface écrit le libellé du serveur tel quel, sans arithmétique locale.
  await page.goto('/tableaux');
  await expect(
    page.getByText(`Composition couronnée — éligible à partir de la semaine ${retry}`).first(),
  ).toBeVisible();

  // En revanche une couronne antérieure (S-1) exclut la composition du classement de S.
  await db
    .updateTable('tableau_compositions')
    .set({ last_crowned_period: addWeeks(week.week, -1) })
    .where('user_id', '=', userId)
    .where('signature', '=', signature)
    .execute();
  const weekAgain = await readPalmares(page, 'week');
  expect(
    weekAgain.items.some((item) => item.tableauId === tableau.id),
    'une composition couronnée en S-1 ne concourt plus en S',
  ).toBe(false);

  await test.info().attach('tableau-couronne', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
});

test('palmarès compétitif — le seau bonus est distinct et se consomme avant', async ({ page }) => {
  const userId = await currentUserId(page);

  // Aucun ticket actif : le carnet n'est rendu que sans ticket en cours.
  await db
    .deleteFrom('tickets')
    .where('user_id', '=', userId)
    .where('status', '=', 'ACTIVE')
    .execute();

  const existing = await db
    .selectFrom('user_scratch_charges')
    .selectAll()
    .where('user_id', '=', userId)
    .executeTakeFirst();

  if (existing === undefined) {
    await db
      .insertInto('user_scratch_charges')
      .values({ user_id: userId, charges: 1, bonus_charges: 2 })
      .execute();
  } else {
    await db
      .updateTable('user_scratch_charges')
      .set({ bonus_charges: 2 })
      .where('user_id', '=', userId)
      .execute();
  }

  const before = await readCharges(page);
  expect(before.bonusCharges, 'le carnet doit rendre le seau bonus').toBe(2);

  await page.goto('/releve');
  await expect(page.getByText('2 charges bonus', { exact: true })).toBeVisible();
  await expect(
    page.getByText(`${before.charges + 2} charges au total`, { exact: true }),
  ).toBeVisible();

  // La ligne bonus ne porte aucun compte à rebours : `nextChargeAt` ne décrit
  // que le seau normal.
  const bonusRow = page.getByText('2 charges bonus', { exact: true }).locator('..');
  await expect(bonusRow.locator('[role="timer"]')).toHaveCount(0);

  // Une charge bonus part **avant** une charge normale : le seau normal ne bouge pas.
  const generated = await page.request.post('/api/v1/tickets', { headers: { origin: ORIGIN } });
  expect(generated.status(), 'la génération doit dépenser une charge').toBe(201);

  const after = await readCharges(page);
  expect(after.bonusCharges, 'le seau bonus est consommé en premier').toBe(1);
  expect(after.charges, 'le seau normal reste intact tant que le bonus existe').toBe(
    before.charges,
  );

  // Nettoyage : ni ticket actif, ni bonus, pour les cas suivants du banc.
  await db
    .deleteFrom('tickets')
    .where('user_id', '=', userId)
    .where('status', '=', 'ACTIVE')
    .execute();
  await db
    .updateTable('user_scratch_charges')
    .set({ bonus_charges: 0 })
    .where('user_id', '=', userId)
    .execute();

  const restored = await readCharges(page);
  expect(restored.bonusCharges, 'le carnet est rendu à son état de repos').toBe(0);
});

test('palmarès compétitif — une planche Rue fusionnée et badgée tient dans le budget', async ({
  page,
}) => {
  // Le cas le plus serré du produit : la Rue est la planche la plus dense, et
  // elle porte ici **deux** distinctions (le sceau de fusion de L'Atelier et le
  // badge du Palmarès). On mesure les trois états côte à côte sur la même rue,
  // plutôt que de supposer l'écart : ≤ 18 ordinaire, ≤ 19 badgée, ≤ 20 les deux.
  const userId = await currentUserId(page);
  const odonyme = await db
    .selectFrom('ref_odonymes')
    .select(['id', 'nom_affichage'])
    .where('nom_normalise', '=', 'e2e-rue-inhabituelle-0')
    .executeTakeFirstOrThrow();

  const dayLabels = ['2020-01-01', '2020-01-02'] as const;
  // Un retry ne doit pas retrouver les badges de mesure : ils sont signés par
  // leur période (jours fictifs, jamais ceux du banc).
  await db
    .deleteFrom('user_badges')
    .where('user_id', '=', userId)
    .where('period_kind', '=', 'DAY')
    .where('period_label', 'in', [...dayLabels])
    .execute();

  const plain = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: 'RUE',
      ref_code: odonyme.id,
      rarity: 'MYTHIQUE',
      score: 1,
    })
    .returning('id')
    .executeTakeFirstOrThrow();

  const badged = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: 'RUE',
      ref_code: odonyme.id,
      rarity: 'EPIQUE',
      score: 2,
    })
    .returning('id')
    .executeTakeFirstOrThrow();

  const crafted = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: 'RUE',
      ref_code: odonyme.id,
      rarity: 'RARE',
      score: 3,
      source: 'CRAFT',
    })
    .returning('id')
    .executeTakeFirstOrThrow();

  await db
    .insertInto('user_badges')
    .values([
      {
        user_id: userId,
        period_kind: 'DAY',
        period_label: dayLabels[0],
        badge_key: 'OR',
        source_card_id: badged.id,
      },
      {
        user_id: userId,
        period_kind: 'DAY',
        period_label: dayLabels[1],
        badge_key: 'OR',
        source_card_id: crafted.id,
      },
    ])
    .execute();

  await page.goto(`/collection?q=${encodeURIComponent(odonyme.nom_affichage)}`);

  // Le Cadastre charge sa table après le rendu de la route : attendre la planche
  // fusionnée évite de compter une page encore vide.
  const craftPlate = page.locator('article.exhibit[data-source="CRAFT"]').first();
  await expect(craftPlate).toBeVisible();

  const plates = await page
    .locator('article.exhibit:not([aria-hidden="true"])')
    .evaluateAll((elements) =>
      elements.map((element) => {
        const descendants = element.querySelectorAll('*').length;
        const svgInternals = element.querySelectorAll('svg *').length;
        return {
          nodes: descendants + 1 - svgInternals,
          badged: element.querySelector('.palmares-badge') !== null,
          crafted: element.querySelector('.craft-seal') !== null,
        };
      }),
    );

  const plainPlate = plates.find((plate) => !plate.badged && !plate.crafted);
  const badgedPlate = plates.find((plate) => plate.badged && !plate.crafted);
  const craftedPlate = plates.find((plate) => plate.crafted);

  expect(plainPlate, 'la planche de référence doit être rendue').toBeDefined();
  expect(badgedPlate, 'la planche badgée doit être rendue').toBeDefined();
  expect(craftedPlate, 'la planche fusionnée doit être rendue').toBeDefined();
  expect(craftedPlate?.badged, 'la planche fusionnée porte aussi son badge').toBe(true);

  console.log(
    `[e2e] nœuds Rue — ordinaire ${plainPlate?.nodes}, badgée ${badgedPlate?.nodes}, ` +
      `fusionnée+badgée ${craftedPlate?.nodes}`,
  );

  await expect(craftPlate.locator('.craft-seal')).toHaveCount(1);
  await expect(craftPlate.locator('.palmares-badge')).toHaveCount(1);
  await expect(craftPlate.locator('[data-metal]')).toHaveAttribute(
    'aria-label',
    `Or — ${badgePeriodLabel('DAY', dayLabels[1])}`,
  );

  expect(plainPlate?.nodes ?? 99, 'une planche ordinaire tient en 18 nœuds').toBeLessThanOrEqual(
    18,
  );
  expect(badgedPlate?.nodes ?? 99, 'une planche badgée tient en 19 nœuds').toBeLessThanOrEqual(19);
  expect(
    craftedPlate?.nodes ?? 99,
    'une planche fusionnée et badgée tient en 20 nœuds',
  ).toBeLessThanOrEqual(20);

  // Nettoyage : les cartes et badges de mesure ne survivent pas au cas.
  await db
    .deleteFrom('user_badges')
    .where('user_id', '=', userId)
    .where('period_kind', '=', 'DAY')
    .where('period_label', 'in', [...dayLabels])
    .execute();
  await db
    .deleteFrom('user_cards')
    .where('user_id', '=', userId)
    .where('id', 'in', [plain.id, badged.id, crafted.id])
    .execute();
});
