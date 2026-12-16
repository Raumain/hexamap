import { expect, test } from '@playwright/test';
import { PASSPORT_COMMUNE_COEUR } from '../../../apps/web/src/content/passport';
import { PLAYER_PROFILE } from '../../../apps/web/src/content/player-profile';
import {
  clearVitrineTableaux,
  ensureVitrineTableaux,
  VITRINE_ACHIEVEMENT_KEY,
  VITRINE_BADGE_DISPLAY_LABEL,
  type VitrineFixture,
} from '../fixtures/vitrine-fixture';
import { readAccountFixture } from './fixtures/auth';

// La Vitrine publique rendait un score, jamais ses planches : `bestTableau`
// n'exposait qu'un total, et les quatre cartes qui le composent étaient jetées
// après le calcul. Ce fichier regarde la page jouer ce qu'une spec serveur ne
// peut pas prouver à sa place — quatre planches réellement montées, un
// emplacement vide réellement lisible, et le budget DOM tenu sur chacune.
//
// Les lignes `tableaux` sont insérées par `fixtures/vitrine-fixture.ts` dans le
// `beforeAll`, pas par `global-setup.ts` : semées globalement, elles
// existeraient pendant tous les autres cas, y compris ceux qui comptent les
// tableaux du compte principal. La fixture les retire en `afterAll`.
//
// Ordre d'exécution : `fullyParallel: false`, `workers: 1`, donc ce fichier
// (v) passe après `tableau.spec.ts` (t) et ses lignes ne perturbent personne.

let fixture: VitrineFixture;

test.beforeAll(async () => {
  fixture = await ensureVitrineTableaux();
});

test.afterAll(async () => {
  await clearVitrineTableaux();
});

/** La feuille « Meilleur tableau » : `Sheet` rend une `<section>` titrée. */
function bestTableauSection(page: import('@playwright/test').Page) {
  return page
    .locator('section', {
      has: page.getByRole('heading', { name: 'Meilleur tableau', exact: true }),
    })
    .last();
}

/** Planches réellement montrées : les miniatures décoratives sont hors propos. */
function visiblePlates(page: import('@playwright/test').Page) {
  return page.locator('article.exhibit:not([aria-hidden="true"])');
}

test('vitrine — les quatre planches du meilleur tableau sont visibles', async ({ page }) => {
  await page.goto(`/players/${fixture.primaryUserId}`);

  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

  const section = bestTableauSection(page);
  await expect(section, 'La feuille « Meilleur tableau » doit être montée.').toBeVisible();

  // Quatre positions quoi qu'il arrive : c'est le contrat de la phase, pas la
  // longueur de ce que le serveur rend.
  await expect(section.locator('ol > li'), 'La vitrine expose quatre positions.').toHaveCount(4);
  await expect(visiblePlates(page), 'Les quatre planches sont visibles.').toHaveCount(4);

  // Les noms viennent du référentiel E2E (`scripts/import/src/e2e-seed.ts`) :
  // une planche vide porterait son score mais pas son nom.
  for (const name of [
    'Région E2E A',
    'Département E2E A',
    'Commune E2E RARE 0',
    'Rue E2E INHABITUELLE 0',
  ]) {
    await expect(
      section.getByText(name, { exact: true }).first(),
      `« ${name} » manque.`,
    ).toBeVisible();
  }

  // Le résumé reste celui du serveur : aucun total ni multiplicateur n'est
  // recalculé dans le navigateur.
  await expect(section.getByText('pts', { exact: true }).first()).toBeVisible();
  await expect(section.getByText(/^×/).first()).toBeVisible();
  await expect(section.getByText(/lien(s)? d[’']alignement/).first()).toBeVisible();

  // Un tableau complet n'a aucun trou à annoncer.
  await expect(page.getByText('Emplacement vide')).toHaveCount(0);
});

test('vitrine — l’en-tête est une carte d’identité soignée et accessible', async ({ page }) => {
  await page.goto(`/players/${fixture.primaryUserId}`);

  const identityCard = page.getByRole('group', { name: PLAYER_PROFILE.identityCardLabel });
  await expect(identityCard, 'La carte d’identité doit être nommée par son rôle.').toBeVisible();
  await expect(page.locator('[data-profile-card]')).toHaveCount(1);
  await expect(identityCard).toHaveClass(/profile-card/);

  // Le pseudo vit dans un seul h1, dans la carte.
  await expect(identityCard.locator('h1')).toHaveCount(1);
  await expect(identityCard.getByRole('heading', { level: 1 })).toHaveText(
    readAccountFixture().pseudo,
  );

  // Monogramme décoratif : présent mais invisible aux technologies d'assistance.
  const crest = identityCard.locator('.profile-card-crest');
  await expect(crest).toHaveAttribute('aria-hidden', 'true');
  await expect(crest).toHaveText(readAccountFixture().pseudo.charAt(0).toUpperCase());

  await expect(identityCard).toContainText(PLAYER_PROFILE.memberSinceLabel);
  await expect(identityCard.locator('.brass-rule')).toHaveCount(1);

  // La biographie, quand le joueur en porte une, vit dans la carte d'identité :
  // aucune copie n'existe hors de la carte.
  const bioInCard = identityCard.locator('.profile-card-bio');
  await expect(page.locator('.profile-card-bio')).toHaveCount(await bioInCard.count());
  expect(await bioInCard.count()).toBeLessThanOrEqual(1);
  if ((await bioInCard.count()) === 1) {
    await expect(bioInCard).toBeVisible();
  }

  // La carte ne nomme plus le cadre : le `<dl>` porte des statistiques utiles,
  // et le cadre éventuel reste purement visuel via `.profile-frame[data-frame]`.
  await expect(identityCard.getByText('Cadre', { exact: true })).toHaveCount(0);
  await expect(identityCard.getByText('Cuivre', { exact: true })).toHaveCount(0);

  // Les statistiques sont celles du serveur : cartes possédées et badges d'or.
  const stats = identityCard.locator('dl');
  const cardsTile = stats.locator('div').filter({ hasText: PLAYER_PROFILE.cardsOwnedLabel });
  const goldTile = stats.locator('div').filter({ hasText: PLAYER_PROFILE.goldBadgesLabel });
  await expect(cardsTile.locator('dt')).toHaveText(PLAYER_PROFILE.cardsOwnedLabel);
  await expect(cardsTile.locator('dd')).toHaveText(
    new Intl.NumberFormat('fr-FR').format(fixture.primaryCardsOwned),
  );
  await expect(goldTile.locator('dt')).toHaveText(PLAYER_PROFILE.goldBadgesLabel);
  await expect(goldTile.locator('dd')).toHaveText(
    new Intl.NumberFormat('fr-FR').format(fixture.primaryGoldBadges),
  );
  // Le compte de la fixture n'a pas de commune de cœur : la tuile reste absente.
  await expect(
    identityCard.getByText(PASSPORT_COMMUNE_COEUR.vitrineLabel, { exact: true }),
  ).toHaveCount(0);

  // La carte n'est ni une planche exposée ni un emplacement de tableau.
  const insideForbidden = await identityCard.evaluate(
    (element) => element.closest('article.exhibit') !== null || element.closest('ol') !== null,
  );
  expect(insideForbidden, 'La carte d’identité reste hors article.exhibit et hors ol.').toBe(false);

  // Le reste de la vitrine n'est pas déplacé : le meilleur tableau garde ses quatre positions.
  await expect(bestTableauSection(page).locator('ol > li')).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'Médailles', exact: true })).toHaveCount(0);
});

test('vitrine — la section Médailles a disparu, les badges de concours restent', async ({
  page,
}) => {
  await page.goto(`/players/${fixture.primaryUserId}`);

  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

  // La liste de clés techniques (`achievements`) n'a plus de feuille ni de titre
  // vide : le compte pourtant porteur d'une médaille semée ne montre rien d'elle.
  await expect(
    page.getByRole('heading', { name: 'Médailles', exact: true }),
    'La feuille « Médailles » ne doit plus être montée.',
  ).toHaveCount(0);
  await expect(page.getByText('Aucune médaille obtenue.')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(VITRINE_ACHIEVEMENT_KEY);

  // La description SEO ne promet plus de médailles.
  const description = page.locator('meta[name="description"]');
  await expect(description).toHaveAttribute('content', /cartes et tableaux/);
  await expect(description).not.toHaveAttribute('content', /médailles/i);

  // Les badges de concours gardent leur feuille et leurs libellés français.
  const badges = page
    .locator('section', {
      has: page.getByRole('heading', { name: 'Badges de concours', exact: true }),
    })
    .last();
  await expect(badges, 'La feuille « Badges de concours » doit rester montée.').toBeVisible();
  await expect(badges.locator('[data-metal]').first()).toHaveAttribute(
    'aria-label',
    `Or — ${VITRINE_BADGE_DISPLAY_LABEL}`,
  );
  await expect(
    badges.getByText(`Or · ${VITRINE_BADGE_DISPLAY_LABEL}`, { exact: true }),
  ).toBeVisible();

  // Le meilleur tableau garde ses quatre emplacements.
  const section = bestTableauSection(page);
  await expect(section).toBeVisible();
  await expect(section.locator('ol > li')).toHaveCount(4);
});

test('vitrine — un tableau troué montre un emplacement vide', async ({ page }) => {
  await page.goto(`/players/${fixture.secondUserId}`);

  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

  const section = bestTableauSection(page);
  await expect(
    section,
    'Un tableau troué n’est plus ignoré : sa feuille est montée.',
  ).toBeVisible();

  // Une seule carte possédée : une planche, trois trous explicites.
  await expect(visiblePlates(page), 'Seule la commune est posée.').toHaveCount(1);
  await expect(page.getByText('Emplacement vide'), 'Trois trous sur quatre positions.').toHaveCount(
    3,
  );

  // Le libellé de l'emplacement est porté par la case vide, pas seulement par la
  // planche : sans lui, « Emplacement vide » ne dirait pas lequel.
  for (const label of ['Région', 'Département', 'Commune', 'Rue']) {
    await expect(
      section.getByText(label, { exact: true }).first(),
      `« ${label} » manque.`,
    ).toBeVisible();
  }

  await expect(section.getByText('Commune E2E RARE 0', { exact: true }).first()).toBeVisible();

  // Le repli sur l'état vide serait un mensonge : le joueur a bien un tableau.
  await expect(page.getByText('Aucun tableau composé.')).toHaveCount(0);

  // Sans médaille ni badge semés sur ce compte, aucun titre « Médailles » vide
  // n'apparaît et la feuille des badges garde son état vide honnête.
  await expect(page.getByRole('heading', { name: 'Médailles', exact: true })).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(VITRINE_ACHIEVEMENT_KEY);
  const badges = page
    .locator('section', {
      has: page.getByRole('heading', { name: 'Badges de concours', exact: true }),
    })
    .last();
  await expect(badges).toBeVisible();
  await expect(badges.getByText('Aucun badge de concours.', { exact: true })).toBeVisible();
});

test('vitrine — les quatre planches tiennent le budget de 18 nœuds non-SVG', async ({ page }) => {
  await page.goto(`/players/${fixture.primaryUserId}`);
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

  const plates = visiblePlates(page);
  await expect(plates).toHaveCount(4);

  // Même formule que `design-system.spec.ts` §4 : `querySelectorAll('*')` inclut
  // les nœuds internes des <svg> (traits, chemins), décoratifs et hors budget.
  const counts = await plates.evaluateAll((elements) =>
    elements.map((element) => {
      const descendants = element.querySelectorAll('*').length;
      const svgInternals = element.querySelectorAll('svg *').length;
      return {
        name: (element.querySelector('h3')?.textContent ?? element.textContent ?? '')
          .trim()
          .slice(0, 40),
        nodes: descendants + 1 - svgInternals,
        badged: element.querySelector('.palmares-badge') !== null,
      };
    }),
  );

  expect(counts).toHaveLength(4);

  for (const plate of counts) {
    // Le badge de concours coûte exactement un nœud : ≤ 19 pour une planche qui en
    // porte, ≤ 18 sinon (budget de `.docs/01-architecture.md` §4.9).
    const limit = plate.badged ? 19 : 18;
    expect(
      plate.nodes,
      `Planche « ${plate.name} » : ${plate.nodes} nœuds rendus (limite ${limit})`,
    ).toBeLessThanOrEqual(limit);
  }

  await test.info().attach('vitrine-planches', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
});

test('vitrine — la carte d’identité s’empile et aligne ses blocs à 320 et 390 px', async ({
  page,
}) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`/players/${fixture.primaryUserId}`);

    const identityCard = page.getByRole('group', { name: PLAYER_PROFILE.identityCardLabel });
    await expect(identityCard).toBeVisible();

    const crest = identityCard.locator('.profile-card-crest');
    const heading = identityCard.getByRole('heading', { level: 1 });
    const memberSince = identityCard.locator('p').first();
    const stats = identityCard.locator('dl');
    const rule = identityCard.locator('.brass-rule');
    await expect(heading).toBeVisible();
    await expect(memberSince).toContainText(PLAYER_PROFILE.memberSinceLabel);
    await expect(stats).toBeVisible();

    const crestBox = await crest.boundingBox();
    const headingBox = await heading.boundingBox();
    const memberSinceBox = await memberSince.boundingBox();
    const statsBox = await stats.boundingBox();
    const ruleBox = await rule.boundingBox();
    expect(crestBox, 'Monogramme mesurable').not.toBeNull();
    expect(headingBox, 'Nom mesurable').not.toBeNull();
    expect(memberSinceBox, 'Ancienneté mesurable').not.toBeNull();
    expect(statsBox, 'Statistiques mesurables').not.toBeNull();
    expect(ruleBox, 'Liseré mesurable').not.toBeNull();
    if (!crestBox || !headingBox || !memberSinceBox || !statsBox || !ruleBox) return;

    // Empilé : le bloc d'identité commence sous le monogramme, sans colonne vide
    // à sa droite sur toute la hauteur de la carte.
    expect(
      crestBox.y + crestBox.height,
      `À ${width} px, le contenu doit commencer sous le monogramme.`,
    ).toBeLessThanOrEqual(headingBox.y + 1);

    // Même axe gauche pour le nom, « Membre depuis » et les statistiques.
    expect(
      Math.abs(headingBox.x - memberSinceBox.x),
      `À ${width} px, « Membre depuis » partage le bord gauche du nom.`,
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs(statsBox.x - headingBox.x),
      `À ${width} px, les statistiques partagent le bord gauche du nom.`,
    ).toBeLessThanOrEqual(1);

    // Le liseré compense de 9 px le débordement de son fleuron gauche : son bord
    // visible (bord de la boîte moins le fleuron) tombe sur l'axe du nom.
    const fleuronLeft = await rule.evaluate(
      (element) => getComputedStyle(element, '::before').left,
    );
    expect(fleuronLeft).toBe('-9px');
    expect(
      Math.abs(ruleBox.x - 9 - headingBox.x),
      `À ${width} px, le fleuron gauche du liseré s'aligne sur le nom.`,
    ).toBeLessThanOrEqual(1);

    // Quand le joueur porte une bio, elle occupe l'espace à droite du monogramme
    // et le bloc identité reste dessous.
    const bio = identityCard.locator('.profile-card-bio');
    if ((await bio.count()) > 0) {
      const bioBox = await bio.boundingBox();
      expect(bioBox, `Bio mesurable à ${width} px`).not.toBeNull();
      if (bioBox) {
        expect(
          bioBox.x,
          `À ${width} px, la bio commence à droite du monogramme.`,
        ).toBeGreaterThanOrEqual(crestBox.x + crestBox.width - 1);
        expect(
          bioBox.y + bioBox.height,
          `À ${width} px, la bio passe avant le bloc identité.`,
        ).toBeLessThanOrEqual(headingBox.y + 1);
      }
    }

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(
      overflow.scrollWidth,
      `À ${width} px, aucun débordement horizontal.`,
    ).toBeLessThanOrEqual(overflow.innerWidth);
  }

  // Desktop : la composition repasse en ligne, monogramme à gauche du nom.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/players/${fixture.primaryUserId}`);
  const identityCard = page.getByRole('group', { name: PLAYER_PROFILE.identityCardLabel });
  await expect(identityCard).toBeVisible();
  const crestBox = await identityCard.locator('.profile-card-crest').boundingBox();
  const headingBox = await identityCard.getByRole('heading', { level: 1 }).boundingBox();
  expect(crestBox, 'Monogramme mesurable en desktop').not.toBeNull();
  expect(headingBox, 'Nom mesurable en desktop').not.toBeNull();
  if (!crestBox || !headingBox) return;
  expect(
    crestBox.x + crestBox.width,
    'En desktop, le nom reste à droite du monogramme.',
  ).toBeLessThanOrEqual(headingBox.x + 1);

  // En desktop, une bio éventuelle se glisse sous l'identité, sur l'axe gauche
  // du nom, dans la colonne de droite.
  const desktopBio = identityCard.locator('.profile-card-bio');
  if ((await desktopBio.count()) > 0) {
    const bioBox = await desktopBio.boundingBox();
    expect(bioBox, 'Bio mesurable en desktop').not.toBeNull();
    if (bioBox) {
      expect(
        Math.abs(bioBox.x - headingBox.x),
        'En desktop, la bio partage l’axe gauche du nom.',
      ).toBeLessThanOrEqual(1);
      expect(bioBox.y, 'En desktop, la bio passe sous le nom.').toBeGreaterThanOrEqual(
        headingBox.y,
      );
    }
  }
});
