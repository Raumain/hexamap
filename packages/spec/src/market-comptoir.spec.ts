import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isClientRoute, seoPageForPath } from '@hexamap/shared';
import {
  ACCOUNT_NAV,
  MORE_SHEET,
  PRIMARY_NAV,
  RULES_NAV,
  SECONDARY_NAV,
} from '../../../apps/web/src/components/layout/nav-items';
import { CARD_DETAIL } from '../../../apps/web/src/content/card-detail';
import { AUCTIONS, MARKET } from '../../../apps/web/src/content/market';

// E41 — ventes et enchères personnelles regroupées dans un onglet du Comptoir.
// Le rendu de l'onglet et la redirection sont vérifiés dans
// `market-comptoir.dom.spec.ts` ; cette spec couvre les données exposées.

const contentDir = path.resolve(import.meta.dir, '../../../apps/web/src/content');

function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') {
    out.push(value);
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
    return out;
  }
  if (typeof value === 'object' && value !== null) {
    for (const item of Object.values(value)) collectStrings(item, out);
  }
  return out;
}

async function readContentStrings(): Promise<Array<{ file: string; strings: string[] }>> {
  const files = readdirSync(contentDir)
    .filter((file) => file.endsWith('.ts'))
    .sort();
  const entries: Array<{ file: string; strings: string[] }> = [];
  for (const file of files) {
    const loaded: unknown = await import(pathToFileURL(path.join(contentDir, file)).href);
    entries.push({ file, strings: collectStrings(loaded) });
  }
  return entries;
}

function containsString(strings: readonly string[], needle: string): boolean {
  return strings.some((value) => value.includes(needle));
}

describe('E41 — le Comptoir regroupe ventes et enchères personnelles', () => {
  it('retire « Mes Offres » et /market/mine de la navigation et des copies exposées', async () => {
    const navStrings = collectStrings([
      PRIMARY_NAV,
      SECONDARY_NAV,
      MORE_SHEET,
      ACCOUNT_NAV,
      RULES_NAV,
    ]);
    expect(containsString(navStrings, '/market/mine')).toBe(false);
    expect(containsString(navStrings, 'Mes Offres')).toBe(false);

    for (const { file, strings } of await readContentStrings()) {
      expect(
        containsString(strings, 'Mes Offres'),
        `${file} ne mentionne plus « Mes Offres »`,
      ).toBe(false);
      expect(
        containsString(strings, '/market/mine'),
        `${file} ne mentionne plus /market/mine`,
      ).toBe(false);
    }
  });

  it('déclare la redirection /market/mine comme route cliente noindex', () => {
    expect(isClientRoute('/market/mine')).toBe(true);
    const page = seoPageForPath('/market/mine');
    expect(page?.indexable, '/market/mine ne s’indexe jamais').toBe(false);
    expect(page?.title).toBe('Mes ventes et enchères — Hexamap');
  });

  it('porte les libellés utilisateur de l’onglet personnel et de la fiche carte', () => {
    expect(AUCTIONS.tabMine).toBe('Mes ventes et enchères');
    expect(MARKET.manageMine).toBe('Gérer mes ventes et enchères');
    expect(CARD_DETAIL.auctionTitle).toBe('Mettre aux enchères');
    expect(CARD_DETAIL.auctionLastCopy).toContain('dernier exemplaire');
    expect(CARD_DETAIL.listedManage).toBe(MARKET.manageMine);
  });

  it('ne répète pas le lien « Gérer mes ventes et enchères » dans l’en-tête du Comptoir', () => {
    const source = readFileSync(
      path.resolve(import.meta.dir, '../../../apps/web/src/routes/market.index.tsx'),
      'utf8',
    );
    const header = source.match(/<RoomHeader[\s\S]*?\/>/)?.[0] ?? '';
    expect(header).not.toBe('');
    expect(header).not.toContain('manageMine');
    expect(header).not.toContain("tab: 'mine'");
  });
});
