import type { Page } from '@playwright/test';
import { createDb } from '../../db/src/index';
import { acquireExclusiveLock, LOCK_TIMEOUT_MS } from '../fixtures/exclusive';
import { expect, test } from '../fixtures/test';

// Le Palmarès est le seul endroit où `tableaux.score` est lu comme une vérité
// figée : la salle ne recalcule rien, le rang vient du serveur. Un score figé
// peut sembler juste dans une réponse HTTP et se déplacer sous les yeux du
// joueur ; ce cas regarde donc jouer le parcours complet — deux soumissions
// réelles, deux lectures du classement, la salle avant et après rechargement —
// plutôt que de relire la colonne.
//
// La géographie vient de `fixtures/tableau-fixture.ts`, exécutée par
// `global-setup.ts` : le compte possède `E2E-R1` → `E2E-D1` → `E2E-C-RARE-0`
// (combo complet, trois liens, ×5) et l'odonyme réellement rattaché à cette
// commune, plus une contre-épreuve hors-zone (`E2E-D2`). Les totaux ne sont
// jamais écrits en dur : le multiplicateur est l'affaire du serveur, et `E2E-D2`
// pourrait appartenir à `E2E-R1` selon le référentiel semé.

const PALMARES_LIMIT = 100;
const ORIGIN = process.env.E2E_BASE_URL ?? 'https://hexamap.test';
const ALIGNE = 'Tableau aligné';
const DISPERSE = 'Tableau dispersé';

/**
 * Node et Chromium ne composent pas les milliers de la même façon : le séparateur
 * `fr-FR` peut être une espace fine insécable (U+202F) ici, une espace là. On
 * compare donc des suites de chiffres, sans jamais relâcher les chiffres eux-mêmes.
 */
function compact(value: string): string {
  return value.replace(/\s/g, '');
}

const REGION_CODE = 'E2E-R1';
const DEPARTEMENT_ALIGNE = 'E2E-D1';
const DEPARTEMENT_DISPERSE = 'E2E-D2';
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

interface CardsBody {
  items: CollectionCard[];
}

interface SubmittedTableau {
  id: string;
  name: string;
  total: number;
}

interface SubmitBody {
  tableau: SubmittedTableau;
}

interface PalmaresItem {
  rank: number;
  tableauId: string;
  name: string;
  score: number;
  yours: boolean;
  player: { id: string; pseudo: string; profilePublic: boolean };
}

interface PalmaresBody {
  week: string;
  current: boolean;
  total: number;
  items: PalmaresItem[];
}

// Le cas efface les tableaux du compte courant avant de soumettre : la base du
// banc est celle de la pile E2E, et le nettoyage passe par Kysely.
const databaseUrl = process.env.DATABASE_URL;
const db = createDb(databaseUrl ?? 'postgres://hexamap:hexamap@db:5432/hexamap_e2e');

// Le classement est global : ce fichier, `palmares-competitif.spec.ts` et
// `archives.spec.ts` prennent le même verrou pour ne pas se marcher dessus
// entre workers.
let releasePalmaresLock: (() => void) | null = null;

test.beforeAll(async () => {
  test.setTimeout(LOCK_TIMEOUT_MS + 60_000);
  releasePalmaresLock = await acquireExclusiveLock('palmares');
});

test.afterAll(async () => {
  releasePalmaresLock?.();
  await db.destroy();
});

/** La feuille « Classement de la semaine » : la section la plus interne qui la porte. */
function weekList(page: Page) {
  return page
    .locator('section', { has: page.getByRole('heading', { name: 'Classement de la semaine' }) })
    .last();
}

/**
 * La salle rend **une entrée par joueur** :
 * le meilleur tableau éligible du joueur, pas ses deux soumissions. La ligne
 * témoin est donc l'alignée, et la dispersée ne doit apparaître nulle part.
 */
async function displayedRow(page: Page, totalAligne: number): Promise<string> {
  const rows = await weekList(page).locator('ol > li').allInnerTexts();
  const index = rowIndex(rows, ALIGNE);

  expect(
    await page.getByText(DISPERSE, { exact: true }).count(),
    'la salle ne doit pas classer deux tableaux du même joueur',
  ).toBe(0);

  const aligned = rows[index] ?? '';
  expect(compact(aligned), 'la ligne du joueur doit porter le score de la soumission').toContain(
    String(totalAligne),
  );

  return aligned;
}

interface SubmitInput {
  name: string;
  regionCardId: string;
  departementCardId: string;
  communeCardId: string;
  rueCardId: string;
}

async function collection(page: Page): Promise<CollectionCard[]> {
  const response = await page.request.get('/api/v1/cards?limit=5000');
  expect(response.ok()).toBe(true);
  return ((await response.json()) as CardsBody).items;
}

/**
 * Identifie une carte possédée, ou nomme celle qui manque. `user_cards` n'a
 * aucune unicité sur `ref_code` : le compte peut posséder plusieurs exemplaires
 * du même lieu, et `GET /cards` les rend par date d'acquisition décroissante.
 * Un odonyme arrive ainsi **deux fois** — la copie d'un ticket porte le score de
 * référence, celle de la fixture du combo porte le score de la planche —, donc
 * prendre le premier exemplaire rendrait le total soumis dépendant de l'ordre
 * des tickets. On garde la copie au score le plus haut : le total cesse alors de
 * varier d'un passage du banc à l'autre, ce dont dépendent les lignes déjà
 * classées par les passages précédents.
 */
function pickCard(
  cards: CollectionCard[],
  matches: (card: CollectionCard) => boolean,
  label: string,
): CollectionCard {
  const candidates = cards.filter(matches);
  expect(candidates.length, `${label} absente de la collection du compte E2E`).toBeGreaterThan(0);

  return candidates.reduce((best, card) => (card.score > best.score ? card : best));
}

/** Soumet un tableau par le vrai endpoint : `header origin` compris, comme le navigateur. */
async function submit(page: Page, input: SubmitInput): Promise<SubmittedTableau> {
  const response = await page.request.post('/api/v1/tableaux', {
    headers: { origin: ORIGIN },
    data: input,
  });
  const body = (await response.json()) as SubmitBody;
  expect(response.status(), `soumission « ${input.name} » refusée : ${JSON.stringify(body)}`).toBe(
    201,
  );

  return body.tableau;
}

async function readPalmares(page: Page): Promise<PalmaresBody> {
  const response = await page.request.get(`/api/v1/palmares?limit=${PALMARES_LIMIT}`);
  const body = (await response.json()) as PalmaresBody;
  expect(response.status(), `lecture du classement refusée : ${JSON.stringify(body)}`).toBe(200);

  return body;
}

/** Le rang est la position, et les scores ne remontent jamais : le serveur a déjà trié. */
function assertRanking(body: PalmaresBody): void {
  expect(body.items.length).toBeGreaterThan(1);

  let previousScore = Number.POSITIVE_INFINITY;
  body.items.forEach((item, index) => {
    expect(item.rank, `rang du ${index + 1}ᵉ élément du classement`).toBe(index + 1);
    expect(
      item.score,
      `score du rang ${item.rank} supérieur à celui du rang précédent`,
    ).toBeLessThanOrEqual(previousScore);
    previousScore = item.score;
  });
}

/** Identifiant du joueur courant, lu sur la session Better Auth. */
async function currentUserId(page: Page): Promise<string> {
  const response = await page.request.get('/api/auth/get-session');
  expect(response.status(), 'la session du compte E2E doit être lisible').toBe(200);

  const payload = (await response.json()) as { user?: { id?: string } } | null;
  const id = payload?.user?.id;
  expect(id, 'la session E2E doit porter un identifiant').toBeTruthy();

  return id ?? '';
}

/**
 * Efface les tableaux du seul compte courant. La salle retient le **meilleur**
 * tableau du joueur : un tableau laissé par un cas précédent, de score plus haut,
 * prendrait la place de l'aligné et fausserait la prémisse — on nettoie donc avant
 * de soumettre, comme `palmares-competitif.spec.ts`.
 */
async function clearOwnTableaux(userId: string): Promise<void> {
  await db.deleteFrom('tableaux').where('user_id', '=', userId).execute();
}

function rowIndex(rows: string[], name: string): number {
  const index = rows.findIndex((row) => row.includes(name));
  expect(index, `aucune ligne « ${name} » dans la salle`).toBeGreaterThanOrEqual(0);

  if (index < 0) {
    throw new Error(`aucune ligne « ${name} » dans la salle`);
  }

  return index;
}

test('palmarès — deux tableaux soumis, un classement, un score figé', async ({ page }) => {
  const cards = await collection(page);

  const region = pickCard(
    cards,
    (card) => card.category === 'REGION' && card.refCode === REGION_CODE,
    `Région ${REGION_CODE}`,
  );
  const departementAligne = pickCard(
    cards,
    (card) => card.category === 'DEPARTEMENT' && card.refCode === DEPARTEMENT_ALIGNE,
    `Département ${DEPARTEMENT_ALIGNE}`,
  );
  const departementDisperse = pickCard(
    cards,
    (card) => card.category === 'DEPARTEMENT' && card.refCode === DEPARTEMENT_DISPERSE,
    `Département ${DEPARTEMENT_DISPERSE}`,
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

  // 1. Le tableau aligné valide les trois liens ; le dispersé n'en valide que
  //    deux au mieux, puisque son département n'est pas celui de la commune.
  //    Même région, même commune, même rue : la seule différence est le lien
  //    département → commune, donc le multiplicateur du serveur.
  //
  //    Avant de soumettre, on efface les tableaux du joueur : la salle classe le
  //    **meilleur** tableau, donc un tableau laissé par un cas précédent, de
  //    score supérieur, coifferait l'aligné et fausserait l'assertion du §3.
  const me = await currentUserId(page);
  await clearOwnTableaux(me);

  const aligne = await submit(page, {
    name: ALIGNE,
    regionCardId: region.id,
    departementCardId: departementAligne.id,
    communeCardId: commune.id,
    rueCardId: rue.id,
  });
  const disperse = await submit(page, {
    name: DISPERSE,
    regionCardId: region.id,
    departementCardId: departementDisperse.id,
    communeCardId: commune.id,
    rueCardId: rue.id,
  });

  expect(
    aligne.total,
    'le tableau aligné doit valider strictement plus de liens que le dispersé',
  ).toBeGreaterThan(disperse.total);

  // 2. Le classement ne bouge pas entre deux lectures : même semaine, mêmes
  //    rangs, mêmes tableaux. C'est le critère qui interdit un tri côté
  //    navigateur et un `ORDER BY` non total côté serveur.
  const firstRead = await readPalmares(page);
  const secondRead = await readPalmares(page);

  expect(secondRead.week).toBe(firstRead.week);
  expect(secondRead.items.map((item) => [item.rank, item.tableauId])).toEqual(
    firstRead.items.map((item) => [item.rank, item.tableauId]),
  );

  assertRanking(firstRead);

  // 3. Une entrée par joueur : le serveur retient le **meilleur** tableau
  //    éligible, donc la seconde soumission du même joueur n'est pas classée à
  //    part. C'est la règle du §2.5, et le total de la salle compte des joueurs.
  const mine = firstRead.items.filter((item) => item.player.id === me);
  expect(mine.length, 'un joueur ne peut occuper qu’une entrée').toBe(1);

  const itemAligne = mine[0];
  expect(itemAligne, 'la soumission du joueur doit être classée').toBeDefined();
  if (itemAligne === undefined) {
    throw new Error('la soumission du joueur est absente du classement');
  }

  expect(itemAligne.tableauId, 'la salle retient le meilleur tableau du joueur').toBe(aligne.id);
  expect(
    itemAligne.score,
    'le classement doit porter le score de la soumission, jamais un recalcul',
  ).toBe(aligne.total);
  expect(
    firstRead.items.some((item) => item.tableauId === disperse.id),
    'la seconde soumission d’un même joueur ne doit pas être classée à part',
  ).toBe(false);
  expect(new Set(firstRead.items.map((item) => item.player.id)).size).toBe(firstRead.total);

  // 4. La salle affiche ce que le serveur a classé : semaine, score, et une
  //    seule ligne pour le joueur.
  await page.goto('/palmares');
  await expect(page.getByRole('heading', { name: 'Le Palmarès' })).toBeVisible();
  await expect(page.getByText(new RegExp(`^Semaine ${firstRead.week}\\b`)).first()).toBeVisible();

  const beforeReload = await displayedRow(page, aligne.total);

  // Un second rendu, complet, ne déplace ni le contenu ni le nombre : le score
  // est figé en base, pas recalculé à l'affichage.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Le Palmarès' })).toBeVisible();

  const afterReload = await displayedRow(page, aligne.total);

  expect(afterReload, 'la ligne témoin doit être identique après rechargement').toBe(beforeReload);

  await test.info().attach('palmares', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });

  // 5. La ligne classée lie son propre cartel. Un `href` présent ne prouve rien :
  //    on demande la destination. `/card/$cardId` est une route du SPA, dont le
  //    repli de navigation répond 200 même quand la carte est illisible ; la
  //    seule preuve est `/api/v1/cards/:id`, qui refuse `CARD_NOT_VISIBLE` sur la
  //    carte d'un tiers.
  const rows = weekList(page).locator('ol > li');
  const rendered = await rows.count();
  expect(rendered, 'la salle doit rendre au moins la ligne du joueur').toBeGreaterThan(0);
  expect(
    firstRead.items.length,
    'le classement doit contenir au moins les lignes rendues',
  ).toBeGreaterThanOrEqual(rendered);

  expect(
    itemAligne.rank,
    `la ligne du joueur doit figurer dans les lignes rendues (rang ${itemAligne.rank})`,
  ).toBeLessThanOrEqual(rendered);

  const ownRow = rows.nth(itemAligne.rank - 1);
  expect(
    await ownRow.textContent(),
    `la ligne du rang ${itemAligne.rank} doit être « ${ALIGNE} »`,
  ).toContain(itemAligne.name);

  const href = await ownRow.locator('a[href*="/card/"]').first().getAttribute('href');
  expect(href, 'la ligne du joueur doit lier son propre cartel').not.toBeNull();
  const cardId = (href ?? '').match(/\/card\/([^/?#]+)/)?.[1];
  expect(cardId, 'lien de cartel illisible sur la ligne du joueur').toBeTruthy();
  const response = await page.request.get(`/api/v1/cards/${cardId ?? ''}`);
  expect(response.ok(), 'le cartel de la ligne du joueur doit répondre 200').toBe(true);

  // 6. Les règles de la salle sur *toutes* les lignes rendues, pas seulement sur
  //    la témoin : une carte d'un autre joueur n'est pas lisible, donc elle ne se
  //    lie pas ; une vitrine privée répond 404 par dessein, donc elle ne se lie
  //    pas non plus. La charge utile de référence est celle de la salle.
  let foreignRendered = 0;
  for (let index = 0; index < rendered; index += 1) {
    const row = rows.nth(index);
    const item = firstRead.items[index];
    expect(item, `aucune entrée serveur pour la ligne ${index + 1}`).toBeDefined();
    if (item === undefined) continue;

    expect(
      await row.textContent(),
      `la ligne ${index + 1} doit correspondre au rang ${item.rank}`,
    ).toContain(item.name);

    const cardLinks = await row.locator('a[href*="/card/"]').count();
    const playerLinks = await row.locator('a[href*="/players/"]').count();

    if (!item.yours) {
      foreignRendered += 1;
      expect(cardLinks, `le rang ${item.rank} ne doit pas lier le cartel d'un autre joueur`).toBe(
        0,
      );
    }
    expect(
      playerLinks,
      `le rang ${item.rank} doit ${item.player.profilePublic ? 'lier' : 'ne pas lier'} sa vitrine`,
    ).toBe(item.player.profilePublic ? 1 : 0);
  }
  console.log(`[e2e] entrées étrangères classées : ${foreignRendered}`);
});
