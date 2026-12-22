import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../fixtures/test';

// Phase 35 « L'Atlas » — la carte des possessions.
//
// La salle descend de la France entière au département, puis à la commune. La
// carte n'est jamais seule : une table équivalente porte le même contenu, et
// c'est elle que lisent le clavier et les lecteurs d'écran. Les cas ci-dessous
// regardent ce contrat jouer, pas seulement compiler.
//
// La fixture `e2e-seed.ts` sème deux régions (`E2E-R1`, `E2E-R2`), deux
// départements (`E2E-D1`, `E2E-D2`) et six communes par département, toutes
// pourvues d'un `path_d` : le nombre de tracés égale donc toujours le nombre de
// lignes de la table nationale. Les communes sont **imbriquées** dans le
// quadrilatère de leur département, comme dans le référentiel de production —
// sans quoi le cadre du département, calculé sur sa bbox, les exclurait. Depuis
// la phase 50, `drom-fixture.ts` ajoute un groupe d'outre-mer (une région, un
// département, deux communes), rendu dans un encart : les tracés de l'encart
// comptent donc aussi, et le niveau national annonce trois régions et trois
// départements.

const TABLE_NAME = 'Table équivalente de la carte';
const NATIONAL_STATUS = /^Niveau national : 3 régions et 3 départements\.$/;
const ENTITY_PATH = 'svg path[data-entity-code]';

function equivalentTable(page: Page): Locator {
  return page.getByRole('table', { name: TABLE_NAME });
}

function levelTitle(page: Page): Locator {
  return page.getByRole('heading', { level: 2 });
}

function statusLine(page: Page): Locator {
  return page.getByRole('status');
}

async function openDepartementA(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Ouvrir les communes : Département E2E A' }).click();
  await expect(levelTitle(page)).toHaveText('Département E2E A');
}

test('atlas — la table équivalente est complète', async ({ page }) => {
  await page.goto('/atlas');
  await expect(page.getByRole('heading', { level: 1, name: "L'Atlas" })).toBeVisible();

  const table = equivalentTable(page);
  await expect(table).toBeVisible();

  // La carte et sa table disent la même chose : un tracé, une ligne.
  const rows = table.locator('tbody tr');
  const paths = page.locator(ENTITY_PATH);
  await expect(paths.first()).toBeVisible();
  expect(await rows.count()).toBe(await paths.count());

  // Le SVG est purement décoratif : aucun texte, ni `<title>`, ni `<desc>`.
  const svg = page.locator('figure svg');
  expect(await svg.evaluate((node) => node.textContent)).toBe('');
  expect(await svg.locator('title, desc').count()).toBe(0);

  // Trois colonnes par ligne : Entité, Possession, Couverture.
  const rowCount = await rows.count();
  for (let index = 0; index < rowCount; index += 1) {
    await expect(rows.nth(index).locator('th, td')).toHaveCount(3);
  }

  await expect(statusLine(page)).toHaveText(NATIONAL_STATUS);
});

test('atlas — la descente région → département → commune', async ({ page }) => {
  await page.goto('/atlas');
  const table = equivalentTable(page);
  await expect(table).toBeVisible();

  // Niveau national : régions puis départements dans la même table.
  await expect(table.getByRole('row', { name: /Région E2E A/ })).toBeVisible();
  await expect(table.getByRole('row', { name: /Département E2E A/ })).toBeVisible();

  await openDepartementA(page);

  // Le titre de niveau prend le focus à chaque descente : le clavier ne se perd
  // pas dans un SVG qui n'est pas focusable.
  await expect(levelTitle(page)).toBeFocused();
  // La phrase est « Département <nom> : … » et la fixture s'appelle déjà
  // « Département E2E A » : on asserte les faits (niveau, volume, couverture)
  // plutôt que le libellé doublé qu'un gabarit collé au nom produirait.
  const status = statusLine(page);
  await expect(status).toContainText('Département E2E A');
  await expect(status).toContainText(/\b6 communes\b/);
  await expect(status).toContainText(/\d+ couvertes?\b/);

  const rows = table.locator('tbody tr');
  await expect(rows).toHaveCount(6);

  // La carte rend désormais les communes de `E2E-D1`, pas les régions.
  const codes = await page
    .locator(ENTITY_PATH)
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-entity-code')));
  expect(codes).toHaveLength(6);
  expect(codes.every((code) => code?.startsWith('E2E-C-'))).toBe(true);

  // Remontée : le bouton de retour vit dans la figure de la carte, au même
  // niveau qu'elle, jamais dans l'en-tête au-dessus du titre.
  const backButton = page
    .locator('figure')
    .getByRole('button', { name: 'Revenir à la France entière' });
  await expect(backButton).toBeVisible();
  const nationalBack = page.getByRole('button', { name: 'Revenir à la France entière' });
  await expect(nationalBack).toHaveCount(1);
  nationalBack.click();
  await expect(levelTitle(page)).toHaveText('La France entière');
  await expect(table.getByRole('row', { name: /Région E2E A/ })).toBeVisible();
  await expect(table.getByRole('row', { name: /Département E2E A/ })).toBeVisible();
  await expect(statusLine(page)).toHaveText(NATIONAL_STATUS);
});

test('atlas — la commune mène au Cadastre', async ({ page }) => {
  await page.goto('/atlas');
  await expect(equivalentTable(page)).toBeVisible();
  await openDepartementA(page);

  // Depuis la phase 52, le nom de la commune **sélectionne** sur la carte : c'est
  // le lien « Cadastre » de la colonne de couverture qui navigue, comme aux
  // niveaux national et région. La destination n'a donc pas bougé.
  await page
    .getByRole('link', { name: /Voir la commune au Cadastre/ })
    .first()
    .click();

  // `commune` est un point d'entrée du Cadastre : il est consommé à l'arrivée et
  // remplacé par `q`. Le code INSEE doit donc survivre dans la recherche.
  await expect(page).toHaveURL(/\/collection\?q=E2E-C-[^&]+$/);
  const code = new URL(page.url()).searchParams.get('q') ?? '';
  expect(code, 'Le code INSEE a disparu de la requête').toMatch(/^E2E-C-/);
  await expect(page.getByRole('searchbox', { name: 'Recherche' })).toHaveValue(code);
});

test('atlas — cliquer une commune la sélectionne et la nomme', async ({ page }) => {
  // La carte du département est un carré aussi large que la colonne de contenu :
  // sur un viewport de bureau par défaut, son centre tombe sous la ligne de
  // flottaison et Playwright refuse d'y cliquer. On lui donne de la hauteur.
  await page.setViewportSize({ width: 1280, height: 1600 });
  // Sonde : écrire l'adresse ne doit pas rejouer la requête du département.
  const detailRequests: string[] = [];
  page.on('request', (request) => {
    if (/\/api\/v1\/atlas\/departements\//.test(request.url())) detailRequests.push(request.url());
  });
  await page.goto('/atlas');
  await expect(equivalentTable(page)).toBeVisible();
  await openDepartementA(page);

  const communePath = page.locator('svg path[data-entity-code="E2E-C-RARE-0"]');
  await expect(communePath).toBeAttached();
  await expect(communePath).not.toHaveAttribute('data-selected', 'true');
  // Le tracé est armé : c'est ce curseur qui dit au joueur qu'il peut cliquer.
  await expect(communePath).toHaveCSS('cursor', 'pointer');

  // Le remplissage d'avant : l'anneau ne doit pas l'écraser, la possession reste lisible.
  const fillBefore = await communePath.evaluate((node) => getComputedStyle(node).fill);

  // Les communes sont imbriquées dans le cadre de leur département, donc le
  // tracé est entièrement dans le viewBox du zoom : un vrai clic au pointeur
  // est possible, et c'est lui qu'on éprouve (plus de `dispatchEvent`).
  const loadsBefore = detailRequests.length;
  await communePath.click();

  // Le clic **écrit l'adresse** : la sélection est un paramètre, pas un état local.
  await expect(page).toHaveURL(/[?&]commune=E2E-C-RARE-0$/);
  expect(
    detailRequests.length,
    'Cliquer une commune ne doit pas rejouer la requête du département',
  ).toBe(loadsBefore);

  await expect(communePath).toHaveAttribute('data-selected', 'true');
  const selectedStyle = await communePath.evaluate((node) => {
    const style = getComputedStyle(node);
    return { fill: style.fill, strokeWidth: Number.parseFloat(style.strokeWidth) };
  });
  expect(selectedStyle.fill, 'La sélection ne change pas le remplissage').toBe(fillBefore);
  expect(selectedStyle.strokeWidth, 'L’anneau doit être lisible').toBeGreaterThanOrEqual(3.5);

  // La ligne de statut nomme la commune, avec l'état que la carte porte déjà.
  const selection = page.getByRole('status').filter({ hasText: 'Commune sélectionnée' });
  await expect(selection).toContainText('Commune E2E RARE 0');
  const possession = await communePath.getAttribute('data-possession');
  await expect(selection).toContainText(possession === 'true' ? /possédée/ : /manquante/);

  // La ligne de la table suit la carte : même commune, même état.
  const row = equivalentTable(page).getByRole('row', { name: /Commune E2E RARE 0/ });
  await expect(row).toHaveAttribute('aria-current', 'true');
  await expect(row.getByRole('button', { name: /Commune E2E RARE 0/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // Le Cadastre reste un lien distinct, et il porte bien le code de la commune.
  await expect(selection.getByRole('link', { name: 'Cadastre' })).toHaveAttribute(
    'href',
    /\/collection\?commune=E2E-C-RARE-0$/,
  );

  // Un second clic — cette fois sur le nom, dans la table — retire la sélection :
  // le tracé, la ligne, le statut — et le paramètre d'adresse — s'éteignent.
  await row.getByRole('button', { name: /Commune E2E RARE 0/ }).click();
  await expect(communePath).not.toHaveAttribute('data-selected', 'true');
  await expect(row).not.toHaveAttribute('aria-current', 'true');
  await expect(page.getByRole('status').filter({ hasText: 'Commune sélectionnée' })).toHaveCount(0);
  const afterRemoval = new URL(page.url()).searchParams;
  expect(afterRemoval.has('commune'), 'Le clic doit retirer `commune` de l’adresse').toBe(false);
  expect(afterRemoval.get('departement'), 'Le niveau, lui, reste écrit').toBe('E2E-D1');

  // Le changement de niveau remet aussi la sélection à zéro.
  await row.getByRole('button', { name: /Commune E2E RARE 0/ }).click();
  await expect(communePath).toHaveAttribute('data-selected', 'true');
  await expect(page).toHaveURL(/[?&]commune=E2E-C-RARE-0$/);
  await page.getByRole('button', { name: 'Revenir à la France entière' }).click();
  await expect(levelTitle(page)).toHaveText('La France entière');
  await expect(page).not.toHaveURL(/commune=/);
  await openDepartementA(page);
  await expect(page).not.toHaveURL(/commune=/);
  await expect(page.locator('svg path[data-selected="true"]')).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Commune sélectionnée' })).toHaveCount(0);
});

test('atlas — cliquer une commune dans la table ne remonte pas la page', async ({ page }) => {
  // Le défaut signalé : chaque clic écrit `commune` dans l'adresse, et une
  // navigation TanStack Router remet le défilement à zéro par défaut. La table
  // des communes vit sous la carte : cliquer une ligne renvoyait le joueur en
  // haut de page. `resetScroll: false` doit garder la position.
  await page.goto('/atlas?departement=E2E-D1');
  const table = equivalentTable(page);
  await expect(table).toBeVisible();

  const row = table.getByRole('row', { name: /Commune E2E RARE 0/ });
  await row.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  // La table est bien sous la ligne de flottaison : sans défilement, il n'y a
  // rien à prouver.
  expect(before, 'La table doit être atteinte par défilement').toBeGreaterThan(0);

  await row.getByRole('button', { name: /Commune E2E RARE 0/ }).click();

  await expect(page).toHaveURL(/[?&]commune=E2E-C-RARE-0$/);
  const after = await page.evaluate(() => window.scrollY);
  // Tolérance de quelques pixels : le rendu peut réancrer le défilement sur la
  // ligne sélectionnée, jamais le remettre à zéro.
  expect(Math.abs(after - before), `Défilement ${before} → ${after}`).toBeLessThanOrEqual(4);
});

test('atlas — cliquer une commune sur la carte ne remonte pas la page', async ({ page }) => {
  // Même garde sur le tracé : la carte est en haut, donc la position attendue
  // reste 0, mais le clic écrit lui aussi `commune` dans l'adresse.
  await page.setViewportSize({ width: 1280, height: 1600 });
  await page.goto('/atlas?departement=E2E-D1');
  const communePath = page.locator('svg path[data-entity-code="E2E-C-RARE-0"]');
  await expect(communePath).toBeAttached();
  // Playwright amène lui-même une cible hors champ dans la fenêtre avant de
  // cliquer : mesurer la position avant ce défilement rendait l'écart égal à
  // celui de la mise en vue, et non au report du routeur. La cible est donc
  // posée dans le champ d'abord, et l'assertion porte sur le clic seul.
  await communePath.scrollIntoViewIfNeeded();

  const before = await page.evaluate(() => window.scrollY);
  await communePath.click();

  await expect(page).toHaveURL(/[?&]commune=E2E-C-RARE-0$/);
  const after = await page.evaluate(() => window.scrollY);
  expect(Math.abs(after - before), `Défilement ${before} → ${after}`).toBeLessThanOrEqual(4);
});

test('atlas — changer de niveau ne remonte pas la page sur mobile', async ({ page }) => {
  // E40 : le titre de niveau reprend le focus à chaque descente et remontée.
  // Sans `preventScroll`, ce focus ramenait le viewport en haut de page alors
  // que la ligne cliquée vit sous la carte.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/atlas');
  const table = equivalentTable(page);
  await expect(table).toBeVisible();

  const scrollBefore = async (): Promise<number> => page.evaluate(() => window.scrollY);
  const expectScroll = (before: number, after: number, step: string): void => {
    expect(Math.abs(after - before), `Défilement ${step} ${before} → ${after}`).toBeLessThanOrEqual(
      4,
    );
  };

  // Descente nationale → région.
  const regionButton = table.getByRole('button', {
    name: 'Ouvrir les départements : Région E2E A',
  });
  await regionButton.scrollIntoViewIfNeeded();
  const beforeRegion = await scrollBefore();
  expect(beforeRegion, 'La table doit être atteinte par défilement').toBeGreaterThan(0);
  await regionButton.click();
  await expect(levelTitle(page)).toHaveText('Région E2E A');
  await expect(levelTitle(page)).toBeFocused();
  const afterRegion = await scrollBefore();
  expectScroll(beforeRegion, afterRegion, 'région');

  // Descente région → département.
  const departementButton = equivalentTable(page).getByRole('button', {
    name: 'Ouvrir les communes : Département E2E A',
  });
  await departementButton.scrollIntoViewIfNeeded();
  const beforeDepartement = await scrollBefore();
  expect(beforeDepartement).toBeGreaterThan(0);
  await departementButton.click();
  await expect(levelTitle(page)).toHaveText('Département E2E A');
  await expect(levelTitle(page)).toBeFocused();
  const afterDepartement = await scrollBefore();
  expectScroll(beforeDepartement, afterDepartement, 'département');

  // Commune sélectionnée dans la table, puis remontée vers la région et la France.
  const communeRow = equivalentTable(page).getByRole('row', {
    name: /Commune E2E RARE 0/,
  });
  await communeRow.scrollIntoViewIfNeeded();
  const beforeCommune = await scrollBefore();
  await communeRow.getByRole('button', { name: /Commune E2E RARE 0/ }).click();
  await expect(page).toHaveURL(/[?&]commune=E2E-C-RARE-0$/);
  const afterCommune = await scrollBefore();
  expectScroll(beforeCommune, afterCommune, 'commune');

  // Le bouton de retour vit dans la figure de la carte : on déclenche son clic
  // sans le ramener dans le champ, pour ne mesurer que le focus du titre.
  const backToRegion = page.getByRole('button', { name: 'Revenir à la région Région E2E A' });
  await backToRegion.evaluate((node) => (node as HTMLElement).click());
  await expect(levelTitle(page)).toHaveText('Région E2E A');
  await expect(levelTitle(page)).toBeFocused();
  const afterBackRegion = await scrollBefore();
  expectScroll(afterCommune, afterBackRegion, 'retour région');

  const backToNational = page.getByRole('button', { name: 'Revenir à la France entière' });
  await backToNational.evaluate((node) => (node as HTMLElement).click());
  await expect(levelTitle(page)).toHaveText('La France entière');
  await expect(levelTitle(page)).toBeFocused();
  const afterBackNational = await scrollBefore();
  expectScroll(afterCommune, afterBackNational, 'retour national');
});

test('atlas — le département mène au Cadastre', async ({ page }) => {
  await page.goto('/atlas');
  const table = equivalentTable(page);
  await expect(table).toBeVisible();

  const row = table.getByRole('row', { name: /Département E2E A/ });
  await expect(row).toHaveCount(1);
  await row.getByRole('link', { name: /Voir les cartes au Cadastre/ }).click();

  // Le Cadastre n'a plus de filtre département : le lien pose une recherche par code.
  // `E2E-D1` est le code de référence du département possédé, que `q` retrouve.
  await expect(page).toHaveURL(/\/collection\?q=E2E-D1$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Ma collection' })).toBeVisible();
});

test('atlas — une région et un département n’ont pas le même style', async ({ page }) => {
  await page.goto('/atlas');
  await expect(equivalentTable(page)).toBeVisible();

  const region = page.locator('svg path[data-entity-kind="region"]').first();
  const departement = page.locator('svg path[data-entity-kind="departement"]').first();
  await expect(region).toBeAttached();
  await expect(departement).toBeAttached();

  // Les attributs ne prouvent rien : c'est le rendu calculé qui distingue les
  // deux niveaux, donc on lit `getComputedStyle`, pas `getAttribute`.
  const styleOf = (locator: Locator) =>
    locator.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        fill: style.fill,
        fillOpacity: style.fillOpacity,
        stroke: style.stroke,
        strokeWidth: style.strokeWidth,
      };
    });

  const regionStyle = await styleOf(region);
  const departementStyle = await styleOf(departement);

  // La région est un contour : aucun aplat.
  expect(regionStyle.fill, 'Une région ne doit pas porter d’aplat').toBe('none');
  // Le département porte un fond coloré, donc un `fill` réel et différent.
  expect(departementStyle.fill, 'Un département doit porter un fond coloré').not.toBe('none');
  expect(departementStyle.fill).not.toBe(regionStyle.fill);

  // Les deux contours sont tracés : ni l'un ni l'autre ne disparaît.
  expect(Number.parseFloat(regionStyle.strokeWidth)).toBeGreaterThan(0);
  expect(Number.parseFloat(departementStyle.strokeWidth)).toBeGreaterThan(0);
  expect(regionStyle.stroke).not.toBe('none');
  expect(departementStyle.stroke).not.toBe('none');
});

test('atlas — le clic d’un département fait ce que fait sa ligne de table', async ({ page }) => {
  await page.goto('/atlas');
  const table = equivalentTable(page);
  await expect(table).toBeVisible();

  // Référence : le chemin accessible, la ligne de table.
  await openDepartementA(page);
  // Attendre la fin du chargement du détail : sinon le statut lu serait
  // « Chargement des communes… », et la comparaison dépendrait d'un cache.
  await expect(statusLine(page)).toContainText(/\b6 communes\b/);
  const statusFromTable = ((await statusLine(page).textContent()) ?? '').trim();
  const codesFromTable = await page
    .locator(ENTITY_PATH)
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-entity-code')));
  await expect(table.locator('tbody tr')).toHaveCount(6);

  // Remontée, puis la même ouverture depuis la carte seule.
  await page.getByRole('button', { name: 'Revenir à la France entière' }).click();
  await expect(levelTitle(page)).toHaveText('La France entière');

  await page.locator('svg path[data-entity-kind="departement"][data-entity-code="E2E-D1"]').click();

  // Même état : même titre, même statut, mêmes communes rendues.
  await expect(levelTitle(page)).toHaveText('Département E2E A');
  await expect(levelTitle(page)).toBeFocused();
  await expect(equivalentTable(page).locator('tbody tr')).toHaveCount(6);
  await expect(statusLine(page)).toContainText(/\b6 communes\b/);
  expect(((await statusLine(page).textContent()) ?? '').trim()).toBe(statusFromTable);
  expect(
    await page
      .locator(ENTITY_PATH)
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-entity-code'))),
  ).toEqual(codesFromTable);
});

test('atlas — /assemblage redirige vers /atlas en gardant la recherche', async ({ page }) => {
  await page.goto('/assemblage?departement=E2E-D1');

  await expect(page).toHaveURL(/\/atlas\?departement=E2E-D1$/);
  await expect(page.getByRole('heading', { level: 1, name: "L'Atlas" })).toBeVisible();

  // Le teaser de la phase 34 a disparu avec la salle qu'il annonçait.
  await expect(page.getByText('Bientôt disponible')).toHaveCount(0);
});

// Phase 51 « l'Atlas ouvre la région » — la descente à trois niveaux.
//
// Une région possédée garde son filet de laiton ; un département ou une commune
// possédés portent désormais un fond doré clair, donc la possession se lit à
// l'aplat et non plus seulement au filet. Entrer dans une région cadre ses
// départements, entrer dans un département cadre ses communes. La table
// équivalente suit chaque niveau : c'est elle qui porte le chemin accessible.
//
// La possession vient des cartes du compte et le banc en gratte un ticket :
// `E2E-C-COMMUNE-0` peut donc être possédée. Les cas ci-dessous lisent la
// contre-épreuve **dans le DOM** (`data-possession="false"`) au lieu de la
// supposer libre.

test('atlas — la région s’ouvre sur ses départements', async ({ page }) => {
  await page.goto('/atlas');
  const table = equivalentTable(page);
  await expect(table).toBeVisible();

  await page.getByRole('button', { name: 'Ouvrir les départements : Région E2E A' }).click();

  // Le titre du niveau prend le focus : même règle que la descente départementale.
  await expect(levelTitle(page)).toHaveText('Région E2E A');
  await expect(levelTitle(page)).toBeFocused();

  const status = statusLine(page);
  await expect(status).toContainText('Région E2E A');
  await expect(status).toContainText(/\b1 département\b/);
  // Pas de `\b` final : `é` n'est pas un caractère de mot pour JavaScript, donc
  // une limite de mot après l'accent ne matcherait jamais.
  await expect(status).toContainText('1 possédé');

  // La table ne montre que la région ouverte : son département, et pas celui de
  // la région voisine.
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await expect(table.getByRole('row', { name: /Département E2E A/ })).toBeVisible();
  await expect(table.getByRole('row', { name: /Département E2E B/ })).toHaveCount(0);

  // La carte ne rend que les départements de la région, et un seul contour : le
  // cadre de la région ouverte.
  const codes = await page
    .locator(ENTITY_PATH)
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-entity-code')));
  expect(codes).toEqual(['E2E-D1']);
  await expect(page.locator('svg path[data-map-outline="true"]')).toHaveCount(1);

  await page.getByRole('button', { name: 'Revenir à la France entière' }).click();
  await expect(levelTitle(page)).toHaveText('La France entière');
  await expect(statusLine(page)).toHaveText(NATIONAL_STATUS);
  await expect(table.getByRole('row', { name: /Région E2E B/ })).toBeVisible();
});

test('atlas — le département possédé porte un fond plus clair', async ({ page }) => {
  await page.goto('/atlas');
  await expect(equivalentTable(page)).toBeVisible();

  // `E2E-D1` est garanti possédé par la fixture du combo.
  const owned = page.locator('svg path[data-entity-kind="departement"][data-entity-code="E2E-D1"]');
  await expect(owned).toHaveAttribute('data-possession', 'true');
  const ownedFill = await owned.evaluate((node) => getComputedStyle(node).fill);
  expect(ownedFill, 'Un département possédé doit porter un aplat').not.toBe('none');

  // Le filet d'un département possédé s'épaissit : 3 px écran, lisibles même
  // très zoomés (`vector-effect: non-scaling-stroke`).
  const ownedStrokeWidth = await owned.evaluate((node) =>
    Number.parseFloat(getComputedStyle(node).strokeWidth),
  );
  expect(ownedStrokeWidth).toBeGreaterThanOrEqual(3);

  // Chaque département non possédé présent est plus sombre, et d'une autre teinte.
  const missingFills = await page
    .locator('svg path[data-entity-kind="departement"][data-possession="false"]')
    .evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).fill));
  for (const missing of missingFills) {
    expect(missing).not.toBe('none');
    expect(missing).not.toBe(ownedFill);
    expect(
      luminanceOf(ownedFill),
      `Le fond possédé (${ownedFill}) doit être plus clair que ${missing}`,
    ).toBeGreaterThan(luminanceOf(missing));
  }

  // Le troisième département du banc peut avoir été tiré par le ticket du compte :
  // la teinte « manquante » est donc aussi lue sur le jeton qu'applique la branche
  // non possédée, ce qui rend l'assertion vraie quel que soit le tirage.
  const missingToken = await resolvedColor(page, '--color-verdigris');
  expect(missingToken).not.toBe(ownedFill);
  expect(luminanceOf(ownedFill)).toBeGreaterThan(luminanceOf(missingToken));
});

test('atlas — au département, le cadre est doré et les communes possédées s’éclairent', async ({
  page,
}) => {
  await page.goto('/atlas');
  await expect(equivalentTable(page)).toBeVisible();
  await openDepartementA(page);

  const outline = page.locator('svg path[data-map-outline="true"]');
  await expect(outline).toHaveCount(1);
  const outlineStyle = await outline.evaluate((node) => {
    const style = getComputedStyle(node);
    return { fill: style.fill, stroke: style.stroke, strokeWidth: style.strokeWidth };
  });
  expect(outlineStyle.fill, 'Le cadre ne doit pas remplir').toBe('none');
  expect(outlineStyle.stroke).not.toBe('none');
  expect(Number.parseFloat(outlineStyle.strokeWidth)).toBeGreaterThanOrEqual(4);

  const styleOf = (locator: Locator) =>
    locator.evaluate((node) => {
      const style = getComputedStyle(node);
      return { fill: style.fill, fillOpacity: Number.parseFloat(style.fillOpacity) };
    });

  // `E2E-C-RARE-0` vient de la fixture ; la contre-épreuve est lue dans le DOM.
  const owned = page.locator('svg path[data-entity-code="E2E-C-RARE-0"]');
  await expect(owned).toHaveAttribute('data-possession', 'true');
  const missing = page.locator('svg path[data-entity-kind="commune"][data-possession="false"]');
  await expect(missing.first()).toBeAttached();

  const ownedStyle = await styleOf(owned);
  const missingStyle = await styleOf(missing.first());
  expect(ownedStyle.fill).not.toBe('none');
  expect(ownedStyle.fill).not.toBe(missingStyle.fill);
  expect(ownedStyle.fillOpacity).toBeGreaterThan(missingStyle.fillOpacity);
});

test('atlas — la descente zoome dans la zone sans reconstruire la carte', async ({ page }) => {
  await page.goto('/atlas');
  await expect(equivalentTable(page)).toBeVisible();

  const svg = page.locator('svg[data-map-frame="metropole"]').first();
  await expect(svg).toHaveAttribute('viewBox', '0 0 1000 1000');

  // Marqueur : s'il survit, le SVG n'a pas été remonté.
  await svg.evaluate((node) => node.setAttribute('data-test-marker', 'same-node'));

  // Sonde : chaque écriture du viewBox pendant la transition.
  await page.evaluate(() => {
    const holder = window as unknown as { __atlasFrames: string[] };
    holder.__atlasFrames = [];
    const node = document.querySelector('svg[data-map-frame="metropole"]');
    if (node === null) return;
    const observer = new MutationObserver(() => {
      const value = node.getAttribute('viewBox');
      if (value !== null) holder.__atlasFrames.push(value);
    });
    observer.observe(node, { attributes: true, attributeFilter: ['viewBox'] });
  });

  await page.getByRole('button', { name: 'Ouvrir les départements : Région E2E A' }).click();
  await expect(levelTitle(page)).toHaveText('Région E2E A');

  // Les tracés du niveau précédent restent dessinés pendant le zoom : sans eux,
  // la carte semblerait se reconstruire. Ils ne portent aucun `data-entity-*`.
  const ghosts = page.locator('svg path[data-ghost="true"]');
  expect(await ghosts.count(), 'La carte précédente doit rester visible').toBeGreaterThan(0);

  // La vue se resserre jusqu'au cadre de la région (et pas seulement un fondu).
  await expect
    .poll(async () =>
      Number.parseFloat((await svg.getAttribute('viewBox'))?.split(/\s+/)[2] ?? 'NaN'),
    )
    .toBeLessThan(200);

  const frames = await page.evaluate(
    () => (window as unknown as { __atlasFrames?: string[] }).__atlasFrames ?? [],
  );
  expect(frames.length, 'Le viewBox doit s’interpoler, pas sauter').toBeGreaterThan(2);

  // Le recadrage reste carré pendant tout le vol : le rendu `meet` ne peut donc
  // pas ajouter de letterbox qui ferait reculer l'échelle perçue.
  const sides = frames.map((frame) => {
    const [, , width, height] = frame.split(/\s+/).map(Number);
    return { width: width ?? 0, height: height ?? 0 };
  });
  expect(
    sides.every(({ width, height }) => Math.abs(width - height) < 0.5),
    'Le recadrage doit rester carré',
  ).toBe(true);

  // La largeur ne doit jamais remonter : c'est le « dézoom avant rezoom ».
  expect(
    sides.every(
      ({ width }, index) => index === 0 || width <= (sides[index - 1]?.width ?? 0) + 0.01,
    ),
    'Le zoom ne doit jamais reculer',
  ).toBe(true);

  await expect(svg).toHaveAttribute('data-test-marker', 'same-node');

  // Une fois le cadre posé, les fantômes ont disparu.
  await expect(ghosts).toHaveCount(0);
});

test('atlas — sous mouvement réduit, la descente change de cadre sans interpoler', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/atlas');
  await expect(equivalentTable(page)).toBeVisible();

  await page.evaluate(() => {
    const holder = window as unknown as { __atlasFrames: string[] };
    holder.__atlasFrames = [];
    const node = document.querySelector('svg[data-map-frame="metropole"]');
    if (node === null) return;
    const observer = new MutationObserver(() => {
      const value = node.getAttribute('viewBox');
      if (value !== null) holder.__atlasFrames.push(value);
    });
    observer.observe(node, { attributes: true, attributeFilter: ['viewBox'] });
  });

  await page.getByRole('button', { name: 'Ouvrir les départements : Région E2E A' }).click();
  await expect(levelTitle(page)).toHaveText('Région E2E A');

  // Le cadre change, mais d'un coup : au plus une écriture, aucune interpolation.
  await expect
    .poll(async () =>
      Number.parseFloat(
        (await page.locator('svg[data-map-frame]').first().getAttribute('viewBox'))?.split(
          /\s+/,
        )[2] ?? 'NaN',
      ),
    )
    .toBeLessThan(200);
  const frames = await page.evaluate(
    () => (window as unknown as { __atlasFrames?: string[] }).__atlasFrames ?? [],
  );
  expect(frames.length, 'Aucune interpolation sous mouvement réduit').toBeLessThanOrEqual(1);
});

test.describe('atlas — 320 px', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('atlas — aucun débordement ni texte sous 10 px', async ({ page }) => {
    await page.goto('/atlas');
    await expect(equivalentTable(page)).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, 'Débordement horizontal à 320 px').toBeLessThanOrEqual(0);

    // Le plus petit texte visible vit dans le contenu de la salle, pas dans la
    // coquille : on marche `main`, en sautant ce qui ne rend pas de texte.
    const offenders = await page.evaluate(() => {
      const skipped = new Set(['SCRIPT', 'STYLE', 'SVG', 'PATH', 'TITLE', 'DESC']);

      // Étiquette du texte trop petit, ou null si le nœud n'en porte pas.
      const tooSmallLabel = (element: Element): string | null => {
        if (skipped.has(element.tagName)) return null;
        const size = Number.parseFloat(getComputedStyle(element).fontSize);
        if (!Number.isFinite(size)) return null;
        if (size >= 10) return null;
        return `${element.tagName} à ${size} px`;
      };

      const main = document.querySelector('main');
      if (main === null) return ['aucun <main> à mesurer'];

      const tooSmall: string[] = [];
      for (const element of Array.from(main.querySelectorAll('*'))) {
        const label = tooSmallLabel(element);
        if (label !== null) tooSmall.push(label);
      }
      return tooSmall;
    });
    expect(offenders, 'Aucun texte sous 10 px').toEqual([]);
  });
});

test('atlas — le mouvement réduit supprime la transition', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/atlas');

  const first = page.locator(ENTITY_PATH).first();
  await expect(first).toBeAttached();

  const transition = await first.evaluate((node) => getComputedStyle(node).transitionProperty);
  expect(transition).toBe('none');
});

/** Canal sRGB (0–255) vers sa luminance linéaire, formule WCAG 2.x. */
function linearChannel(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminanceOf(color: string): number {
  const match = /rgba?\(([^)]+)\)/.exec(color);
  const body = match?.[1];
  if (body === undefined) throw new Error(`Couleur illisible : ${color}`);
  const channels = body
    .split(/[,\s/]+/)
    .filter((part) => part !== '')
    .slice(0, 3)
    .map(Number);
  const [red, green, blue] = channels;
  if (red === undefined || green === undefined || blue === undefined) {
    throw new Error(`Couleur incomplète : ${color}`);
  }
  return 0.2126 * linearChannel(red) + 0.7152 * linearChannel(green) + 0.0722 * linearChannel(blue);
}

function contrastRatio(first: number, second: number): number {
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Résout un jeton de `styles.css` en `rgb(...)`, la forme que lit `luminanceOf` :
 * la sonde force le navigateur à normaliser la valeur déclarée.
 */
async function resolvedColor(page: Page, variable: string): Promise<string> {
  return page.evaluate((name) => {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const probe = document.createElement('span');
    probe.style.color = value;
    document.body.append(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return resolved;
  }, variable);
}

test('atlas — le filet de laiton est lisible sur la carte', async ({ page }) => {
  await page.goto('/atlas');
  await expect(equivalentTable(page)).toBeVisible();

  const possessed = page.locator('svg path[data-possession="true"]');
  await expect(page.locator(ENTITY_PATH).first()).toBeAttached();
  const count = await possessed.count();
  expect(
    count,
    'Aucune carte possédée : le filet de laiton ne peut pas être mesuré',
  ).toBeGreaterThan(0);

  const stroke = await possessed.first().evaluate((node) => getComputedStyle(node).stroke);
  const background = await page
    .locator('figure')
    .first()
    .evaluate((figure) => {
      const color = getComputedStyle(figure).backgroundColor;
      const isTransparent = color === 'transparent' || /^rgba\([^)]*,\s*0\)$/.test(color);
      return isTransparent ? getComputedStyle(document.body).backgroundColor : color;
    });

  const ratio = contrastRatio(luminanceOf(stroke), luminanceOf(background));
  expect(
    ratio,
    `Contraste du filet de laiton (${stroke} sur ${background})`,
  ).toBeGreaterThanOrEqual(3);
});

// Phase 52 « la commune du lien profond » — une adresse qui nomme une commune
// doit arriver avec la sélection déjà posée.
//
// Le Cadastre lie chaque carte à l'Atlas ; pour une commune, l'adresse porte son
// code INSEE. Le détail du département arrive dans une seconde requête, donc la
// sélection ne peut pas être posée à l'ouverture : elle se pose après le détail,
// une seule fois, et se lit ensuite exactement comme un clic direct — l'anneau
// sur le tracé, la ligne de statut qui la nomme, la ligne de table surlignée.

test('atlas — une adresse profonde sélectionne la commune', async ({ page }) => {
  // Le tracé des communes est sous la ligne de flottaison d'un viewport de
  // bureau par défaut : on donne de la hauteur pour pouvoir cliquer dessus.
  await page.setViewportSize({ width: 1280, height: 1600 });
  await page.goto('/atlas?departement=E2E-D1&commune=E2E-C-RARE-0');

  await expect(levelTitle(page)).toHaveText('Département E2E A');
  const communePath = page.locator('svg path[data-entity-code="E2E-C-RARE-0"]');
  await expect(communePath).toBeAttached();
  // Aucun clic : la sélection vient de l'adresse.
  await expect(communePath).toHaveAttribute('data-selected', 'true');

  const selection = page.getByRole('status').filter({ hasText: 'Commune sélectionnée' });
  await expect(selection).toContainText('Commune E2E RARE 0');
  const row = equivalentTable(page).getByRole('row', { name: /Commune E2E RARE 0/ });
  await expect(row).toHaveAttribute('aria-current', 'true');
  await expect(row.getByRole('button', { name: /Commune E2E RARE 0/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // La sélection ne se rejoue pas : un clic sur la même commune la retire, et rien
  // ne vient la reposer au rendu suivant.
  await communePath.click();
  await expect(communePath).not.toHaveAttribute('data-selected', 'true');
  await expect(page.getByRole('status').filter({ hasText: 'Commune sélectionnée' })).toHaveCount(0);
  const afterRemoval = new URL(page.url()).searchParams;
  expect(afterRemoval.has('commune'), 'Le clic doit retirer `commune` de l’adresse').toBe(false);
  expect(afterRemoval.get('departement'), 'Le niveau ouvert reste écrit').toBe('E2E-D1');

  // Le lien de région reste celui d'avant : `?region=` seul ouvre la région.
  await page.goto('/atlas?region=E2E-R1');
  await expect(levelTitle(page)).toHaveText('Région E2E A');
});

test('atlas — le Cadastre transmet la commune à l’Atlas', async ({ page }) => {
  await page.goto('/collection?q=E2E-C-RARE-0');

  const row = page.getByRole('row', { name: /Commune E2E RARE 0/ });
  await expect(row).toBeVisible();
  await expect(row.getByRole('link', { name: 'Voir sur la carte' })).toHaveAttribute(
    'href',
    /\/atlas\?.*commune=E2E-C-RARE-0/,
  );
});

// Phase 52 « l'objectif ouvre le département » — le panneau nommait un
// département mais renvoyait au Cadastre, qui ne montre que les cartes
// possédées : y chercher des communes manquantes ne pouvait jamais rien rendre.
// L'action ouvre désormais le département dans L'Atlas (`openDepartement`), et
// « Aller au Relevé » reste le seul chemin vers des cartes neuves. Le panneau ne
// porte aucun lien vers Le Comptoir : on n'y cherche pas une commune manquante.

test('atlas — l’objectif ouvre le département et mène au Relevé', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1600 });
  await page.goto('/atlas');

  const panel = page.getByRole('region', { name: /Prochain palier|Point de départ/ });
  await expect(panel).toBeVisible();

  const openMissing = panel.getByRole('button', { name: 'Voir les communes manquantes' });
  await expect(openMissing).toBeVisible();

  const links = panel.getByRole('link');
  await expect(links).toHaveCount(1);
  await expect(links.first()).toHaveAttribute('href', '/releve');
  await expect(links.first()).toHaveText('Aller au Relevé');

  // Le panneau nomme le département qu'il vise ; c'est **celui-là** que l'action
  // doit ouvrir. L'assertion ne présume plus un code métropolitain : le compte du
  // banc possède parfois une commune d'outre-mer (`E2E-OM-C1`, tirée par un
  // ticket du `global-setup`), et `E2E-OM-D1` — 1 commune possédée sur 2 — est
  // alors l'objectif légitime, plus proche de la complétude que `E2E-D1`.
  const sentence = (await panel.locator('p').first().textContent()) ?? '';
  const target =
    sentence.match(/Prochain palier : \d+ % de (.+?) — \d+ \/ \d+ communes?\./)?.[1] ?? '';
  expect(target, 'Le panneau doit nommer le département visé').not.toBe('');

  await openMissing.click();

  const params = new URL(page.url()).searchParams;
  expect(params.get('departement'), 'L’action ouvre un département du banc').toMatch(
    /^E2E-(?:OM-)?D\d+$/,
  );
  await expect(levelTitle(page)).toHaveText(target);
  // La table du département est celle qui dit « Manquante », là où le Cadastre
  // ne montre que le possédé.
  await expect(equivalentTable(page).getByText('Manquante').first()).toBeVisible();
});

// Phase 52 « L'Atlas au doigt » — les filets s'affinent sous `md` et le geste
// pilote la carte : deux doigts pincent, un doigt glisse, un double appui
// resserre. Le `viewBox` est écrit directement sur le SVG, donc un appui sur une
// commune doit continuer à sélectionner exactement comme avant.
//
// Le double appui vise un **coin vide** du cadre : au centre de la carte, le
// premier appui ouvrirait un département, changerait de niveau et remettrait le
// zoom à zéro — le cas ne prouverait plus rien sur le geste.

test.describe('atlas — le doigt pilote la carte', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  async function mapBox(
    page: Page,
  ): Promise<{ x: number; y: number; width: number; height: number }> {
    const svg = page.locator('svg[data-map-frame="metropole"]').first();
    // `touchscreen.tap` ne défile pas : sur un téléphone, la carte est sous la
    // ligne de flottaison, donc il faut l'amener à l'écran avant de viser un point.
    await svg.scrollIntoViewIfNeeded();
    const box = await svg.boundingBox();
    expect(box, 'La carte doit être mesurable').not.toBeNull();
    if (box === null) throw new Error('Carte introuvable');
    return box;
  }

  function viewBoxWidth(page: Page): Promise<number> {
    return page
      .locator('svg[data-map-frame="metropole"]')
      .first()
      .evaluate((node) =>
        Number.parseFloat(node.getAttribute('viewBox')?.split(/\s+/)[2] ?? 'NaN'),
      );
  }

  test('atlas — le double appui zoome et « Recentrer la carte » restaure le cadre', async ({
    page,
  }) => {
    await page.goto('/atlas');
    await expect(equivalentTable(page)).toBeVisible();
    await expect(levelTitle(page)).toHaveText('La France entière');

    const svg = page.locator('svg[data-map-frame="metropole"]').first();
    await expect(svg).toHaveAttribute('viewBox', '0 0 1000 1000');
    const box = await mapBox(page);

    const x = box.x + box.width * 0.04;
    const y = box.y + box.height * 0.5;
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);

    // Le recadrage est animé (480 ms) : `toBeLessThan` seul se satisfait d'une
    // frame intermédiaire, donc on attend l'arrivée exacte avant de conclure.
    await expect
      .poll(() => viewBoxWidth(page), { message: 'Le double appui zoome de moitié' })
      .toBeCloseTo(500, 0);

    // Rien n'a été ouvert ni sélectionné : le coin du cadre est vide.
    await expect(levelTitle(page)).toHaveText('La France entière');
    await expect(page.locator('svg path[data-selected="true"]')).toHaveCount(0);

    const recenter = page.locator('figure').getByRole('button', { name: 'Recentrer la carte' });
    await expect(recenter).toBeVisible();
    await expect(
      page.locator('figure').getByRole('button', { name: 'Recentrer la carte' }),
    ).toHaveCount(1);
    await recenter.click();
    await expect(svg).toHaveAttribute('viewBox', '0 0 1000 1000');
    await expect(page.getByRole('button', { name: 'Recentrer la carte' })).toHaveCount(0);
  });

  test('atlas — un double appui réel sur un département zoome sans l’ouvrir', async ({ page }) => {
    await page.clock.install();
    await page.goto('/atlas');
    await expect(equivalentTable(page)).toBeVisible();
    await expect(levelTitle(page)).toHaveText('La France entière');

    const svg = page.locator('svg[data-map-frame="metropole"]').first();
    const departement = svg.locator('path[data-entity-kind="departement"]').first();
    await expect(departement).toBeAttached();
    await departement.scrollIntoViewIfNeeded();
    const box = await departement.boundingBox();
    expect(box, 'Le département doit être mesurable').not.toBeNull();
    if (box === null) throw new Error('Département introuvable');

    // L'horloge simulée est figée après la marge d'un aller-retour de commande.
    // Les appuis partagent le même instant simulé (écart nul) et seul `runFor`
    // l'avance ensuite pour dépasser le report tactile et l'animation.
    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(now + 1_000);

    // Deux vrais appuis au doigt, sous la fenêtre de double appui : l'instant
    // simulé figé les laisse à zéro milliseconde d'écart, donc reconnus comme tels.
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);

    // Le temps simulé dépasse en un bond le report tactile (~340 ms) et
    // l'animation de zoom (480 ms), sans aucune attente réelle.
    await page.clock.runFor(600);

    // Le second appui zoome de moitié, et le premier n'a pas ouvert le niveau :
    // le report du premier appui est annulé, bien après son terme rien n'a ouvert.
    await expect.poll(() => viewBoxWidth(page)).toBeCloseTo(500, 0);
    await expect(levelTitle(page)).toHaveText('La France entière');
    expect(new URL(page.url()).searchParams.get('departement')).toBeNull();
    await expect(page.locator('svg path[data-selected="true"]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Recentrer la carte' })).toBeVisible();
  });

  test('atlas — un appui simple réel ouvre toujours le département', async ({ page }) => {
    await page.goto('/atlas');
    await expect(equivalentTable(page)).toBeVisible();
    await expect(levelTitle(page)).toHaveText('La France entière');

    const departement = page
      .locator('svg[data-map-frame="metropole"] path[data-entity-kind="departement"]')
      .first();
    await expect(departement).toBeAttached();
    await departement.scrollIntoViewIfNeeded();
    const box = await departement.boundingBox();
    expect(box, 'Le département doit être mesurable').not.toBeNull();
    if (box === null) throw new Error('Département introuvable');
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);

    // Le report tactile dure environ 340 ms : le niveau s'ouvre ensuite, comme avant.
    await expect(page).toHaveURL(/[?&]departement=E2E-D[12]$/);
    await expect(levelTitle(page)).toHaveText(/^Département E2E [AB]$/);
    await expect(page.getByRole('button', { name: 'Recentrer la carte' })).toHaveCount(0);
  });

  test('atlas — la pince resserre la carte', async ({ page }) => {
    await page.goto('/atlas');
    await expect(equivalentTable(page)).toBeVisible();
    const box = await mapBox(page);
    const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

    // Chromium n'expose pas de pince à `page.touchscreen` : les deux doigts sont
    // donc des `PointerEvent` synthétiques, que le contrôleur accepte par
    // contrat — la capture de pointeur est gardée par un `try/catch`, un
    // événement synthétique n'ayant pas de pointeur actif.
    await page
      .locator('svg[data-map-frame="metropole"]')
      .first()
      .evaluate((node, origin) => {
        const fire = (type: string, id: number, x: number, y: number): void => {
          node.dispatchEvent(
            new PointerEvent(type, {
              pointerId: id,
              pointerType: 'touch',
              isPrimary: id === 1,
              clientX: x,
              clientY: y,
              bubbles: true,
              cancelable: true,
            }),
          );
        };
        fire('pointerdown', 1, origin.x - 30, origin.y);
        fire('pointerdown', 2, origin.x + 30, origin.y);
        fire('pointermove', 1, origin.x - 90, origin.y);
        fire('pointermove', 2, origin.x + 90, origin.y);
        fire('pointerup', 1, origin.x - 90, origin.y);
        fire('pointerup', 2, origin.x + 90, origin.y);
      }, centre);

    // Écarter les doigts de 60 à 180 px divise la largeur par trois.
    expect(await viewBoxWidth(page), 'La pince doit resserrer la carte').toBeLessThan(1000);
    await expect(page.getByRole('button', { name: 'Recentrer la carte' })).toBeVisible();
  });

  test('atlas — au doigt, un appui sur une commune la sélectionne', async ({ page }) => {
    await page.goto('/atlas?departement=E2E-D1');
    const communePath = page.locator('svg path[data-entity-code="E2E-C-RARE-0"]');
    await expect(communePath).toBeAttached();
    await expect(communePath).not.toHaveAttribute('data-selected', 'true');

    await communePath.tap();

    await expect(page).toHaveURL(/[?&]commune=E2E-C-RARE-0$/);
    await expect(communePath).toHaveAttribute('data-selected', 'true');
    // Un appui ne zoome pas : la carte n'a pas bougé.
    await expect(page.getByRole('button', { name: 'Recentrer la carte' })).toHaveCount(0);
  });
});
