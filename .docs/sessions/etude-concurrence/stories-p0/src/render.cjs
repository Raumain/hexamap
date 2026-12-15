const { chromium } = require('/home/raumain/Documents/code/insta-slop/node_modules/playwright-core');
const path = require('path');
const fs = require('fs');
const os = require('os');

const SRC = __dirname;
const OUT = path.resolve(__dirname, '..');
const CHROME = process.env.CHROME_PATH || path.join(os.homedir(), '.cache/ms-playwright/chromium-1248/chrome-linux64/chrome');
const STORIES = [
  ['1', '01-decouverte-sans-compte'],
  ['2', '02-carnet-de-bienvenue'],
  ['3', '03-quetes-et-serie'],
  ['4', '04-souhaits-et-comptoir'],
  ['5', '05-atlas-completion-score'],
  ['6', '06-entrer-au-cabinet'],
  ['7', '07-relance-j3-quetes'],
];

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--force-color-profile=srgb', '--hide-scrollbars'] });
  const ctx = await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console:' + m.text()); });
  for (const [n, name] of STORIES) {
    const url = 'file://' + path.join(SRC, 'stories.html') + '?story=' + n;
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => window.__ready === true, { timeout: 15000 });
    await page.waitForTimeout(120);
    const jpg = path.join(OUT, name + '.jpg');
    const png = path.join(OUT, name + '.png');
    await page.screenshot({ path: jpg, type: 'jpeg', quality: 93 });
    await page.screenshot({ path: png, type: 'png' });
    console.log(name, fs.statSync(jpg).size, fs.statSync(png).size);
  }
  console.log('erreurs page :', errors.length ? errors : 'aucune');
  await browser.close();
})();
