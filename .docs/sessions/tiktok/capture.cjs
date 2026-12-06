// Capture de vraies séquences pour la vidéo de promotion.
// Lancé dans le conteneur Playwright du banc :
//   node /app/.docs/sessions/tiktok/capture.cjs
// Sort deux clips 720x1280 (accueil, relevé) et imprime la carte révélée.

const { chromium } = require('@playwright/test');

const BASE = 'https://hexamap.test';
const OUT = '/app/.docs/sessions/tiktok/raw';
const VIEW = { width: 720, height: 1280 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CELL = /^Case \d+, non révélée$/;
const PANEL = /Station|Belvédère|Rénovation/i;

async function drag(page, box, passes) {
  const rows = [0.16, 0.32, 0.5, 0.68, 0.84].slice(0, passes);
  for (let r = 0; r < rows.length; r += 1) {
    const y = box.y + box.height * rows[r];
    const left = box.x + box.width * 0.1;
    const right = box.x + box.width * 0.9;
    const forward = r % 2 === 0;
    await page.mouse.move(forward ? left : right, y);
    await page.mouse.down();
    const steps = 12;
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      const x = forward ? left + (right - left) * t : right - (right - left) * t;
      await page.mouse.move(x, y);
      await sleep(26);
    }
    await page.mouse.up();
    await sleep(90);
  }
}

async function waitReveal(page, before) {
  const cells = page.getByRole('button', { name: CELL });
  for (let i = 0; i < 40; i += 1) {
    if ((await cells.count()) < before) return true;
    await sleep(150);
  }
  return false;
}

async function revealedLabels(page) {
  return page.locator('span.sr-only').evaluateAll((nodes) =>
    nodes
      .map((node) => (node.textContent || '').trim())
      .filter((text) => text.startsWith('Agrandir la case')),
  );
}

(async () => {
  const browser = await chromium.launch();

  // --- Clip 1 : l'accueil public, défilement lent -------------------------
  const anon = await browser.newContext({
    viewport: VIEW,
    deviceScaleFactor: 1,
    ignoreHTTPSErrors: true,
    recordVideo: { dir: OUT, size: VIEW },
  });
  const home = await anon.newPage();
  await home.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await sleep(2600);
  for (let i = 0; i < 26; i += 1) {
    await home.mouse.wheel(0, 42);
    await sleep(70);
  }
  await sleep(1400);
  await home.screenshot({ path: '/app/.docs/sessions/tiktok/clips/poster-accueil.png' });
  console.log('CLIP accueil:', await home.video().path());
  await anon.close();

  // --- Clip 2 : Le Relevé, un vrai ticket, un vrai grattage --------------
  const ctx = await browser.newContext({
    viewport: VIEW,
    deviceScaleFactor: 1,
    ignoreHTTPSErrors: true,
    storageState: '/app/packages/e2e/.auth/state.json',
    recordVideo: { dir: OUT, size: VIEW },
  });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/releve`, { waitUntil: 'networkidle' });
  await sleep(1800);

  const open = page.getByRole('button', { name: /Obtenir un ticket/i });
  const resume = page.getByRole('link', { name: /Reprendre mon ticket/i });
  if ((await open.count()) > 0) {
    await open.first().click();
    await sleep(3000);
  } else if ((await resume.count()) > 0) {
    await resume.first().click();
    await sleep(3000);
  }

  const cells = page.getByRole('button', { name: CELL });
  console.log('cases à gratter:', await cells.count());

  let cardLabel = '';
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const count = await cells.count();
    if (count === 0) break;
    const before = await revealedLabels(page);
    const box = await cells.nth(0).boundingBox();
    if (!box) break;

    await drag(page, box, 5);
    let ok = await waitReveal(page, count);
    if (!ok) {
      await drag(page, box, 5);
      ok = await waitReveal(page, count);
      if (!ok) {
        console.log('case non révélée, on passe');
        continue;
      }
    }
    await sleep(1400);

    const after = await revealedLabels(page);
    const fresh = after.find((label) => !before.includes(label)) || '';
    if (!fresh || PANEL.test(fresh)) {
      console.log('panneau ou case muette, on gratte ailleurs :', fresh);
      await page.keyboard.press('Escape');
      await sleep(400);
      continue;
    }
    cardLabel = fresh;
    console.log('carte retenue :', fresh);
    break;
  }

  await sleep(2600);
  await page.screenshot({ path: '/app/.docs/sessions/tiktok/clips/poster-revele.png' });
  console.log('CLIP releve:', await page.video().path());
  console.log('CARD:', cardLabel || '(aucune)');

  await ctx.close();
  await browser.close();
})();
