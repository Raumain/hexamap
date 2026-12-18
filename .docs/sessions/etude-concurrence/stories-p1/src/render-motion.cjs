/**
 * Rendu de la story 3 — Le Patrimoine (motion 16 s, 1080 × 1920, 30 i/s).
 *
 * Aucun module npm : pilote Chromium par le protocole DevTools (WebSocket
 * natif de Node 22+) sur le modèle de `render.cjs`. À exécuter dans le
 * conteneur Playwright (voir `render-motion.sh`) :
 *
 *   node .docs/sessions/etude-concurrence/stories-p1/src/render-motion.cjs
 *
 * Produit :
 *   - .frames/f0000.jpg … f0479.jpg (JPEG qualité 95, 30 i/s)
 *   - 03-le-patrimoine-collecte.png et .jpg (visuel statique à t = 15.5 s)
 *
 * Échoue si l'audit (dimensions, débordement, polices, zones sûres, bande
 * sticker vide, CTA, scène figée après 10,6 s, erreurs JS) échoue.
 */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const SRC = __dirname;
const OUT = path.resolve(__dirname, '..');
const FRAMES = path.join(OUT, '.frames');
const CHROME =
  process.env.CHROME_PATH || '/ms-playwright/chromium-1255/chrome-linux64/chrome';
const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;
const DURATION = 16.0;
const TOTAL_FRAMES = Math.round(FPS * DURATION); // 480
const STATIC_T = 15.5;
const FREEZE_T = 10.6;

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

function verifyAudit(audit) {
  const problems = [];

  if (audit.width !== WIDTH || audit.height !== HEIGHT) {
    problems.push(`dimensions ${audit.width}×${audit.height} ≠ ${WIDTH}×${HEIGHT}`);
  }
  if (audit.scrollWidth > WIDTH || audit.scrollHeight > HEIGHT) {
    problems.push(
      `débordement du document : ${audit.scrollWidth}×${audit.scrollHeight}`,
    );
  }
  if (audit.overflowX) problems.push('débordement horizontal du document');
  if (!audit.ready) problems.push('window.__ready ≠ true');
  if (audit.duration !== DURATION) {
    problems.push(`window.DURATION = ${audit.duration} ≠ ${DURATION}`);
  }
  if (typeof audit.hasSeek !== 'boolean' || !audit.hasSeek) {
    problems.push('window.seek est absent');
  }
  for (const font of audit.fonts) {
    if (font.status !== 'loaded') {
      problems.push(`police non chargée : ${font.family} (${font.status})`);
    }
  }
  if (audit.fonts.length === 0) problems.push('aucune police document.fonts');
  for (const [label, ok] of Object.entries(audit.fontChecks)) {
    if (!ok) problems.push(`police indisponible : ${label}`);
  }
  if (!audit.finalVisible) problems.push('visuel final invisible à t = 15.5 s');
  if (audit.finalOpacity < 0.999) {
    problems.push(`opacité du visuel final ${audit.finalOpacity} < 1`);
  }
  if (!audit.frozen) {
    problems.push(
      `scène non figée entre ${FREEZE_T} s et ${STATIC_T} s : ${audit.freezeDiff}`,
    );
  }

  for (const [sel, r] of Object.entries(audit.rects)) {
    if (r.x < SAFE.left - 0.5 || r.right > SAFE.right + 0.5) {
      problems.push(`${sel} hors zone sûre horizontale : ${r.x} → ${r.right}`);
    }
    if (r.y < SAFE.top - 0.5 || r.bottom > SAFE.bottom + 0.5) {
      problems.push(`${sel} hors zone sûre verticale : ${r.y} → ${r.bottom}`);
    }
  }

  if (audit.ctaBottom > 1400.5) {
    problems.push(`plaque CTA descend jusqu’à ${audit.ctaBottom} (> 1400)`);
  }

  for (const item of audit.offenders) {
    problems.push(
      `élément final hors zone / bande sticker : ${item.tag}${item.cls ? '.' + item.cls : ''} ` +
        `« ${item.text} » (${item.x}→${item.right}, ${item.y}→${item.bottom}) — ${item.reason}`,
    );
  }

  if (audit.bodyFontSize < 26) {
    problems.push(`corps du visuel final ${audit.bodyFontSize}px < 26px`);
  }
  if (audit.stepTitleFontSize < 36) {
    problems.push(`titre d’étape ${audit.stepTitleFontSize}px < 36px`);
  }
  if (audit.ctaFontSize < 40) {
    problems.push(`texte CTA ${audit.ctaFontSize}px < 40px`);
  }

  if (problems.length) {
    throw new Error('Audit Le Patrimoine (motion) en échec :\n- ' + problems.join('\n- '));
  }
}

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'hexamap-p1-motion-'));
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

  const jsErrors = [];
  try {
    const browserWs = await waitForDevtools(chrome);
    const port = new URL(browserWs).port;
    const targets = await (
      await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(5000) })
    ).json();
    const pageTarget = targets.find((t) => t.type === 'page');
    if (!pageTarget) throw new Error('Aucune cible de page Chromium.');
    const { ws, send, once } = await connect(pageTarget.webSocketDebuggerUrl);

    // Écoute des erreurs JS (exceptions + console.error).
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        jsErrors.push(
          `exception : ${d.text} ${d.exception && d.exception.description ? d.exception.description : ''}`,
        );
      }
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        jsErrors.push(
          'console.error : ' + msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '),
        );
      }
    });

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: WIDTH,
      height: HEIGHT,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const url = `file://${path.join(SRC, 'patrimoine-motion.html')}`;
    const loaded = once('Page.loadEventFired');
    await send('Page.navigate', { url });
    await loaded;

    const readyExpr = `(async () => {
      const t0 = performance.now();
      while (window.__ready !== true) {
        if (performance.now() - t0 > 15000) return { ready: false };
        await new Promise((r) => setTimeout(r, 30));
      }
      await document.fonts.ready;
      return { ready: window.__ready === true, duration: window.DURATION, seek: typeof window.seek };
    })()`;
    const readyRes = await send('Runtime.evaluate', {
      expression: readyExpr,
      awaitPromise: true,
      returnByValue: true,
    });
    if (readyRes.exceptionDetails) {
      throw new Error(
        `Erreur JS au chargement : ${readyRes.exceptionDetails.text} ` +
          (readyRes.exceptionDetails.exception?.description ?? ''),
      );
    }
    if (!readyRes.result.value || readyRes.result.value.ready !== true) {
      throw new Error('La scène n’a pas signalé window.__ready = true.');
    }

    // ── Audit sur le visuel final (t = 15.5 s) ────────────────────────────
    const auditExpr = `(async () => {
      window.seek(${FREEZE_T});
      const snap = () => {
        const pick = (sel, props) => {
          const node = document.querySelector(sel);
          if (!node) return null;
          const cs = getComputedStyle(node);
          return props.map((p) => cs[p]).join('|');
        };
        return JSON.stringify({
          final: pick('#final', ['opacity', 'transform']),
          cardStage: pick('#card-stage', ['opacity', 'transform']),
          pill: pick('#pill', ['opacity', 'transform']),
          eyebrow: pick('#reveal-eyebrow', ['opacity', 'transform']),
          finalBorder: pick('.fiche', ['boxShadow']),
          body: document.body.innerText.length,
          rects: [...document.querySelectorAll('.final-vis .fiche, .final-vis .cta-plaque, .final-vis .title-final')]
            .map((n) => { const r = n.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => v.toFixed(2)).join(','); }),
        });
      };
      window.seek(${FREEZE_T});
      const a = snap();
      window.seek(${STATIC_T});
      const b = snap();
      const frozen = a === b;

      window.seek(${STATIC_T});
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

      const r = (node) => {
        const b = node.getBoundingClientRect();
        return { x:+b.x.toFixed(1), y:+b.y.toFixed(1), w:+b.width.toFixed(1), h:+b.height.toFixed(1),
                 right:+b.right.toFixed(1), bottom:+b.bottom.toFixed(1) };
      };
      const final = document.querySelector('#final');
      const finalOpacity = parseFloat(getComputedStyle(final).opacity);
      const rects = {};
      const sels = ['.final-vis .eyebrow-final', '.final-vis .title-final', '.final-vis .fiche',
        '.final-vis .fiche .seal', '.final-vis .step-1', '.final-vis .step-2', '.final-vis .step-3',
        '.final-vis .cta-plaque'];
      for (const sel of sels) {
        const node = document.querySelector(sel);
        if (node) rects[sel.replace('.final-vis ', '')] = r(node);
      }

      // Chaque élément du visuel final : dans la zone sûre, hors bande sticker.
      const offenders = [];
      const nodes = [...document.querySelectorAll('.final-vis *')];
      for (const node of nodes) {
        const b = node.getBoundingClientRect();
        if (b.width < 0.5 || b.height < 0.5) continue;
        const text = (node.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 40);
        const reasons = [];
        if (b.x < ${SAFE.left} - 0.5 || b.right > ${SAFE.right} + 0.5) {
          reasons.push('hors zone sûre horizontale');
        }
        if (b.y < ${SAFE.top} - 0.5 || b.bottom > ${SAFE.bottom} + 0.5) {
          reasons.push('hors zone sûre verticale');
        }
        if (b.bottom > ${STICKER_BAND.top} + 0.5 && b.y < ${STICKER_BAND.bottom} - 0.5) {
          reasons.push('empiète la bande sticker 1420–1560');
        }
        if (reasons.length) {
          const cls = typeof node.className === 'string' ? node.className.trim().split(/\\s+/).join('.') : '';
          offenders.push({
            tag: node.tagName.toLowerCase(), cls, text,
            x:+b.x.toFixed(1), right:+b.right.toFixed(1), y:+b.y.toFixed(1), bottom:+b.bottom.toFixed(1),
            reason: reasons.join(', '),
          });
        }
      }

      const lede = document.querySelector('.final-vis .step-text');
      const stepTitle = document.querySelector('.final-vis .step-title');
      const cta = document.querySelector('.final-vis .cta-plaque');
      const ctaRect = r(cta);
      return {
        width: window.innerWidth,
        height: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        scrollHeight: document.documentElement.scrollHeight,
        overflowX: document.documentElement.scrollWidth > ${WIDTH} || document.body.scrollWidth > ${WIDTH},
        ready: window.__ready === true,
        duration: window.DURATION,
        hasSeek: typeof window.seek === 'function',
        fonts: [...document.fonts].map((f) => ({ family: f.family + ' ' + f.style + ' ' + f.weight, status: f.status })),
        fontChecks: {
          'Fraunces 600': document.fonts.check('600 92px Fraunces'),
          'Fraunces 500': document.fonts.check('500 44px Fraunces'),
          'Instrument 450': document.fonts.check('450 42px Instrument'),
          'Instrument 600': document.fonts.check('600 48px Instrument'),
          'Mono 500': document.fonts.check('500 22px Mono'),
        },
        finalOpacity,
        finalVisible: finalOpacity > 0.99 && getComputedStyle(final).visibility !== 'hidden',
        frozen,
        freezeDiff: frozen ? '' : { at: a.slice(0, 600), later: b.slice(0, 600) },
        rects,
        offenders,
        ctaBottom: ctaRect.bottom,
        bodyFontSize: parseFloat(getComputedStyle(lede).fontSize),
        stepTitleFontSize: parseFloat(getComputedStyle(stepTitle).fontSize),
        ctaFontSize: parseFloat(getComputedStyle(cta).fontSize),
        titleLines: [...document.querySelectorAll('.final-vis .title-final br, .final-vis .title-final em')].length,
      };
    })()`;
    const auditEval = await send('Runtime.evaluate', {
      expression: auditExpr,
      awaitPromise: true,
      returnByValue: true,
    });
    if (auditEval.exceptionDetails) {
      throw new Error(
        `Erreur JS d’audit : ${auditEval.exceptionDetails.text} ` +
          (auditEval.exceptionDetails.exception?.description ?? ''),
      );
    }
    const audit = auditEval.result.value;
    verifyAudit(audit);

    // ── Visuel statique final (t = 15.5 s) ────────────────────────────────
    await send('Runtime.evaluate', {
      expression: `window.seek(${STATIC_T}); true`,
      returnByValue: true,
    });
    const clip = { x: 0, y: 0, width: WIDTH, height: HEIGHT, scale: 1 };
    const pngShot = await send('Page.captureScreenshot', {
      format: 'png', fromSurface: true, captureBeyondViewport: false, clip,
    });
    const jpgStatic = await send('Page.captureScreenshot', {
      format: 'jpeg', quality: 93, fromSurface: true, captureBeyondViewport: false, clip,
    });
    const pngPath = path.join(OUT, '03-le-patrimoine-collecte.png');
    const jpgPath = path.join(OUT, '03-le-patrimoine-collecte.jpg');
    fs.writeFileSync(pngPath, Buffer.from(pngShot.data, 'base64'));
    fs.writeFileSync(jpgPath, Buffer.from(jpgStatic.data, 'base64'));

    // ── 480 frames à 30 i/s ──────────────────────────────────────────────
    fs.rmSync(FRAMES, { recursive: true, force: true });
    fs.mkdirSync(FRAMES, { recursive: true });
    for (let i = 0; i < TOTAL_FRAMES; i++) {
      const t = i / FPS;
      const ev = await send('Runtime.evaluate', {
        expression: `window.seek(${t.toFixed(6)}); true`,
        returnByValue: true,
      });
      if (ev.exceptionDetails) {
        throw new Error(`Erreur JS frame ${i} (t=${t.toFixed(3)}) : ${ev.exceptionDetails.text}`);
      }
      const shot = await send('Page.captureScreenshot', {
        format: 'jpeg', quality: 95, fromSurface: true, captureBeyondViewport: false, clip,
      });
      fs.writeFileSync(path.join(FRAMES, `f${String(i).padStart(4, '0')}.jpg`), Buffer.from(shot.data, 'base64'));
      if ((i + 1) % 60 === 0 || i === TOTAL_FRAMES - 1) {
        process.stdout.write(`  frames ${i + 1}/${TOTAL_FRAMES}\n`);
      }
    }

    if (jsErrors.length) {
      throw new Error('Erreurs JS détectées :\n- ' + jsErrors.join('\n- '));
    }

    const frameFiles = fs.readdirSync(FRAMES).filter((f) => /^f\d{4}\.jpg$/.test(f));
    if (frameFiles.length !== TOTAL_FRAMES) {
      throw new Error(`Nombre de frames ${frameFiles.length} ≠ ${TOTAL_FRAMES}`);
    }

    console.log('\n03-le-patrimoine (motion 16 s)');
    console.log(`  frames : ${frameFiles.length} dans ${FRAMES}`);
    console.log(`  PNG statique t=${STATIC_T} : ${fs.statSync(pngPath).size} octets`);
    console.log(`  JPG statique t=${STATIC_T} : ${fs.statSync(jpgPath).size} octets`);
    console.log(`  polices : ${audit.fonts.map((f) => `${f.family}:${f.status}`).join(', ')}`);
    console.log(`  corps ${audit.bodyFontSize}px · titres d’étape ${audit.stepTitleFontSize}px · CTA ${audit.ctaFontSize}px`);
    console.log(`  CTA bas = ${audit.ctaBottom} · figé ${FREEZE_T}→${STATIC_T} : ${audit.frozen}`);
    console.log('  cadres finaux :', JSON.stringify(audit.rects));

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
