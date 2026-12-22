import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../fixtures/test';

// Phase 46 « Le Partage de L'Atlas » — le bouton qui compose deux images.
//
// La salle ne rend jamais un pixel côté serveur : c'est le navigateur qui
// compose, et `GET /api/v1/atlas/share` ne rend que des compteurs et des noms.
// Les cas ci-dessous regardent donc jouer le produit : la modale s'ouvre, les
// deux aperçus se composent, un téléchargement produit un vrai PNG de
// 1080 × 1350, le partage natif reçoit un `File` et son invitation, et une
// annulation ne laisse aucune trace. Aucun sélecteur `data-testid` : rôles et
// libellés français only, comme le veut le banc.

const MAP_TAB = 'Ma carte de France';
const STATS_TAB = 'Mes statistiques';
const MAP_FILE = 'hexamap-carte-de-france.png';
const STATS_FILE = 'hexamap-statistiques.png';

// L'apostrophe typographique vit dans le contenu ; la comparaison l'accepte
// droite ou courbe pour ne pas dépendre d'un caractère invisible.
const SHARE_IMAGE = /^Partager l.image$/;
const DOWNLOAD_IMAGE = /^Télécharger l.image$/;
const CLOSE = /^Fermer$/;
const MODAL_TITLE = /^Partager l.atlas$/i;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const SHARE_WIDTH = 1080;
const SHARE_HEIGHT = 1350;

function formatter(): Intl.NumberFormat {
  // `fr-FR` groupe par une espace fine insécable (U+202F) : on normalise les
  // blancs des deux côtés avant de comparer, sans jamais changer le chiffre.
  return new Intl.NumberFormat('fr-FR');
}

function normalizeSpaces(value: string): string {
  return value.replace(/[\s\u00a0\u202f]+/g, ' ');
}

function formattedNumber(value: number): string {
  return normalizeSpaces(formatter().format(value));
}

/** Vérifie la signature PNG et lit largeur/hauteur dans l'en-tête IHDR. */
function assertPngSize(buffer: Buffer, label: string): void {
  expect(buffer.length, `${label} — fichier vide`).toBeGreaterThan(24);
  for (let index = 0; index < PNG_SIGNATURE.length; index += 1) {
    expect(buffer[index], `${label} — signature PNG, octet ${index}`).toBe(PNG_SIGNATURE[index]);
  }
  expect(buffer.readUInt32BE(16), `${label} — largeur`).toBe(SHARE_WIDTH);
  expect(buffer.readUInt32BE(20), `${label} — hauteur`).toBe(SHARE_HEIGHT);
}

async function openShare(page: Page): Promise<Locator> {
  await page.goto('/atlas');
  await expect(page.getByRole('heading', { level: 1, name: "L'Atlas" })).toBeVisible();

  await page.getByRole('button', { name: 'Partager', exact: true }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  // La modale apparaît en fondu (200 ms, sans `transform`) : on attend la fin du
  // fondu avant de mesurer une boîte.
  await expect.poll(() => dialog.evaluate((node) => getComputedStyle(node).opacity)).toBe('1');
  await expect(dialog.getByRole('heading', { level: 2, name: MODAL_TITLE })).toBeVisible();
  return dialog;
}

/** Attend que l'aperçu soit composé : le bouton de téléchargement n'active qu'alors. */
async function waitForPreview(dialog: Locator): Promise<Locator> {
  const preview = dialog.getByRole('img');
  await expect(dialog.getByRole('button', { name: DOWNLOAD_IMAGE })).toBeEnabled();
  await expect(preview).toBeVisible();
  return preview;
}

async function downloadCurrent(dialog: Locator, page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: DOWNLOAD_IMAGE }).click(),
  ]);
  return download;
}

async function savedPng(download: Awaited<ReturnType<typeof downloadCurrent>>, label: string) {
  const filePath = await download.path();
  expect(filePath, `${label} — aucun fichier téléchargé`).not.toBeNull();
  const buffer = await readFile(filePath as string);
  assertPngSize(buffer, label);
}

async function expectNoHorizontalOverflow(page: Page, label: string): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${label} — débordement horizontal`).toBeLessThanOrEqual(0);
}

test('atlas-share — la modale s’ouvre et propose les deux images', async ({ page }) => {
  const dialog = await openShare(page);

  const mapTab = dialog.getByRole('tab', { name: MAP_TAB });
  const statsTab = dialog.getByRole('tab', { name: STATS_TAB });
  await expect(mapTab).toHaveAttribute('aria-selected', 'true');
  await expect(statsTab).toHaveAttribute('aria-selected', 'false');

  const preview = await waitForPreview(dialog);
  const alt = ((await preview.getAttribute('alt')) ?? '').trim();
  expect(alt.length, 'L’aperçu doit porter une description').toBeGreaterThan(10);

  await expect(dialog.getByRole('button', { name: SHARE_IMAGE })).toBeVisible();
  await expect(dialog.getByRole('button', { name: CLOSE })).toBeVisible();

  await expectNoHorizontalOverflow(page, 'Bureau');

  await page.screenshot({ path: 'test-results/atlas-share-map.png' });
});

test('atlas-share — l’image « carte de France » est un PNG 1080×1350', async ({ page }) => {
  const dialog = await openShare(page);
  await waitForPreview(dialog);

  const download = await downloadCurrent(dialog, page);
  expect(download.suggestedFilename()).toBe(MAP_FILE);

  await savedPng(download, 'Carte de France');
  await expect(dialog.getByRole('status')).toHaveText(/^Image téléchargée\.$/);
});

test('atlas-share — les statistiques affichent les compteurs réels et un PNG', async ({ page }) => {
  const response = await page.request.get('/api/v1/atlas/share');
  expect(response.ok(), 'La lecture du partage doit aboutir').toBe(true);
  const body = (await response.json()) as {
    counts: Record<string, { owned: number; total: number }>;
    regions: Array<{ code: string; nom: string; communesOwned: number; communesTotal: number }>;
  };

  const counts = Object.values(body.counts);
  expect(counts, 'Quatre compteurs sont attendus').toHaveLength(4);

  const dialog = await openShare(page);
  const mapPreview = await waitForPreview(dialog);
  const mapSrc = await mapPreview.getAttribute('src');

  await dialog.getByRole('tab', { name: STATS_TAB }).click();
  await expect(dialog.getByRole('tab', { name: STATS_TAB })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // La recomposition produit un nouvel objet : la source du blob change.
  await expect
    .poll(async () => {
      if ((await mapPreview.count()) === 0) return null;
      return mapPreview.getAttribute('src');
    })
    .not.toBe(mapSrc);
  const statsPreview = await waitForPreview(dialog);

  const countsLine = normalizeSpaces(
    (await dialog
      .getByText(/région/)
      .first()
      .textContent()) ?? '',
  );
  expect(countsLine, 'La ligne doit nommer les quatre catégories').toMatch(
    /région.*département.*commune.*rue/i,
  );
  for (const count of counts) {
    expect(countsLine, `Le compteur ${count.owned} doit venir de l’API`).toContain(
      formattedNumber(count.owned),
    );
  }

  const completeness = dialog.locator('section').filter({ hasText: /Complétude/ });
  await expect(completeness.getByRole('heading')).toBeVisible();
  const rows = completeness.getByRole('listitem');
  await expect(rows).toHaveCount(body.regions.length);
  for (const region of body.regions) {
    await expect(completeness.getByText(region.nom, { exact: true })).toBeVisible();
  }

  await page.screenshot({ path: 'test-results/atlas-share-stats.png' });

  const alt = ((await statsPreview.getAttribute('alt')) ?? '').trim();
  expect(alt.length).toBeGreaterThan(10);

  const download = await downloadCurrent(dialog, page);
  expect(download.suggestedFilename()).toBe(STATS_FILE);
  await savedPng(download, 'Statistiques');
});

/** Simule l'API de partage native de Chromium : elle n'existe pas en headless. */
async function installNativeShare(page: Page, behaviour: 'share' | 'cancel'): Promise<void> {
  await page.addInitScript((mode) => {
    const holder = window as unknown as {
      __shared?: {
        name: string;
        type: string;
        size: number;
        text: string;
        title: string;
        fileCount: number;
      };
      __shareCalls?: number;
    };
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (payload: { files?: File[]; text?: string; title?: string }) => {
        holder.__shareCalls = (holder.__shareCalls ?? 0) + 1;
        if (mode === 'cancel') {
          throw new DOMException('annulé', 'AbortError');
        }
        const file = payload.files?.[0];
        holder.__shared = {
          name: file?.name ?? '',
          type: file?.type ?? '',
          size: file?.size ?? 0,
          text: payload.text ?? '',
          title: payload.title ?? '',
          fileCount: payload.files?.length ?? 0,
        };
      },
    });
  }, behaviour);
}

test('atlas-share — le partage natif reçoit un fichier et une invitation', async ({ page }) => {
  await installNativeShare(page, 'share');

  const downloads: string[] = [];
  page.on('download', (download) => downloads.push(download.suggestedFilename()));

  const dialog = await openShare(page);
  await waitForPreview(dialog);

  await dialog.getByRole('button', { name: SHARE_IMAGE }).click();

  await expect
    .poll(async () =>
      page.evaluate(() => (window as unknown as { __shareCalls?: number }).__shareCalls ?? 0),
    )
    .toBe(1);

  const shared = await page.evaluate(
    () => (window as unknown as { __shared?: Record<string, unknown> }).__shared ?? null,
  );
  expect(shared, 'Le partage natif doit avoir reçu une charge utile').not.toBeNull();
  const payload = shared as {
    name: string;
    type: string;
    size: number;
    text: string;
    title: string;
    fileCount: number;
  };

  expect(payload.fileCount).toBe(1);
  expect(payload.name).toBe(MAP_FILE);
  expect(payload.type).toBe('image/png');
  expect(payload.size, 'Le fichier partagé ne doit pas être vide').toBeGreaterThan(0);
  expect(payload.text).toContain('Hexamap');

  const origin = await page.evaluate(() => window.location.origin);
  expect(payload.text).toContain(origin);
  expect(payload.text, 'Une invitation ne cite jamais une adresse électronique').not.toContain('@');

  // Le chemin natif abouti ne se replie pas : aucun téléchargement.
  expect(downloads).toEqual([]);
  await expect(dialog).toBeVisible();
});

test('atlas-share — une annulation de partage est silencieuse', async ({ page }) => {
  await installNativeShare(page, 'cancel');

  const downloads: string[] = [];
  page.on('download', (download) => downloads.push(download.suggestedFilename()));

  const dialog = await openShare(page);
  await waitForPreview(dialog);

  await dialog.getByRole('button', { name: SHARE_IMAGE }).click();

  // Le gestionnaire a bien été appelé : c'est lui qui a rejeté en `AbortError`.
  await expect
    .poll(async () =>
      page.evaluate(() => (window as unknown as { __shareCalls?: number }).__shareCalls ?? 0),
    )
    .toBe(1);

  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('status')).toHaveText('');
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  expect(downloads).toEqual([]);
});

test.describe('atlas-share — 390 px', () => {
  test('atlas-share — la modale tient sur un téléphone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const dialog = await openShare(page);

    await waitForPreview(dialog);
    await expectNoHorizontalOverflow(page, 'Téléphone');

    const close = dialog.getByRole('button', { name: CLOSE });
    const box = await close.boundingBox();
    expect(box, 'Le bouton Fermer doit être mesurable').not.toBeNull();
    expect(box?.width ?? 0, 'Cible tactile du bouton Fermer, largeur').toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0, 'Cible tactile du bouton Fermer, hauteur').toBeGreaterThanOrEqual(44);

    // Aucun texte visible ne descend sous la lisibilité plancher.
    const offenders = await dialog.evaluate((node) => {
      const skipped = new Set(['SCRIPT', 'STYLE', 'SVG', 'PATH', 'TITLE', 'DESC']);

      // Texte porté en propre par le nœud, hors descendants.
      const ownTextOf = (element: Element): string =>
        Array.from(element.childNodes)
          .filter((child) => child.nodeType === Node.TEXT_NODE)
          .map((child) => (child.textContent ?? '').trim())
          .join('');

      // Taille du texte porté en propre par le nœud, ou null s'il n'en porte
      // pas ou ne rend rien.
      const visibleSizeOf = (element: Element): number | null => {
        if (ownTextOf(element) === '') return null;
        if (element.getClientRects().length === 0) return null;
        const size = Number.parseFloat(getComputedStyle(element).fontSize);
        return Number.isFinite(size) ? size : null;
      };

      // Étiquette du texte trop petit, ou null si le nœud n'en porte pas.
      const tooSmallLabel = (element: Element): string | null => {
        const size = visibleSizeOf(element);
        if (size === null) return null;
        if (size >= 10) return null;
        return `${element.tagName} à ${size} px`;
      };

      const tooSmall: string[] = [];
      for (const element of Array.from(node.querySelectorAll('*'))) {
        if (skipped.has(element.tagName)) continue;
        const label = tooSmallLabel(element);
        if (label !== null) tooSmall.push(label);
      }
      return tooSmall;
    });
    expect(offenders, 'Aucun texte sous 10 px dans la modale').toEqual([]);

    await page.screenshot({ path: 'test-results/atlas-share-mobile.png' });
  });
});
