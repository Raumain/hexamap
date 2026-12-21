import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { multiplierLabel } from '../../../apps/web/src/content/tableau';
import { communeVignette } from '../../../apps/web/src/lib/commune-vignette';
import { CRAFT_THRESHOLD } from '../../../packages/shared/src/atelier';
import { TABLEAU_SLOT_LABELS } from '../../../packages/shared/src/tableau';
import {
  ATELIER_CATEGORY,
  ATELIER_RARITY,
  ATELIER_REFS,
  seedAtelierGroup,
} from '../fixtures/atelier-fixture';
import { CATEGORY_LABELS } from './fixtures/auth';

// Contrat visuel et structurel du design system v4 — « Le Cabinet de
// cartographie » (DESIGN_SYSTEM.md, révision 4).
//
// Les sélecteurs restent orientés utilisateur (rôles, libellés, textes) ;
// `evaluate` n'apparaît que lorsque le sujet EST le style ou la géométrie.

/** `--color-cabinet` (#0c1210), la pièce de DESIGN_SYSTEM.md §3. */
const CABINET_BACKGROUND = 'rgb(12, 18, 16)';

/**
 * Les six métaux de `RARITY_ACCENT_HEX` (§7.3), saisis tels quels et rendus
 * par le navigateur en notation `rgb()`. La source reste `packages/shared` ;
 * ces valeurs ne sont jamais réécrites dans l'application.
 */
const METAL_RGB: readonly string[] = [
  'rgb(143, 151, 154)', // étain — COMMUNE
  'rgb(178, 112, 63)', // cuivre — INHABITUELLE
  'rgb(211, 217, 221)', // argent — RARE
  'rgb(62, 90, 138)', // émail — EPIQUE
  'rgb(201, 162, 39)', // or — LEGENDAIRE
  'rgb(232, 206, 140)', // électrum — MYTHIQUE
] as const;

const COLLECTION_TABLE = 'Liste des cartes de votre collection';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

async function openCollection(page: Page): Promise<void> {
  await page.goto('/collection');
  await expect(page.getByRole('heading', { name: 'Ma collection' })).toBeVisible();
  await expect(page.getByRole('table', { name: COLLECTION_TABLE })).toBeVisible();
}

/* ── La planche de musée du Cartel ────────────────────────────────────────── */

/**
 * Le Cartel rend une composition distincte (`cards/detailed-plate.tsx`), en zones
 * réservées : la gravure et le blason ne partagent jamais une surface. Le serveur
 * replie `contour_url` dans `blasonUrl`, donc un « blason » est souvent un contour
 * transparent ; superposé à la gravure il se confondrait avec elle.
 */
test('planche du Cartel — le blason ne recouvre jamais la gravure', async ({ page }) => {
  await openCollection(page);

  // Le Cartel ne rend un blason que pour les catégories qui en portent : une rue
  // n'en a jamais (`resolveCardAssets` rend `null` pour `RUE`). Ouvrir « la
  // première planche de la collection » serait donc un tirage au sort ; le
  // filtre « Commune » rend le cas déterministe, puisque `global-setup.ts`
  // gratte jusqu'à posséder cette catégorie.
  await page.getByRole('button', { name: CATEGORY_LABELS.COMMUNE, exact: true }).click();

  const firstPlate = page.locator('a[href^="/card/"]').first();
  await expect(
    firstPlate,
    'La collection doit contenir au moins une commune ouvrable au Cartel.',
  ).toBeVisible();

  await firstPlate.click();
  await expect(page).toHaveURL(/\/card\//);

  const plate = page.locator('article.exhibit').first();
  await expect(plate).toBeVisible();

  // La gravure vit dans une bande réservée, bornée et rognée : aucun texte ni
  // blason ne peut s'y poser.
  const engraving = plate.locator('svg').first();
  await expect(engraving).toBeVisible();
  const band = engraving.locator('..');
  const bandStyle = await band.evaluate((node) => {
    const style = getComputedStyle(node);
    return { overflow: style.overflow, borderStyle: style.borderStyle };
  });
  expect(bandStyle.overflow, 'La bande de gravure doit rogner son contenu.').toBe('hidden');
  expect(bandStyle.borderStyle, 'La bande de gravure est une planche encadrée.').toBe('solid');

  // La composition n'emploie aucun mode de fusion, y compris quand le blason est
  // un contour transparent.
  const blended = await plate.evaluate(
    (node) =>
      Array.from(node.querySelectorAll('*')).filter(
        (child) => getComputedStyle(child).mixBlendMode !== 'normal',
      ).length,
  );
  expect(blended, 'La planche de musée n’emploie aucun mode de fusion.').toBe(0);

  const blason = plate.locator('img').first();
  // Le référentiel du banc porte désormais un blason par commune, servi depuis
  // le dossier `packages/e2e/fixtures/blasons` monté sur `/data/blasons`.
  await expect(
    blason,
    'La commune du référentiel E2E doit porter un blason servi sous /blasons.',
  ).toBeVisible();

  // `toBeVisible()` ne prouve qu'une boîte non vide : la géométrie du blason est
  // posée par le CSS (`h-full w-full` dans un carré), donc elle existe avant que
  // la bitmap ne soit décodée, et `card-blason.tsx` retire l'`<img>` au premier
  // `onError`. `decode()` est la seule attente qui dise « l'image est chargée et
  // prête à peindre » ; elle rejette si le fichier n'arrive pas, au lieu de
  // laisser la mesure porter sur un blason disparu.
  await blason.evaluate((img: HTMLImageElement) => img.decode());

  // Les deux rectangles sont relevés dans **un seul** `evaluate` : deux
  // `boundingBox()` successifs traversent deux images de rendu, et un défilement
  // ou une reprise de mise en page entre les deux rendrait les deux repères
  // incompatibles — le faux recouvrement observé sous charge.
  const boxes = await plate.evaluate((node) => {
    const engravingNode = node.querySelector('svg');
    const blasonNode = node.querySelector('img');
    if (!engravingNode || !blasonNode) return null;
    const rect = (element: Element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    };
    return { engraving: rect(engravingNode), blason: rect(blasonNode) };
  });

  const engravingBox = boxes?.engraving ?? null;
  const blasonBox = boxes?.blason ?? null;
  expect(engravingBox, 'La gravure doit avoir une boîte mesurable.').not.toBeNull();
  expect(blasonBox, 'Le blason doit avoir une boîte mesurable.').not.toBeNull();
  if (!engravingBox || !blasonBox) return;

  const disjoint =
    engravingBox.y + engravingBox.height <= blasonBox.y ||
    blasonBox.y + blasonBox.height <= engravingBox.y ||
    engravingBox.x + engravingBox.width <= blasonBox.x ||
    blasonBox.x + blasonBox.width <= engravingBox.x;

  expect(
    disjoint,
    'La gravure et le blason doivent occuper des zones distinctes, sinon un contour transparent se confond avec la gravure.',
  ).toBe(true);
});

/* ── La prévisualisation serveur d'un tableau ─────────────────────────────── */

interface PreviewSample {
  multiplier: number;
  links: number;
}

/** Lit `alignment` de la réponse sans jamais recalculer sa valeur. */
function readPreviewSample(body: unknown): PreviewSample | null {
  if (typeof body !== 'object' || body === null) return null;

  const alignment = (body as Record<string, unknown>).alignment;
  if (typeof alignment !== 'object' || alignment === null) return null;

  const { multiplier, links } = alignment as Record<string, unknown>;
  if (typeof multiplier !== 'number' || typeof links !== 'number') return null;

  return { multiplier, links };
}

/** Collecte les réponses `GET /tableaux/preview` déclenchées par la page. */
function trackPreviews(page: Page): () => Promise<PreviewSample[]> {
  const pending: Array<Promise<PreviewSample | null>> = [];

  page.on('response', (response) => {
    if (!response.url().includes('/tableaux/preview')) return;

    pending.push(
      response
        .json()
        .then((body: unknown) => readPreviewSample(body))
        .catch(() => null),
    );
  });

  return async () =>
    (await Promise.all(pending)).filter((sample): sample is PreviewSample => sample !== null);
}

/** Le statut « Recalcul… » signale une prévisualisation serveur en vol. */
async function waitForPreview(page: Page): Promise<void> {
  await page
    .getByRole('status')
    .first()
    .waitFor({ state: 'hidden', timeout: 10_000 })
    .catch(() => undefined);
}

/** Choisit la première carte éligible du tiroir ouvert. */
async function pickFirstEligibleCard(page: Page): Promise<boolean> {
  const drawer = page.getByRole('dialog');
  await expect(drawer).toBeVisible();

  const closeButton = drawer.getByRole('button', { name: 'Fermer' });

  const buttons = drawer.locator('button:not([aria-label="Fermer"])');
  const count = await buttons.count();

  for (let index = 0; index < count; index += 1) {
    const button = buttons.nth(index);
    if (await button.isEnabled()) {
      await button.click();
      await expect(drawer).toBeHidden();
      return true;
    }
  }

  await closeButton.click();
  return false;
}

/**
 * Remplit les emplacements libres de La Planche avec les premières cartes
 * éligibles de la collection de démonstration. Retourne le nombre de planches
 * posées : `0` signifie que le compte ne peut pas exercer la composition.
 *
 * Le compte de démonstration ne possède pas toujours les quatre catégories :
 * `global-setup.ts` gratte jusqu'à huit bordereaux, et seule une case « Pépite »
 * peut rendre une région ou un département. Un emplacement dont la catégorie
 * manque ouvre donc un tiroir vide — la boucle passe à l'emplacement suivant au
 * lieu de s'arrêter au premier vide, sinon une collection partielle ferait
 * croire que rien n'est plaçable.
 */
async function placeCards(page: Page): Promise<number> {
  let placed = 0;

  for (const slotLabel of Object.values(TABLEAU_SLOT_LABELS)) {
    const slot = page
      .getByRole('button', { name: new RegExp(`Emplacement libre\\s*${slotLabel}`) })
      .first();
    if ((await slot.count()) === 0) continue;

    await slot.click();
    if (!(await pickFirstEligibleCard(page))) continue;

    placed += 1;
    await waitForPreview(page);
  }

  return placed;
}

/* ── 1. La pièce ─────────────────────────────────────────────────────────── */

test('la pièce — le fond est le cabinet et le grain est fixé sur body::after', async ({ page }) => {
  await page.goto('/releve');
  await expect(page.getByRole('heading', { name: 'Le relevé topographique' })).toBeVisible();

  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(background).toBe(CABINET_BACKGROUND);

  const grain = await page.evaluate(() => {
    const style = getComputedStyle(document.body, '::after');
    return {
      content: style.content,
      mixBlendMode: style.mixBlendMode,
      backgroundImage: style.backgroundImage,
    };
  });

  // Une seule couche, statique, posée sur `body` (§3 « Grain »).
  expect(grain.content).not.toBe('none');
  expect(grain.content).not.toBe('');
  expect(grain.mixBlendMode).toBe('soft-light');
  expect(grain.backgroundImage).toContain('url(');
  expect(grain.backgroundImage.length).toBeGreaterThan('url()'.length);
});

/* ── 2. Typographie ──────────────────────────────────────────────────────── */

test('typographie — Fraunces porte les titres de salle', async ({ page }) => {
  await page.goto('/releve');
  await expect(page.getByRole('heading', { name: 'Le relevé topographique' })).toBeVisible();

  const homeFamily = await page
    .getByRole('heading', { level: 1, name: 'Le relevé topographique' })
    .evaluate((element) => getComputedStyle(element).fontFamily);
  expect(homeFamily).toContain('Fraunces');

  await openCollection(page);

  const collectionFamily = await page
    .getByRole('heading', { level: 1, name: 'Ma collection' })
    .evaluate((element) => getComputedStyle(element).fontFamily);
  expect(collectionFamily).toContain('Fraunces');
});

test('typographie — les chiffres du registre sont mono et tabulaires', async ({ page }) => {
  await openCollection(page);
  await expect(
    page.getByRole('table', { name: COLLECTION_TABLE }).locator('tbody tr').first(),
  ).toBeVisible();

  // §8.2 : les compteurs du bandeau et les colonnes Score / Acquise le sont en
  // chiffres tabulaires ; les lignes du registre sont en JetBrains Mono.
  const problems = await page.locator('main').evaluate((main) => {
    const numeric = /^[\d\s\u202f]+$/;
    const offenders: string[] = [];

    // Texte d'un nœud feuille qui forme un nombre, sinon null.
    const numericTextOf = (element: Element): string | null => {
      // Seuls les nœuds feuilles portent un nombre : un conteneur concatène
      // plusieurs cellules et son texte n'est plus un chiffre.
      if (element.children.length > 0) return null;
      const text = (element.textContent ?? '').trim();
      if (!numeric.test(text) || !/\d/.test(text)) return null;
      return text;
    };

    // Manquements typographiques d'un nombre affiché.
    const fontProblems = (
      element: Element,
      text: string,
      style: CSSStyleDeclaration,
      monoRequired: boolean,
    ): string[] => {
      const label = element.tagName.toLowerCase();
      const problems: string[] = [];
      if (!style.fontVariantNumeric.includes('tabular-nums')) {
        problems.push(`${label} « ${text} » — chiffres non tabulaires`);
      }
      if (monoRequired && !/JetBrains Mono/.test(style.fontFamily)) {
        problems.push(`${label} « ${text} » — hors JetBrains Mono`);
      }
      return problems;
    };

    function scan(root: Element, monoRequired: boolean): void {
      for (const element of Array.from(root.querySelectorAll('*'))) {
        const text = numericTextOf(element);
        if (text === null) continue;
        offenders.push(...fontProblems(element, text, getComputedStyle(element), monoRequired));
      }
    }

    scan(main, false);

    const table = document.querySelector(
      'table[aria-label="Liste des cartes de votre collection"]',
    );
    if (table) scan(table, true);

    return offenders.slice(0, 12);
  });

  expect(problems).toEqual([]);
});

/* ── 3. Les quatre planches ──────────────────────────────────────────────── */

test('planches — quatre gravures et quatre cartons de métal', async ({ page }) => {
  await page.goto('/releve');
  await expect(page.getByRole('heading', { name: 'Le relevé topographique' })).toBeVisible();

  // Le Relevé expose une planche de chaque catégorie dans son chapiteau (§8.1).
  const plates = page.locator('article.exhibit');
  await expect(plates).toHaveCount(4);

  const shells = await plates.evaluateAll((elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element);
      return {
        className: element.className,
        innerHTML: element.innerHTML,
        borderColor: style.borderTopColor,
        borderWidth: style.borderTopWidth,
      };
    }),
  );

  expect(shells).toHaveLength(4);

  for (const shell of shells) {
    expect(shell.className).toContain('exhibit');
    expect(METAL_RGB).toContain(shell.borderColor);
    expect(Number.parseFloat(shell.borderWidth)).toBeGreaterThanOrEqual(1);
  }

  // Quatre gravures : aucune structure HTML n'est réutilisée telle quelle.
  const structures = new Set(shells.map((shell) => shell.innerHTML));
  expect(structures.size).toBe(4);

  // Les quatre planches d'exemple couvrent au moins trois métaux différents.
  const metals = new Set(shells.map((shell) => shell.borderColor));
  expect(metals.size).toBeGreaterThanOrEqual(3);
});

/* ── 4. Budget DOM ───────────────────────────────────────────────────────── */

test('planches — budget de 18 nœuds non-SVG par planche', async ({ page }) => {
  await page.goto('/releve');
  await expect(page.getByRole('heading', { name: 'Le relevé topographique' })).toBeVisible();

  // Le chapiteau du Relevé expose une planche complète de chaque catégorie :
  // le budget est mesuré sur les quatre gravures réelles, sans dépendre d'un
  // tirage ni d'une collection de démonstration.
  const plates = page.locator('article.exhibit:not([aria-hidden="true"])');
  await expect(plates).toHaveCount(4);

  const counts = await plates.evaluateAll((elements) =>
    elements.map((element) => {
      const descendants = element.querySelectorAll('*').length;
      // `querySelectorAll('*')` inclut les nœuds internes des <svg> (traits,
      // chemins, feuilles) : ils sont décoratifs et hors budget (§7.5).
      const svgInternals = element.querySelectorAll('svg *').length;
      return {
        name: (element.querySelector('h3')?.textContent ?? '').trim(),
        nodes: descendants + 1 - svgInternals,
      };
    }),
  );

  expect(counts.length).toBeGreaterThan(0);

  for (const plate of counts) {
    expect(
      plate.nodes,
      `Planche « ${plate.name} » : ${plate.nodes} nœuds rendus`,
    ).toBeLessThanOrEqual(18);
  }
});

/* ── 4 ter. La planche Monument ──────────────────────────────────────────── */

test('planches — la planche Monument tient dans 18 nœuds, un texte de 10 px, le verdigris et l’écusson', async ({
  page,
}) => {
  await page.goto('/patrimoine');
  await expect(page.getByRole('heading', { level: 1, name: 'Le Patrimoine' })).toBeVisible();

  // Le catalogue expose les 24 monuments sans dépendre d'un tirage.
  const plates = page.locator('article.exhibit');
  await expect(plates).toHaveCount(24);
  await expect(page.getByText(/Édition 2026/)).toHaveCount(0);

  // Le métal fixe d'un monument vient du jeton `--color-verdigris` (§7.8) ;
  // on résout la valeur réellement calculée plutôt que de recopier une teinte.
  const verdigris = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--color-verdigris)';
    document.body.appendChild(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return resolved;
  });
  expect(verdigris).not.toBe('');

  const measures = await plates.evaluateAll((elements) =>
    elements.map((element) => {
      const descendants = element.querySelectorAll('*').length;
      const svgInternals = element.querySelectorAll('svg *').length;
      const seal = element.querySelector('[role="img"][aria-label="Monument"]');
      return {
        name: (element.querySelector('h3')?.textContent ?? '').trim(),
        nodes: descendants + 1 - svgInternals,
        borderColor: getComputedStyle(element).borderTopColor,
        sealColor: seal ? getComputedStyle(seal).backgroundColor : null,
      };
    }),
  );

  expect(measures).toHaveLength(24);
  for (const plate of measures) {
    expect(
      plate.nodes,
      `Planche Monument « ${plate.name} » : ${plate.nodes} nœuds rendus`,
    ).toBeLessThanOrEqual(18);
    expect(plate.borderColor, `Métal de la planche « ${plate.name} »`).toBe(verdigris);
    expect(METAL_RGB, 'Le monument ne reprend aucun métal de rareté').not.toContain(
      plate.borderColor,
    );
    expect(plate.sealColor, `Écusson de la planche « ${plate.name} »`).toBe(verdigris);
  }

  const seals = page.getByRole('img', { name: 'Monument' });
  await expect(seals).toHaveCount(24);
  await expect(seals.first()).toBeVisible();

  const smallTexts = await plates.evaluateAll((elements) => {
    const scan = (element: Element): string[] => {
      const found: string[] = [];
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        const text = (node.textContent ?? '').trim();
        if (text === '') continue;
        const parent = node.parentElement;
        if (parent && Number.parseFloat(getComputedStyle(parent).fontSize) < 10) found.push(text);
      }
      return found;
    };
    return elements.flatMap(scan).slice(0, 12);
  });
  expect(smallTexts, 'Aucun texte sous 10 px dans une planche Monument').toEqual([]);
});

/* ── 4 bis. La marque de fusion ───────────────────────────────────────────── */

test('planche fusionnée — le sceau est un nœud, son hexagone un pseudo-élément', async ({
  page,
}) => {
  // Le sujet est forgié par la vraie route : ce fichier reste jouable seul, sans
  // dépendre de l'ordre des specs (chaque invocation réinscrit un compte).
  const session = await page.request.get('/api/auth/get-session');
  expect(session.ok()).toBe(true);
  const { user } = (await session.json()) as { user: { id: string } | null };
  expect(user?.id).toBeTruthy();

  await seedAtelierGroup(user?.id ?? '', ATELIER_REFS.mark, CRAFT_THRESHOLD);
  const crafted = await page.request.post('/api/v1/atelier/craft', {
    data: { category: ATELIER_CATEGORY, refCode: ATELIER_REFS.mark, rarity: ATELIER_RARITY },
  });
  expect(crafted.status()).toBe(201);

  await page.goto(`/collection?q=${ATELIER_REFS.mark}`);
  const table = page.getByRole('table', { name: COLLECTION_TABLE });
  await expect(table).toBeVisible();

  const plate = table.locator('article.exhibit[data-source="CRAFT"]').first();
  await expect(plate).toBeVisible();

  // §7.6 : le sceau est une pastille unique, nommée.
  const sealLabel = 'Fusionnée à l’Atelier';
  const seal = plate.locator(`[role="img"][aria-label="${sealLabel}"]`);
  await expect(seal).toBeVisible();

  // L'hexagone de vélin n'est pas un `<svg>` : c'est le `::before` de la pastille,
  // ce qui fait tenir le sceau entier dans un seul nœud.
  const shape = await seal.evaluate((element) => {
    const style = getComputedStyle(element, '::before');
    return { content: style.content, clipPath: style.clipPath };
  });

  expect(shape.content, 'L’hexagone du sceau est un `::before`').not.toBe('none');
  expect(shape.clipPath, 'L’hexagone est découpé par `clip-path`').not.toBe('none');

  // Budget sur la planche **fusionnée** : même calcul que le cas voisin, aucune
  // assertion existante relâchée. La Rue était déjà à 18 sans le sceau.
  const nodes = await plate.evaluate((element) => {
    const descendants = element.querySelectorAll('*').length;
    const svgInternals = element.querySelectorAll('svg *').length;
    return descendants + 1 - svgInternals;
  });

  expect(nodes, `Planche fusionnée : ${nodes} nœuds rendus`).toBeLessThanOrEqual(18);

  // Contrôle négatif : une planche ordinaire n'en porte aucun.
  await page.goto('/collection');
  await expect(table).toBeVisible();
  const ordinary = table.locator('article.exhibit:not([data-source="CRAFT"])').first();
  await expect(ordinary).toBeVisible();
  await expect(
    ordinary.locator(`[role="img"][aria-label="${sealLabel}"]`),
    'Une planche ordinaire n’a pas de sceau de fusion',
  ).toHaveCount(0);
});

/* ── 5. Vignette communale déterministe ──────────────────────────────────── */

test('vignette — la vue communale est déterministe depuis le code INSEE', () => {
  const lyon = communeVignette('69123');
  const rennes = communeVignette('35238');

  expect(lyon.ridges.length).toBeGreaterThan(0);
  expect(lyon.roofline.length).toBeGreaterThan(0);

  // Deux communes différentes ne produisent jamais la même vue (§7.2).
  expect(lyon.ridges).not.toBe(rennes.ridges);
  expect(lyon.roofline).not.toBe(rennes.roofline);

  // Aucun aléatoire au rendu : le même code redonne exactement la même vue.
  expect(communeVignette('69123')).toEqual(lyon);
  expect(communeVignette('35238')).toEqual(rennes);
});

/* ── 6. Alignement piloté par le serveur ─────────────────────────────────── */

test('la planche — le multiplicateur de la plaque vient du serveur', async ({ page }) => {
  await page.goto('/tableau');
  await expect(page.getByRole('heading', { name: /La planche d.alignement/ })).toBeVisible();

  const plate = page.locator('section.vellum[aria-live="polite"]');
  await expect(
    plate,
    'La plaque de calcul en vélin doit être montée sur La Planche.',
  ).toBeVisible();

  const drainPreviews = trackPreviews(page);

  const placedCount = await placeCards(page);
  expect(
    placedCount,
    'Le compte de démonstration doit posséder au moins une carte plaçable dans un emplacement.',
  ).toBeGreaterThan(0);

  await waitForPreview(page);

  const samples = await drainPreviews();
  const last = samples[samples.length - 1];
  expect(
    last,
    'Au moins une réponse GET /tableaux/preview doit être captée pendant le placement.',
  ).toBeDefined();
  if (last === undefined) return;

  // Le sceau de cire de la plaque : c'est le seul `bg-oxide` circulaire monté
  // dans la plaque de calcul (§8.3).
  const displayed = (
    (await plate.locator('span.rounded-full.bg-oxide').textContent()) ?? ''
  ).trim();

  // `multiplierLabel` ne fait que formater : la valeur comparée reste celle de
  // `alignment.multiplier`, jamais un recalcul local.
  expect(displayed, `Multiplicateur serveur ×${last.multiplier}`).toBe(
    multiplierLabel(last.multiplier),
  );
});

/* ── 7. Mouvement ────────────────────────────────────────────────────────── */

test('mouvement — prefers-reduced-motion coupe le balayage', () => {
  const stylesheet = readFileSync(
    path.join(repositoryRoot, 'apps', 'web', 'src', 'styles.css'),
    'utf8',
  );

  // Le seul mouvement continu autorisé est le balayage `.sheen`, et il est le
  // dernier bloc du fichier (§10).
  expect(stylesheet).toContain('.sheen::after');
  expect(stylesheet).toContain('animation: sheen 8s');

  const reducedIndex = stylesheet.indexOf('@media (prefers-reduced-motion: reduce)');
  expect(reducedIndex, 'Aucun bloc prefers-reduced-motion dans styles.css').toBeGreaterThan(-1);

  const reduced = stylesheet.slice(reducedIndex);
  expect(reduced).toContain('.sheen::after');
  expect(reduced).toContain('animation-duration: 1ms');
  expect(reduced).toContain('animation-iteration-count: 1');
});

test('mouvement — la révélation n’anime que transform et opacity et se coupe en mouvement réduit', () => {
  const stylesheet = readFileSync(
    path.join(repositoryRoot, 'apps', 'web', 'src', 'styles.css'),
    'utf8',
  );

  const keyframe = /@keyframes reveal-plate \{([\s\S]*?)\n\}/.exec(stylesheet);
  expect(keyframe, '@keyframes reveal-plate doit exister').not.toBeNull();
  const body = keyframe?.[1] ?? '';
  expect(body).toContain('opacity');
  expect(body).toContain('transform');
  for (const property of [
    'width',
    'height',
    'top',
    'left',
    'right',
    'bottom',
    'margin',
    'padding',
    'font-size',
  ]) {
    expect(body, `La keyframe de révélation ne touche pas ${property}`).not.toMatch(
      new RegExp(`\\b${property}:`),
    );
  }

  expect(stylesheet).toContain('.reveal-plate {');
  for (const rarity of ['commune', 'inhabituelle', 'rare', 'epique', 'legendaire', 'mythique']) {
    expect(stylesheet).toContain(`.reveal-plate-${rarity}`);
  }

  const reducedIndex = stylesheet.indexOf('@media (prefers-reduced-motion: reduce)');
  expect(reducedIndex).toBeGreaterThan(-1);
  const reduced = stylesheet.slice(reducedIndex);
  expect(reduced).toContain('.reveal-plate,');
  expect(reduced).toContain('.reveal-plate-mythique');
  expect(reduced).toContain('animation: none;');
});

/* ── 8. Interdits dans les listes et autour du canvas ────────────────────── */

/** Aucun `backdrop-filter` ni `filter` sur le sous-arbre visé (§13). */
async function blurredNodes(root: Locator): Promise<string[]> {
  return root.evaluate((element) => {
    const offenders: string[] = [];
    const nodes: Element[] = [element, ...Array.from(element.querySelectorAll('*'))];

    for (const node of nodes) {
      const style = getComputedStyle(node);
      if (style.backdropFilter !== 'none') {
        offenders.push(`${node.tagName.toLowerCase()} — backdrop-filter: ${style.backdropFilter}`);
      }
      if (style.filter !== 'none') {
        offenders.push(`${node.tagName.toLowerCase()} — filter: ${style.filter}`);
      }
    }

    return offenders.slice(0, 12);
  });
}

test('registre — aucun verre dépoli dans la liste virtualisée', async ({ page }) => {
  await openCollection(page);

  const rows = page.getByRole('table', { name: COLLECTION_TABLE }).locator('tbody tr');
  await expect(rows.first()).toBeVisible();

  expect(await blurredNodes(rows.first())).toEqual([]);
  expect(await blurredNodes(page.getByRole('table', { name: COLLECTION_TABLE }))).toEqual([]);
});

test('canvas — aucun filtre autour de la grille de grattage', async ({ page }) => {
  await page.goto('/releve');
  await expect(page.getByRole('heading', { name: 'Le relevé topographique' })).toBeVisible();

  // `count()` n'attend pas : interroger les deux contrôles avant que la requête
  // du bordereau n'ait répondu les trouve tous les deux absents. Le localisateur
  // patient couvre les trois états possibles du tableau de bord.
  const board = page
    .getByRole('link', { name: 'Reprendre mon ticket' })
    .or(page.getByRole('button', { name: 'Obtenir un ticket' }))
    .or(page.getByRole('button', { name: 'Ouvrir un nouveau ticket' }))
    .first();
  await expect(board, 'Aucun bordereau ne peut être ouvert depuis Le Relevé.').toBeVisible();
  await board.click();

  const grid = page.getByRole('group', { name: 'Grille du ticket' });
  await expect(grid).toBeVisible();

  // Le canvas lui-même et ses ancêtres jusqu'à `main` (§13).
  const offenders = await grid.evaluate((element) => {
    const nodes = new Set<Element>([element, ...Array.from(element.querySelectorAll('*'))]);
    let parent = element.parentElement;
    while (parent !== null && parent.tagName.toLowerCase() !== 'main') {
      nodes.add(parent);
      parent = parent.parentElement;
    }

    const problems: string[] = [];
    for (const node of nodes) {
      const style = getComputedStyle(node);
      if (style.backdropFilter !== 'none') {
        problems.push(`${node.tagName.toLowerCase()} — backdrop-filter: ${style.backdropFilter}`);
      }
      if (style.filter !== 'none') {
        problems.push(`${node.tagName.toLowerCase()} — filter: ${style.filter}`);
      }
    }

    return problems.slice(0, 12);
  });

  expect(offenders).toEqual([]);
});

/* ── Overlays : bloc conteneur et ancrage (BUG-007) ──────────────────────── */

interface SheetBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function requireSheetBox(box: SheetBox | null): SheetBox {
  if (box === null) throw new Error('Le tiroir de sélection n’a rendu aucune boîte.');
  return box;
}

/**
 * Ouvre le tiroir de sélection d'un emplacement : bouton d'emplacement libre
 * s'il en reste un, sinon le bouton « Modifier » du premier emplacement rempli.
 */
async function openSlotDrawer(page: Page): Promise<void> {
  // Un `count()` ne patiente pas : il répondrait avant que la collection ne soit
  // chargée. Un localisateur patient attend le premier déclencheur disponible —
  // un emplacement libre, ou « Modifier » pour un emplacement déjà rempli.
  const trigger = page
    .getByRole('button', { name: /Emplacement libre/ })
    .or(page.getByRole('button', { name: 'Modifier' }))
    .first();
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  // L'entrée dure 240 ms : le tiroir doit être au repos avant d'être mesuré.
  await expect.poll(() => dialog.evaluate((node) => getComputedStyle(node).transform)).toBe('none');
}

test('design system — main ne conserve aucun transform après l’entrée en salle', async ({
  page,
}) => {
  // `.enter-salon` anime `main` : en `both`, la valeur finale `translateY(0)`
  // reste appliquée et fait de `main` le bloc conteneur des overlays `fixed`.
  for (const room of ['/', '/tableau']) {
    await page.goto(room);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const main = document.querySelector('main');
          return main === null ? 'aucun main' : getComputedStyle(main).transform;
        }),
      )
      .toBe('none');
  }
});

test('bureau — le tiroir est rendu hors de main et dégage le rail', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/tableau');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

  await openSlotDrawer(page);

  const inMain = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const main = document.querySelector('main');
    return main?.contains(dialog) ?? false;
  });
  expect(inMain).toBe(false);

  const box = requireSheetBox(await page.getByRole('dialog').boundingBox());
  // Le rail mesure 232 px : `md:left-[232px]` doit l'épouser exactement, et non
  // s'ajouter au `md:pl-[232px]` d'un ancêtre (≈ 464 px avant le portail).
  expect(Math.abs(box.x - 232)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.x + box.width - 1280)).toBeLessThanOrEqual(1);
});
