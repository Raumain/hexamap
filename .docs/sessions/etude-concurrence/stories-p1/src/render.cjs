/**
 * Rendu des stories Instagram P1 — 1080 × 1920, PNG master + JPG qualité 93.
 *
 * Aucun module npm : pilote Chromium par le protocole DevTools (WebSocket
 * natif de Node 22+). À exécuter uniquement dans le conteneur Playwright :
 *
 *   docker run --rm --network none \
 *     -v "$PWD":/work -w /work \
 *     mcr.microsoft.com/playwright:v1.65.1-noble \
 *     node .docs/sessions/etude-concurrence/stories-p1/src/render.cjs
 */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const SRC = __dirname;
const OUT = path.resolve(__dirname, '..');
const CHROME =
  process.env.CHROME_PATH || '/ms-playwright/chromium-1255/chrome-linux64/chrome';
const STORIES = [
  ['1', '01-defis-du-cadastre'],
  ['2', '02-cercles-de-cartographes'],
  ['3', '03-le-patrimoine'],
  ['4', '04-encheres-et-fonte'],
  ['5', '05-revelations-animees'],
];

const SAFE = { left: 64, right: 1016, top: 280, bottom: 1580 };
const STICKER_BAND = { top: 1420, bottom: 1560 };

function waitForDevtools(chrome) {
  return new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(
      () => reject(new Error('Chromium n’a pas ouvert DevTools.\n' + stderr)),
      20000,
    );
    chrome.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    chrome.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chromium s’est arrêté (${code}).\n${stderr}`));
    });
  });
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const pending = new Map();
    const listeners = new Map();
    let nextId = 1;
    ws.onopen = () => {
      const send = (method, params = {}) =>
        new Promise((res, rej) => {
          const id = nextId++;
          pending.set(id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
        });
      const once = (method, timeout = 15000) =>
        new Promise((res, rej) => {
          const timer = setTimeout(() => rej(new Error(`Timeout ${method}`)), timeout);
          const arr = listeners.get(method) || [];
          arr.push((params) => {
            clearTimeout(timer);
            res(params);
          });
          listeners.set(method, arr);
        });
      resolve({ ws, send, once });
    };
    ws.onerror = (err) => reject(err);
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id) {
        const entry = pending.get(msg.id);
        if (!entry) return;
        pending.delete(msg.id);
        if (msg.error) entry.rej(new Error(`${msg.error.message} (${msg.error.code})`));
        else entry.res(msg.result);
        return;
      }
      if (msg.method && listeners.has(msg.method)) {
        const arr = listeners.get(msg.method);
        listeners.delete(msg.method);
        for (const fn of arr) fn(msg.params);
      }
    };
  });
}

function verifyAudit(name, audit) {
  const problems = [];
  const textSelectors = ['.eyebrow', '.title', '.lede', '.cta-plaque'];
  for (const sel of textSelectors) {
    const r = audit.rects[sel];
    if (!r) {
      problems.push(`sélecteur introuvable : ${sel}`);
      continue;
    }
    if (r.x < SAFE.left - 0.5 || r.right > SAFE.right + 0.5) {
      problems.push(`${sel} hors zone sûre horizontale : ${r.x} → ${r.right}`);
    }
    if (r.y < SAFE.top - 0.5 || r.bottom > SAFE.bottom + 0.5) {
      problems.push(`${sel} hors zone sûre verticale : ${r.y} → ${r.bottom}`);
    }
    if (r.bottom > STICKER_BAND.top && r.y < STICKER_BAND.bottom) {
      problems.push(`${sel} empiète la bande sticker ${STICKER_BAND.top}–${STICKER_BAND.bottom}`);
    }
  }
  for (const [sel, r] of Object.entries(audit.rects)) {
    if (r.x < SAFE.left - 0.5 || r.right > SAFE.right + 0.5 || r.bottom > 1410.5) {
      problems.push(`illustration ${sel} hors cadre utile : x ${r.x}→${r.right}, bas ${r.bottom}`);
    }
  }
  for (const line of audit.lines) {
    if (line.textX < SAFE.left - 0.5 || line.textRight > SAFE.right + 0.5) {
      problems.push(`ligne hors largeur sûre : « ${line.text} » (${line.textX}→${line.textRight})`);
    }
    if (line.overflow || line.textWidth > SAFE.right - SAFE.left + 0.5) {
      problems.push(`ligne tronquée : « ${line.text} » (${line.textWidth}px)`);
    }
  }
  if (audit.overflowX) problems.push('débordement horizontal du document');
  if (audit.bodyFontSize < 48) problems.push(`corps ${audit.bodyFontSize} < 48px`);
  if (problems.length) {
    throw new Error(`Audit ${name} en échec :\n- ${problems.join('\n- ')}`);
  }
}

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'hexamap-p1-'));
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-color-profile=srgb',
      '--allow-file-access-from-files',
      '--disable-extensions',
      '--disable-background-networking',
      '--window-size=1080,1920',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );

  try {
    const browserWs = await waitForDevtools(chrome);
    const port = new URL(browserWs).port;
    const targets = await (
      await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(5000) })
    ).json();
    const pageTarget = targets.find((t) => t.type === 'page');
    if (!pageTarget) throw new Error('Aucune cible de page Chromium.');
    const { ws, send, once } = await connect(pageTarget.webSocketDebuggerUrl);

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1080,
      height: 1920,
      deviceScaleFactor: 1,
      mobile: false,
    });

    for (const [n, base] of STORIES) {
      const url = `file://${path.join(SRC, 'stories.html')}?story=${n}`;
      const loaded = once('Page.loadEventFired');
      await send('Page.navigate', { url });
      await loaded;

      const auditExpr = `(async () => {
        await Promise.all([
          document.fonts.load('48px Instrument'),
          document.fonts.load('600 48px Instrument'),
          document.fonts.load('88px Fraunces'),
          document.fonts.load('600 88px Fraunces'),
          document.fonts.load('20px Mono'),
          document.fonts.load('600 11px Mono'),
        ]);
        await document.fonts.ready;
        await new Promise((r) => setTimeout(r, 250));
        const rect = (el) => {
          const r = el.getBoundingClientRect();
          return { x:+r.x.toFixed(1), y:+r.y.toFixed(1), w:+r.width.toFixed(1), h:+r.height.toFixed(1),
                   right:+r.right.toFixed(1), bottom:+r.bottom.toFixed(1) };
        };
        const rects = {};
        const selectors = ['.eyebrow','.title','.lede','.cta-plaque','.defi-card','.duel-slip',
          '.cercle-card','.patri-card','.enchere-card','.watch','.atelier-card','.reveal-card'];
        for (const sel of selectors) {
          const el = document.querySelector('.story.on ' + sel);
          if (el) rects[sel] = rect(el);
        }
        [...document.querySelectorAll('.story.on .seal')].forEach((el, i) => {
          rects['.seal-' + (i + 1)] = rect(el);
        });
        const lines = [...document.querySelectorAll('.story.on .lede .line')].map((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const tr = range.getBoundingClientRect();
          return {
            text: el.textContent.replace(/\\s+/g, ' ').trim(),
            ...rect(el),
            textX:+tr.x.toFixed(1), textRight:+tr.right.toFixed(1),
            textWidth:+tr.width.toFixed(1),
            overflow: el.scrollWidth > el.clientWidth + 1,
          };
        });
        const lede = document.querySelector('.story.on .lede');
        const cta = document.querySelector('.story.on .cta-plaque');
        return {
          story: ${JSON.stringify(n)},
          ready: window.__ready === true,
          rects,
          lines,
          bodyFontSize: parseFloat(getComputedStyle(lede).fontSize),
          ctaFontSize: parseFloat(getComputedStyle(cta).fontSize),
          overflowX: document.documentElement.scrollWidth > 1080 || document.body.scrollWidth > 1080,
          fonts: [...document.fonts].map((f) => ({ family: f.family, status: f.status })),
        };
      })()`;
      const evaluated = await send('Runtime.evaluate', {
        expression: auditExpr,
        awaitPromise: true,
        returnByValue: true,
      });
      if (evaluated.exceptionDetails) {
        throw new Error(
          `Erreur JS story ${n} : ${evaluated.exceptionDetails.text} ${evaluated.exceptionDetails.exception?.description ?? ''}`,
        );
      }
      const audit = evaluated.result.value;
      verifyAudit(`${base}`, audit);

      const pngShot = await send('Page.captureScreenshot', {
        format: 'png',
        fromSurface: true,
        captureBeyondViewport: false,
        clip: { x: 0, y: 0, width: 1080, height: 1920, scale: 1 },
      });
      const jpgShot = await send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 93,
        fromSurface: true,
        captureBeyondViewport: false,
        clip: { x: 0, y: 0, width: 1080, height: 1920, scale: 1 },
      });
      const pngPath = path.join(OUT, base + '.png');
      const jpgPath = path.join(OUT, base + '.jpg');
      fs.writeFileSync(pngPath, Buffer.from(pngShot.data, 'base64'));
      fs.writeFileSync(jpgPath, Buffer.from(jpgShot.data, 'base64'));

      console.log(`\n${base}`);
      console.log(`  PNG ${fs.statSync(pngPath).size} octets · JPG ${fs.statSync(jpgPath).size} octets`);
      console.log(`  police corps ${audit.bodyFontSize}px · CTA ${audit.ctaFontSize}px`);
      for (const line of audit.lines) {
        console.log(`  ligne « ${line.text} » : ${line.textWidth}px (x ${line.textX}→${line.textRight}), y ${line.y}→${line.bottom}`);
      }
      console.log('  cadres :', JSON.stringify(audit.rects));
      console.log('  polices :', audit.fonts.map((f) => `${f.family}:${f.status}`).join(', '));
    }
    ws.close();
  } finally {
    chrome.kill('SIGTERM');
    setTimeout(() => {
      try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
    }, 500).unref();
  }
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
