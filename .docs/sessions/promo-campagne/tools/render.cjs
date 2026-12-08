/* Rendu image par image d'un film Hexamap.
   Usage :
     node render.cjs --film 1 --fps 30                 (toutes les images)
     node render.cjs --film 1 --times 1.5,6,13.5       (images de contrôle)
*/
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const args = process.argv.slice(2);
const get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const film = get('film', '1');
const fps = Number(get('fps', '30'));
const times = get('times', null);
const scale = Number(get('scale', '1'));
const fmt = get('fmt', 'png');
const ext = fmt === 'jpeg' ? 'jpg' : 'png';

const ROOT = path.resolve(__dirname, '..');
const CHROME = process.env.CHROME_PATH ||
  require('os').homedir() + '/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

(async () => {
  const browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--no-sandbox', '--force-color-profile=srgb', '--hide-scrollbars'],
  });
  const ctx = await browser.newContext({
    viewport: { width: 1080, height: 1920 },
    deviceScaleFactor: scale,
  });
  const page = await ctx.newPage();
  const cdp = fmt === 'jpeg' ? await ctx.newCDPSession(page) : null;
  async function shot(file) {
    if (cdp) {
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, optimizeForSpeed: true });
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
    } else {
      await page.screenshot({ path: file });
    }
  }
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console:' + m.text()); });

  const url = 'file://' + path.join(ROOT, 'src', 'scene.html') + '?film=' + film;
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => window.__ready === true, { timeout: 15000 });

  const outDir = path.join(ROOT, 'frames', 'film' + film);
  fs.mkdirSync(outDir, { recursive: true });

  if (times) {
    for (const s of times.split(',')) {
      const t = Number(s);
      await page.evaluate((tt) => window.seek(tt), t);
      const f = path.join(outDir, `t_${String(t).replace('.', '_')}.png`);
      await shot(f);
      console.log('frame', f);
    }
  } else {
    const dur = await page.evaluate(() => window.DURATION);
    const total = Math.round(fps * dur);
    console.log('film', film, 'durée', dur, 'images', total);
    for (let i = 0; i < total; i++) {
      await page.evaluate((tt) => window.seek(tt), i / fps);
      await shot(path.join(outDir, 'f' + String(i).padStart(5, '0') + '.' + ext));
      if (i % 60 === 0) process.stdout.write('.');
    }
    process.stdout.write('\n');
  }
  console.log('erreurs page :', errors.length ? errors : 'aucune');
  await browser.close();
})();
