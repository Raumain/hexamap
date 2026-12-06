const { chromium } = require('@playwright/test');
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 3, ignoreHTTPSErrors: true });
  const p = await c.newPage();
  await p.goto('https://hexamap.test/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  const plates = p.locator('article.exhibit');
  const n = await plates.count();
  console.log('planches:', n);
  for (let i = 0; i < n; i += 1) {
    const el = plates.nth(i);
    const txt = (await el.innerText()).replace(/\n+/g, ' | ');
    await el.screenshot({ path: `/app/.docs/sessions/tiktok/motion/plates/plate-${i}.png`, omitBackground: true });
    console.log(i, txt.slice(0, 80));
  }
  await b.close();
})();
