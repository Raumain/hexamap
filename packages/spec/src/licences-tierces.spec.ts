import { describe, expect, it } from 'bun:test';
import path from 'node:path';

// Issue #216 — Les notices de licences tierces (LGPL-3.0, MPL-2.0, CC-BY-4.0)
// sont présentes à la racine, documentent la liaison dynamique de libvips et
// sont copiées dans l'image de production par le stade `prod` du Dockerfile.

const repoRoot = path.resolve(import.meta.dir, '..', '..', '..');

async function readRootFile(relative: string): Promise<string> {
  const file = Bun.file(path.join(repoRoot, relative));
  expect(await file.exists(), relative).toBe(true);
  return file.text();
}

describe('Issue #216 — Notices de licences tierces', () => {
  it('documente les paquets et licences contraints', async () => {
    const notices = await readRootFile('THIRD_PARTY_LICENSES.md');

    for (const mention of [
      '@img/sharp-libvips-linux-x64',
      'LGPL-3.0-or-later',
      'libvips-cpp.so.8.18.8',
      'web-push',
      'MPL-2.0',
      'lightningcss',
      'ico-endec',
      'postcss-values-parser',
      'caniuse-lite',
      'CC-BY-4.0',
      'libnsgif',
      'cairo',
      'MPL-1.1',
    ]) {
      expect(notices, mention).toContain(mention);
    }
  });

  it('explique la liaison dynamique de libvips conservée en production', async () => {
    const notices = await readRootFile('THIRD_PARTY_LICENSES.md');

    expect(notices).toContain('liaison dynamique');
    expect(notices).toContain('/app/node_modules/@img/sharp-libvips-linux-x64/lib');
    expect(notices).toContain('Aucune liaison statique');
    expect(notices).toContain('libvips `8.18.8`');
  });

  it('annexe les textes complets des licences concernées', async () => {
    const notices = await readRootFile('THIRD_PARTY_LICENSES.md');

    for (const licenceText of [
      'GNU LESSER GENERAL PUBLIC LICENSE',
      'GNU GENERAL PUBLIC LICENSE',
      'Mozilla Public License Version 2.0',
      'Attribution 4.0 International',
      'Creative Commons Attribution 4.0 International Public License',
    ]) {
      expect(notices, licenceText).toContain(licenceText);
    }

    // Vérifie des marqueurs de fin pour détecter une annexe tronquée.
    for (const endMarker of [
      '<https://www.gnu.org/licenses/why-not-lgpl.html>.',
      'permanent authorization for you to choose that version for the',
      'defined by the Mozilla Public License, v. 2.0.',
      'Creative Commons may be contacted at creativecommons.org.',
    ]) {
      expect(notices, endMarker).toContain(endMarker);
    }
  });

  it('copie les notices dans le stade `prod` du Dockerfile sans toucher aux binaires @img', async () => {
    const dockerfile = await readRootFile('Dockerfile');

    const prodIndex = dockerfile.indexOf('AS prod');
    expect(prodIndex).toBeGreaterThan(-1);
    const prodStage = dockerfile.slice(prodIndex);

    expect(prodStage).toContain(
      'COPY --chown=bun:bun THIRD_PARTY_LICENSES.md ./THIRD_PARTY_LICENSES.md',
    );
    expect(prodStage).toContain(
      'COPY --from=build --chown=bun:bun /app/prod-node-modules ./node_modules',
    );
    expect(dockerfile).toContain('cp -RL /app/node_modules/.bun/node_modules/@img');
  });
});
