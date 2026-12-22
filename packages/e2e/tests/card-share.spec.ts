import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import { isReferralCode } from '../../shared/src/referral';
import { expect, test } from '../fixtures/test';

// Le partage d'une carte depuis Le Cartel (phase « Le Cartel partage une image
// de sa carte »).
//
// Aucun rendu serveur : `lib/card-share.ts` compose l'image 1080 × 1350 au
// canvas, puis remet le `File` au partage natif ou, à défaut, le télécharge et
// copie l'invitation. Les cas ci-dessous regardent jouer le produit : un vrai
// clic sur l'icône de l'en-tête, un `File` capturé par un faux
// `navigator.share`, un téléchargement réel, et les octets du PNG relus pour
// vérifier la signature et l'en-tête IHDR.
//
// Le texte partagé ne doit jamais lier `/card/:id` (cette route répond
// `403 CARD_NOT_VISIBLE` à un tiers) : il finit donc par le lien de parrainage
// du joueur — `…/register?ref=<code>` —, et par l'origine publique en repli.

const SHARE_BUTTON = 'Partager cette carte';
const DOWNLOADED_COPIED = 'Image téléchargée et texte copié.';
const COLLECTION_TABLE = 'Liste des cartes de votre collection';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const SHARE_WIDTH = 1080;
const SHARE_HEIGHT = 1350;
const SHARE_FILE = /^hexamap-[a-z0-9-]+\.png$/;

/** Le lien de parrainage : dix caractères de l'alphabet du parrainage. */
const REFERRAL_LINK = /\/register\?ref=([a-km-np-z2-9]{10})$/;

/**
 * Vérifie l'invitation : jamais de lien vers `/card/:id`, et un texte qui finit
 * par le lien de parrainage du joueur. Le code est relu par la règle partagée
 * `isReferralCode`, jamais par une expression recopiée ici.
 */
function expectReferralInvitation(text: string, label: string): void {
  expect(text, `${label} — le texte ne lie jamais /card/:id`).not.toContain('/card/');
  const match = REFERRAL_LINK.exec(text);
  expect(match, `${label} — l’invitation finit par le lien de parrainage`).not.toBeNull();
  const code = match?.[1] ?? '';
  expect(isReferralCode(code), `${label} — code de parrainage invalide : ${code}`).toBe(true);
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

async function expectNoHorizontalOverflow(page: Page, label: string): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${label} — débordement horizontal`).toBeLessThanOrEqual(0);
}

/**
 * Ouvre Le Cartel d'une carte réellement possédée, puis rend l'en-tête qui
 * porte le bouton de partage à côté de « Retour ».
 *
 * La catégorie « Commune » est garantie par `global-setup.ts` (combo semé, plus
 * grattage jusqu'aux quatre catégories) : ouvrir « la première planche » sans
 * filtre serait un tirage au sort. Si la collection n'en contenait aucune, le
 * cas échouerait ici, bruyamment — jamais en inventant une carte.
 */
async function openOwnedCard(page: Page): Promise<Locator> {
  await page.goto('/collection');
  await expect(page.getByRole('table', { name: COLLECTION_TABLE })).toBeVisible();
  await page.getByRole('button', { name: 'Commune', exact: true }).click();

  const firstPlate = page.locator('a[href^="/card/"]').first();
  await expect(
    firstPlate,
    'La collection doit contenir au moins une commune ouvrable au Cartel.',
  ).toBeVisible();
  await firstPlate.click();
  await expect(page).toHaveURL(/\/card\/[0-9a-f-]{8,}/i);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const header = page.locator('main header').first();
  await expect(header.getByRole('button', { name: SHARE_BUTTON, exact: true })).toBeVisible();
  return header;
}

interface SharedPayload {
  name: string;
  type: string;
  size: number;
  text: string;
  title: string;
  fileCount: number;
  base64: string;
}

interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

type MaybeBoundingBox = BoundingBox | null;

/**
 * Simule l'API de partage de Chromium, absente en headless, et retient les
 * octets du fichier : c'est ce qui permet de relire le PNG dans le test.
 */
async function installNativeShare(page: Page): Promise<void> {
  await page.addInitScript(() => {
    interface Payload {
      name: string;
      type: string;
      size: number;
      text: string;
      title: string;
      fileCount: number;
      base64: string;
    }
    const holder = window as unknown as {
      __shared?: Payload;
      __shareCalls?: number;
    };

    async function fileToBase64(file: File): Promise<string> {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary);
    }

    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (payload: { files?: File[]; text?: string; title?: string }) => {
        holder.__shareCalls = (holder.__shareCalls ?? 0) + 1;
        const file = payload.files?.[0];
        holder.__shared = {
          name: file?.name ?? '',
          type: file?.type ?? '',
          size: file?.size ?? 0,
          text: payload.text ?? '',
          title: payload.title ?? '',
          fileCount: payload.files?.length ?? 0,
          base64: file === undefined ? '' : await fileToBase64(file),
        };
      },
    });
  });
}

/** Retire l'API de partage : le produit doit retomber sur le téléchargement. */
async function installFallback(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const holder = window as unknown as { __copied?: string };
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false });
    // Le presse-papiers est refusé en HTTPS headless. On le rend disponible pour
    // éprouver `fallback-copied`, dont l'annonce est la plus longue : c'est elle
    // qui débordait la colonne de droite de l'en-tête à 390 px. Le texte reçu est
    // retenu pour prouver qu'il porte bien le lien de parrainage.
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          holder.__copied = text;
        },
      },
    });
  });
}

async function expectHeaderOnDesktop(
  page: Page,
  header: Locator,
  share: Locator,
  back: Locator,
): Promise<void> {
  await expect(share).toBeVisible();
  await expect(back).toBeVisible();
  await expectNoHorizontalOverflow(page, 'Bureau');
  await header.screenshot({ path: 'test-results/card-share-entete-1280.png' });
}

async function expectShareTargetsTappable(
  share: Locator,
  back: Locator,
): Promise<{ shareBox: MaybeBoundingBox }> {
  const shareBox = await share.boundingBox();
  const backBox = await back.boundingBox();
  expect(shareBox, 'Le bouton de partage doit être mesurable').not.toBeNull();
  expect(backBox, 'Le bouton Retour doit être mesurable').not.toBeNull();
  expect(shareBox?.width ?? 0, 'Cible tactile du partage, largeur').toBeGreaterThanOrEqual(44);
  expect(shareBox?.height ?? 0, 'Cible tactile du partage, hauteur').toBeGreaterThanOrEqual(44);
  // Les deux contrôles partagent la même rangée, le partage à gauche de Retour.
  expect(shareBox?.y ?? 0).toBeLessThan((backBox?.y ?? 0) + (backBox?.height ?? 0));
  expect(backBox?.y ?? 0).toBeLessThan((shareBox?.y ?? 0) + (shareBox?.height ?? 0));
  expect((shareBox?.x ?? 0) + (shareBox?.width ?? 0)).toBeLessThanOrEqual((backBox?.x ?? 0) + 1);
  return { shareBox };
}

async function expectEyebrowClear(
  header: Locator,
  shareBox: MaybeBoundingBox,
): Promise<MaybeBoundingBox> {
  // L'eyebrow garde sa place et ne passe pas sous les deux cibles de 44 px.
  const eyebrow = header.locator('.salon-eyebrow');
  await expect(eyebrow).toBeVisible();
  const eyebrowBox = await eyebrow.boundingBox();
  expect(eyebrowBox, 'L’eyebrow doit être mesurable').not.toBeNull();
  expect(eyebrowBox?.width ?? 0, 'L’eyebrow ne doit pas être écrasée').toBeGreaterThan(0);
  expect(
    (eyebrowBox?.x ?? 0) + (eyebrowBox?.width ?? 0),
    'L’eyebrow ne doit pas passer sous le bouton de partage',
  ).toBeLessThanOrEqual((shareBox?.x ?? 0) + 1);
  return eyebrowBox;
}

async function expectRestingAnnouncement(
  header: Locator,
  eyebrowBox: MaybeBoundingBox,
): Promise<void> {
  // L'annonce est montée en permanence, vide au repos, sous la rangée.
  const restingStatus = header.getByRole('status');
  await expect(restingStatus).toHaveText('');
  const restingBox = await restingStatus.boundingBox();
  expect(restingBox, 'L’annonce doit être mesurable').not.toBeNull();
  expect(restingBox?.y ?? 0, 'L’annonce se place sous la rangée').toBeGreaterThanOrEqual(
    (eyebrowBox?.y ?? 0) + (eyebrowBox?.height ?? 0) - 1,
  );
}

test('card-share — le partage natif reçoit un PNG 1080×1350 qui ne lie pas la carte', async ({
  page,
}) => {
  await installNativeShare(page);

  const downloads: string[] = [];
  page.on('download', (download) => downloads.push(download.suggestedFilename()));

  const header = await openOwnedCard(page);
  const button = header.getByRole('button', { name: SHARE_BUTTON, exact: true });
  await expect(button).toHaveAttribute('aria-busy', 'false');

  await button.click();

  await expect
    .poll(async () =>
      page.evaluate(() => (window as unknown as { __shareCalls?: number }).__shareCalls ?? 0),
    )
    .toBe(1);

  const shared = await page.evaluate(
    () => (window as unknown as { __shared?: SharedPayload }).__shared ?? null,
  );
  expect(shared, 'Le partage natif doit avoir reçu une charge utile').not.toBeNull();
  const payload = shared as SharedPayload;

  expect(payload.fileCount, 'Un seul fichier est partagé').toBe(1);
  expect(payload.type).toBe('image/png');
  expect(payload.name).toMatch(SHARE_FILE);
  expect(payload.base64.length, 'Le fichier partagé ne doit pas être vide').toBeGreaterThan(0);

  const bytes = Buffer.from(payload.base64, 'base64');
  expect(bytes.length).toBe(payload.size);
  assertPngSize(bytes, 'Carte partagée');

  // La preuve visuelle du partage réel, relue hors du banc.
  await mkdir('test-results', { recursive: true });
  await writeFile('test-results/carte-partagee-1080x1350.png', bytes);

  expect(payload.text, 'L’invitation nomme Hexamap').toContain('Hexamap');
  expect(payload.text, 'Une invitation ne cite jamais une adresse électronique').not.toContain('@');
  // Le compte du banc n'a peut-être pas encore de code : `GET /referral` le crée
  // à la première demande. Le texte doit tomber sur ce lien, pas sur le repli.
  expectReferralInvitation(payload.text, 'Partage natif');

  // Le chemin natif abouti ne se replie pas, et le système a parlé.
  expect(downloads).toEqual([]);
  await expect(header.getByRole('status')).toHaveText('');
});

test('card-share — l’en-tête du Cartel porte le bouton à côté de Retour', async ({ page }) => {
  const header = await openOwnedCard(page);
  const share = header.getByRole('button', { name: SHARE_BUTTON, exact: true });
  const back = header.getByRole('button', { name: /Retour/ });

  await page.setViewportSize({ width: 1280, height: 900 });
  await expectHeaderOnDesktop(page, header, share, back);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(share).toBeVisible();
  await expect(back).toBeVisible();

  const { shareBox } = await expectShareTargetsTappable(share, back);

  await expectNoHorizontalOverflow(page, 'Téléphone');

  const eyebrowBox = await expectEyebrowClear(header, shareBox);
  await expectRestingAnnouncement(header, eyebrowBox);

  await header.screenshot({ path: 'test-results/card-share-entete-390.png' });
});

test('card-share — sans partage natif, le clic télécharge le PNG et l’annonce', async ({
  page,
}) => {
  await installFallback(page);

  const header = await openOwnedCard(page);
  const button = header.getByRole('button', { name: SHARE_BUTTON, exact: true });

  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);

  expect(download.suggestedFilename()).toMatch(SHARE_FILE);
  const filePath = await download.path();
  expect(filePath, 'Aucun fichier téléchargé').not.toBeNull();
  const buffer = await readFile(filePath as string);
  assertPngSize(buffer, 'PNG du repli');

  await expect(header.getByRole('status')).toHaveText(DOWNLOADED_COPIED);

  // Le repli copie le même texte que le partage natif : il finit lui aussi par
  // le lien de parrainage du joueur, jamais par une origine nue.
  const copied = await page.evaluate(
    () => (window as unknown as { __copied?: string }).__copied ?? '',
  );
  expect(copied, 'Le repli copie le texte de l’invitation').not.toBe('');
  expectReferralInvitation(copied, 'Texte copié');

  // L'état que le titulaire a vu : à 390 px, l'annonce pleine largeur tient sous
  // la rangée d'en-tête sans recouvrir l'eyebrow ni déborder de l'écran.
  await page.setViewportSize({ width: 390, height: 844 });
  const status = header.getByRole('status');
  await expect(status).toBeVisible();

  const eyebrowBox = await header.locator('.salon-eyebrow').boundingBox();
  const statusBox = await status.boundingBox();
  expect(eyebrowBox, 'L’eyebrow doit être mesurable').not.toBeNull();
  expect(statusBox, 'L’annonce doit être mesurable').not.toBeNull();
  expect(statusBox?.y ?? 0, 'L’annonce ne recouvre pas l’eyebrow').toBeGreaterThanOrEqual(
    (eyebrowBox?.y ?? 0) + (eyebrowBox?.height ?? 0) - 1,
  );
  expect(statusBox?.x ?? -1, 'L’annonce ne déborde pas à gauche').toBeGreaterThanOrEqual(0);
  expect(
    (statusBox?.x ?? 0) + (statusBox?.width ?? 0),
    'L’annonce ne déborde pas à droite',
  ).toBeLessThanOrEqual(390);
  expect(
    statusBox?.height ?? 0,
    'La ligne d’annonce garde sa hauteur réservée',
  ).toBeGreaterThanOrEqual(20);

  await expectNoHorizontalOverflow(page, 'Téléphone — annonce affichée');
  await header.screenshot({ path: 'test-results/card-share-annonce-390.png' });
});
