import { expect, type Page, test } from '@playwright/test';
import {
  ROOM_RULES,
  ROOM_RULES_UI,
  type RoomRuleKey,
  RULES_HOME,
} from '../../../apps/web/src/content/rules';
import { CIRCLES_ENABLED } from '../../shared/src/circles';

// Les règles des salles : section `#regles` de la vitrine `/`, repère « Les règles
// du jeu » du rail et de la feuille mobile, et panneaux « ? » ouverts depuis
// l'en-tête de chaque salle. Les sélecteurs restent orientés utilisateur.

const MOBILE = { width: 390, height: 844 } as const;

const FORBIDDEN_JARGON = [
  /\bserveur\b/i,
  /\bapi\b/i,
  /\bcss\b/i,
  /\bseed\b/i,
  /\bcache\b/i,
  /\bp1\b/i,
  /\bhmac\b/i,
  /\breférentiel\b/i,
  /\bbase de données\b/i,
  /\bmigration\b/i,
  /\btechnique\b/i,
  /\bsystème\b/i,
  /\bédition 2026\b/i,
] as const;

async function expectNoOverflow(page: Page, room: string): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, `Débordement horizontal sur ${room}`).toBeLessThanOrEqual(0);
}

const ROOMS: ReadonlyArray<{ path: string; room: RoomRuleKey }> = [
  ...(CIRCLES_ENABLED ? [{ path: '/cercles', room: 'cercles' as const }] : []),
  { path: '/patrimoine', room: 'patrimoine' },
  { path: '/quetes', room: 'quetes' },
  { path: '/souhaits', room: 'souhaits' },
  { path: '/atelier', room: 'atelier' },
  { path: '/market', room: 'market' },
  { path: '/atlas', room: 'atlas' },
];

test('accueil — la section « Règles des salles » explique chaque salle en langage simple', async ({
  page,
}) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const section = page.locator('section#regles');
  await expect(section).toBeVisible();
  await expect(section.getByRole('heading', { level: 2, name: RULES_HOME.title })).toBeVisible();
  await expect(section).toHaveAttribute('aria-labelledby', 'regles-title');

  for (const card of RULES_HOME.cards) {
    await expect(section.getByRole('heading', { level: 3, name: card.title })).toBeVisible();
    await expect(section.getByRole('link', { name: card.linkLabel })).toHaveAttribute(
      'href',
      card.to,
    );
  }

  // Les règles sont compréhensibles par un joueur débutant : les notions clés
  // sont dites simplement, sans jargon technique ni édition 2026.
  const text = (await section.textContent()) ?? '';
  const phrases = [
    'ex æquo',
    'cartes différentes',
    '5 fragments',
    'Souhaitée',
    'charge bonus',
    ...(CIRCLES_ENABLED ? ['Épiques, Légendaires et Mythiques'] : []),
  ];
  for (const phrase of phrases) {
    expect(text, `Les règles de l’accueil doivent expliquer « ${phrase} »`).toContain(phrase);
  }
  if (!CIRCLES_ENABLED) {
    await expect(section.getByRole('heading', { level: 3, name: 'Les Cercles' })).toHaveCount(0);
  }
  for (const pattern of FORBIDDEN_JARGON) {
    expect(text, `Jargon technique interdit dans les règles : ${pattern}`).not.toMatch(pattern);
  }

  await page.setViewportSize(MOBILE);
  await expectNoOverflow(page, '/');
});

test.describe('navigation vers les règles', () => {
  test('le rail desktop mène à /regles', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/releve', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

    const link = page.locator('aside').getByRole('link', { name: 'Les règles du jeu' });
    await expect(link).toHaveAttribute('href', '/regles');
    await link.click();

    await expect(page).toHaveURL((url) => url.pathname === '/regles');
    await expect(page.getByRole('heading', { level: 1, name: 'Les règles du jeu' })).toBeVisible();
  });

  test('la feuille Plus mobile mène à /regles avec une cible de 44 px', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await page.goto('/releve', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

    const more = page.getByRole('button', { name: 'Plus', exact: true });
    await more.click();
    const sheet = page.getByRole('dialog', { name: 'Autres salles' });
    await expect(sheet).toBeVisible();

    const link = sheet.getByRole('link', { name: 'Les règles du jeu' });
    await expect(link).toHaveAttribute('href', '/regles');
    const box = await link.boundingBox();
    expect(box?.height ?? 0, 'Cible tactile « Les règles du jeu »').toBeGreaterThanOrEqual(44);

    await link.click();
    await expect(page).toHaveURL((url) => url.pathname === '/regles');
    await expect(page.getByRole('heading', { level: 1, name: 'Les règles du jeu' })).toBeVisible();
    await expectNoOverflow(page, '/regles');
  });
});

test('salles — le bouton « ? » près du titre ouvre et ferme les règles au clavier et au clic', async ({
  page,
}) => {
  await page.setViewportSize(MOBILE);

  for (const { path, room } of ROOMS) {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    const heading = page.getByRole('heading', { level: 1 }).first();
    await expect(heading).toBeVisible();
    await expectNoOverflow(page, path);

    const title = ((await heading.textContent()) ?? '').trim();
    const button = page.getByRole('button', {
      name: ROOM_RULES_UI.buttonLabel(title),
      exact: true,
    });
    await expect(button).toBeVisible();

    const buttonBox = await button.boundingBox();
    expect(
      buttonBox?.height ?? 0,
      `Cible tactile du bouton « ? » sur ${path}`,
    ).toBeGreaterThanOrEqual(44);
    expect(
      buttonBox?.width ?? 0,
      `Largeur de la cible du bouton « ? » sur ${path}`,
    ).toBeGreaterThanOrEqual(44);

    const headingBox = await heading.boundingBox();
    expect(headingBox, `Titre mesurable sur ${path}`).not.toBeNull();
    if (buttonBox && headingBox) {
      expect(buttonBox.x, `Le « ? » est à droite du titre sur ${path}`).toBeGreaterThanOrEqual(
        headingBox.x,
      );
      expect(buttonBox.y, `Le « ? » longe le titre sur ${path}`).toBeLessThan(
        headingBox.y + headingBox.height,
      );
      expect(buttonBox.y + buttonBox.height).toBeGreaterThan(headingBox.y);
    }

    await expect(button).toHaveAttribute('aria-expanded', 'false');
    const panelId = await button.getAttribute('aria-controls');
    expect(panelId, `aria-controls sur ${path}`).toBeTruthy();

    const panelById = page.locator(`[id="${panelId ?? ''}"]`);
    await expect(panelById).toHaveCount(0);

    // Ouverture au clavier (Entrée), fermeture avec Échap, focus rendu au bouton.
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    const panel = page.getByRole('region', { name: ROOM_RULES_UI.panelLabel(title) });
    await expect(panel).toHaveAttribute('id', panelId ?? '');
    await expect(panel).toBeVisible();
    await expect(panel.getByText(ROOM_RULES[room].points[0] ?? '', { exact: false })).toBeVisible();
    await expect(panel.getByRole('link', { name: ROOM_RULES_UI.homeLink })).toHaveAttribute(
      'href',
      '/regles',
    );
    await expectNoOverflow(page, `${path} (règles ouvertes)`);

    await page.keyboard.press('Escape');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(panelById).toHaveCount(0);
    await expect(button).toBeFocused();

    // Ouverture et fermeture au clic ou au toucher.
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(panel).toBeVisible();
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(panelById).toHaveCount(0);
    await expectNoOverflow(page, `${path} (règles fermées)`);
  }
});
