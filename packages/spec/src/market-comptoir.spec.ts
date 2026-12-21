import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { isClientRoute, seoPageForPath } from '@hexamap/shared';

// E41 — ventes et enchères personnelles regroupées dans un onglet du Comptoir.
// Le banc verrouille les copies et la redirection, sans navigateur ni base.

const repoRoot = path.resolve(import.meta.dir, '..', '..', '..');
const webSrc = path.join(repoRoot, 'apps/web/src');
const contentDir = path.join(webSrc, 'content');

function readWebFile(relativePath: string): string {
  return readFileSync(path.join(webSrc, relativePath), 'utf8');
}

function readContentFiles(): Array<{ file: string; source: string }> {
  return readdirSync(contentDir)
    .filter((file) => file.endsWith('.ts'))
    .sort()
    .map((file) => ({
      file,
      source: readFileSync(path.join(contentDir, file), 'utf8'),
    }));
}

describe('E41 — le Comptoir regroupe ventes et enchères personnelles', () => {
  it('retire « Mes Offres » et /market/mine de la navigation et des copies', () => {
    const nav = readWebFile('components/layout/nav-items.ts');
    expect(nav).not.toContain('/market/mine');
    expect(nav).not.toContain('Mes Offres');

    for (const { file, source } of readContentFiles()) {
      expect(source, `${file} ne mentionne plus « Mes Offres »`).not.toContain('Mes Offres');
      expect(source, `${file} ne mentionne plus /market/mine`).not.toContain('/market/mine');
    }
  });

  it('redirige /market/mine vers l’onglet « Mes ventes et enchères »', () => {
    const redirect = readWebFile('routes/market.mine.tsx');
    expect(redirect).toContain("createFileRoute('/market/mine')");
    expect(redirect).toContain('to="/market"');
    expect(redirect).toContain("tab: 'mine'");
    expect(redirect).toContain('replace');
    expect(redirect).not.toContain('SellForm');

    expect(isClientRoute('/market/mine')).toBe(true);
    const page = seoPageForPath('/market/mine');
    expect(page?.indexable, '/market/mine ne s’indexe jamais').toBe(false);
    expect(page?.title).toBe('Mes ventes et enchères — Hexamap');
  });

  it('affiche l’onglet décidé et les quatre panneaux personnels dans le Comptoir', () => {
    const marketContent = readContentFiles().find(({ file }) => file === 'market.ts');
    expect(marketContent?.source).toContain("tabMine: 'Mes ventes et enchères'");

    const market = readWebFile('routes/market.index.tsx');
    expect(market).toContain('AUCTIONS.tabMine');
    for (const component of ['SellForm', 'MyListings', 'CreateAuctionForm', 'MyAuctions']) {
      expect(market).toContain(`<${component} />`);
    }
    expect(market).not.toContain('/market/mine');
  });

  it('réutilise le formulaire d’enchère depuis la fiche carte sans renvoyer vers /market/mine', () => {
    const card = readWebFile('routes/card.$cardId.tsx');
    expect(card).toContain("from '../components/market/auction-form'");
    expect(card).toContain('AuctionCreationForm');
    expect(card).toContain('auctionLastCopy');
    expect(card).toContain('requiresTableauWarning');
    expect(card).not.toContain('/market/mine');
  });
});
