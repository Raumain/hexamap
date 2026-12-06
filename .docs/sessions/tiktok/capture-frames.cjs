const { chromium } = require('@playwright/test');
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const p = await c.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto('file:///app/.docs/sessions/tiktok/motion/scene.html', { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(500);
  const fps = 30;
  const dur = await p.evaluate(() => window.DURATION);
  const total = Math.round(fps * dur);
  console.log('durée', dur, 'images', total);
  for (let i = 0; i < total; i += 1) {
    await p.evaluate((t) => window.seek(t), i / fps);
    await p.screenshot({ path: `/app/.docs/sessions/tiktok/motion/frames/f${String(i).padStart(4, '0')}.png` });
  }
  console.log('erreurs page :', errors.length ? errors : 'aucune');
  await b.close();
})();
