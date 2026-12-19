import { expect, test } from '@playwright/test';
import { noindexHead, publicHead, seoForPath } from '../../../apps/web/src/lib/seo';

// Phase 54 « Le fond SEO » — I-005 de `.docs/09-idees.md`.
//
// Trois choses se voient dans un vrai navigateur, et une quatrième se vérifie
// sans lui : le titre est propre à la page, la canonique désigne l'origine
// servie, une salle de jeu refuse l'indexation, et la table des métadonnées ne
// fige aucune origine. Un contrôle qui compile n'est pas un contrôle qui marche.

/** Une origine de test, choisie pour ne jamais ressembler à celle du dépôt. */
const TEST_ORIGIN = 'https://exemple.test';

test('I-005 — deux salles publiques portent des titres différents', async ({ page }) => {
  // Le titre est posé par un `useEffect`, après le montage de React et donc
  // après l'événement `load` que `goto` attend : on attend qu'il soit appliqué
  // avant de le lire, sur une condition et jamais sur une durée.
  await page.goto('/rarete');
  await expect(page).toHaveTitle('Les raretés — Hexamap');
  const rareteTitle = await page.title();

  await page.goto('/mentions-legales');
  await expect(page).toHaveTitle('Mentions légales — Hexamap');
  const legalTitle = await page.title();

  // La marque s'écrit de façon constante : c'est ce que Google associe à
  // l'entité, et I-005 en fait un point d'identité.
  expect(rareteTitle).toContain('Hexamap');
  expect(legalTitle).toContain('Hexamap');
  expect(rareteTitle).not.toBe(legalTitle);
});

test('I-005 — la racine porte une canonique absolue et unique', async ({ page }) => {
  await page.goto('/');

  const canonical = page.locator('link[rel="canonical"]');
  await expect(canonical, 'La racine doit désigner exactement une originale').toHaveCount(1);

  const href = await canonical.getAttribute('href');
  // L'origine est celle du déploiement interrogé, jamais une constante : le banc
  // tourne sous `https://hexamap.test`, pas sous `https://hexamap.fr`.
  expect(href).toBe(`${new URL(page.url()).origin}/`);
  expect(href).not.toContain('localhost');
});

test('I-005 — une salle derrière session porte noindex', async ({ page }) => {
  await page.goto('/collection');

  const robots = page.locator('meta[name="robots"]');
  await expect(robots).toHaveCount(1);
  await expect(robots).toHaveAttribute('content', /noindex/);

  // Une salle de jeu ne désigne aucune originale, et le balisage de la racine ne
  // doit pas laisser sa canonique derrière lui.
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
});

test('I-005 — la table des métadonnées ne fige aucune origine', () => {
  const publicPage = seoForPath('/rarete', TEST_ORIGIN);
  expect(publicPage?.robots).toContain('index');
  expect(publicPage?.canonical).toBe(`${TEST_ORIGIN}/rarete`);

  for (const path of ['/regles', '/decouverte']) {
    const page = seoForPath(path, TEST_ORIGIN);
    expect(page?.robots, path).toContain('index');
    expect(page?.canonical, path).toBe(`${TEST_ORIGIN}${path}`);
  }

  // Une salle privée refuse l'indexation et ne désigne aucune originale.
  const privatePage = seoForPath('/collection', TEST_ORIGIN);
  expect(privatePage?.robots).toContain('noindex');
  expect(privatePage?.canonical).toBeNull();

  // La vitrine nomme le joueur via `playerShowcaseMeta` (partagé avec le
  // prérendu serveur) : sa route ne fixe donc rien elle-même.
  expect(seoForPath('/players/quelquun', TEST_ORIGIN)).toBeNull();

  // Un chemin inconnu ne s'indexe pas — une page introuvable n'a rien à vendre.
  expect(seoForPath('/inexistant', TEST_ORIGIN)?.robots).toContain('noindex');

  // Les deux aides prennent l'origine en paramètre : aucune URL absolue en dur.
  const descriptor = publicHead({
    title: 'Titre',
    description: 'Description',
    path: '/x',
    origin: TEST_ORIGIN,
  });
  expect(descriptor.canonical).toBe(`${TEST_ORIGIN}/x`);
  expect(noindexHead({ title: 'Titre' }).canonical).toBeNull();
});

test('I-005 — le sitemap est servi par l’API de production, sur l’origine publique', async ({
  request,
}) => {
  // La spécification tape `app.handle` en développement ; ce cas tape le
  // déploiement réel : l'API sert elle-même le SPA derrière Caddy, et
  // `/sitemap.xml` doit être une route — jamais le repli `index.html`.
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  expect(sitemap.headers()['content-type']).toContain('application/xml');

  const body = await sitemap.text();
  expect(body).toContain('<urlset');
  expect(body).toContain('<loc>https://hexamap.test/</loc>');
  expect(body).toContain('<loc>https://hexamap.test/regles</loc>');
  expect(body).toContain('<loc>https://hexamap.test/decouverte</loc>');
  expect(body).not.toContain('/api/');
  expect(body).not.toContain('http://localhost');

  const robots = await request.get('/robots.txt');
  expect(robots.status()).toBe(200);
  expect(robots.headers()['content-type']).toContain('text/plain');
  expect(await robots.text()).toContain('Sitemap: https://hexamap.test/sitemap.xml');
});

test('I-005 — index.html porte le JSON-LD de la marque', async ({ page }) => {
  await page.goto('/mentions-legales');

  // Deux graphes cohabitent : le fichier statique d'`index.html` (marque) et le
  // bloc injecté par le repli SPA selon le chemin (`seo-html.ts`). Le parseur du
  // moteur lit les deux avant toute exécution, et le navigateur les garde dans
  // le DOM. On agrège donc leurs types au lieu d'en attendre un seul.
  const scripts = page.locator('script[type="application/ld+json"]');
  await expect(scripts.first()).toBeAttached();

  const raws = await scripts.allTextContents();
  const types = raws.flatMap((raw) => {
    const graph = JSON.parse(raw) as {
      '@context'?: string;
      '@type'?: string;
      '@graph'?: { '@type'?: string }[];
    };
    expect(graph['@context']).toBe('https://schema.org');
    return (graph['@graph'] ?? [{ '@type': graph['@type'] }]).map((node) => node['@type']);
  });

  expect(types).toContain('Organization');
  expect(types).toContain('WebSite');
});

// La bascule des routes : `/` est la présentation publique, le tableau de bord
// vit au `/releve`, et `/home` n'est plus qu'une redirection. Ces cas tournent
// **sans session** — la présentation publique doit être lisible par un robot,
// et la salle du joueur doit refuser un visiteur anonyme.
test.describe('I-005 — la présentation publique et la bascule', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('la racine rend la présentation publique, jamais le Seuil', async ({ page }) => {
    await page.goto('/');

    // La page d'accueil est un vrai document public : son titre de niveau 1 est
    // présent, et l'entrée vers la découverte (P0.5) est offerte.
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const discoveryEntry = page.locator('a[href="/decouverte"]').first();
    await expect(discoveryEntry).toBeVisible();

    // Ce n'est pas l'écran de connexion : ni formulaire de mot de passe, ni
    // redirection vers Le Seuil.
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
    await expect(page).not.toHaveURL(/\/login/);

    // Depuis la découverte, le chemin d'inscription reste offert au visiteur
    // anonyme.
    await discoveryEntry.click();
    await expect(page).toHaveURL(/\/decouverte$/);
    await expect(page.locator('a[href="/register"]').first()).toBeVisible();
  });

  test('Le Relevé reste derrière session et renvoie anonyme au Seuil', async ({ page }) => {
    await page.goto('/releve', { waitUntil: 'domcontentloaded' });

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator('input[type="password"]')).toBeVisible();
  });

  test('/home redirige vers la racine', async ({ page }) => {
    await page.goto('/home', { waitUntil: 'domcontentloaded' });

    await expect(page).toHaveURL((url) => url.pathname === '/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});

// Le HTML **servi** par le repli SPA porte ses métadonnées avant toute
// hydratation : c'est le document qu'un robot qui n'exécute pas le JavaScript
// lit, et il ne doit pas être celui d'une autre page. Ces cas lisent la réponse
// HTTP, pas le DOM.
test.describe('I-005 — le HTML servi porte ses métadonnées', () => {
  test('la racine porte Open Graph et une canonique absolue', async ({ request }) => {
    const response = await request.get('/');
    expect(response.status()).toBe(200);

    const html = await response.text();
    expect(html).toContain('property="og:title"');

    const ogImage = html.match(/property="og:image" content="([^"]+)"/)?.[1];
    expect(ogImage, 'og:image doit être présent').toBeDefined();
    expect(ogImage, 'og:image doit être une URL absolue').toMatch(/^https?:\/\//);

    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    expect(canonical, 'la canonique doit être présente').toBeDefined();
    expect(canonical, 'la canonique doit être une URL absolue').toMatch(/^https?:\/\//);
  });

  test('une salle derrière session est servie en noindex', async ({ request }) => {
    const response = await request.get('/collection');
    expect(response.status()).toBe(200);

    const html = await response.text();
    expect(html).toContain('name="robots" content="noindex, nofollow"');
    expect(html).not.toContain('name="robots" content="index, follow"');
  });
});
