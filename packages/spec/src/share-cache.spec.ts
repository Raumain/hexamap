import { describe, expect, it, mock } from 'bun:test';
import * as realShareCard from '@hexamap/api/services/share-card';

type SharedCard = NonNullable<Awaited<ReturnType<typeof realShareCard.loadSharedCard>>>;

const originalLoadSharedCard = realShareCard.loadSharedCard;
const cacheTestCardId = `cache-test-${crypto.randomUUID()}`;
const missingCardId = `cache-missing-${crypto.randomUUID()}`;

const stubCard: SharedCard = {
  id: cacheTestCardId,
  category: 'COMMUNE',
  categoryLabel: 'Commune',
  refCode: 'CACHE-1',
  nom: 'Commune cache',
  rarity: null,
  rarityLabel: null,
  score: null,
  blasonUrl: null,
  blasonCredit: null,
  ownerPseudo: 'PseudoPublic',
  region: null,
  departement: null,
  detail: {
    population: null,
    nbCommunes: null,
    codeDepartement: null,
    nomDepartement: null,
    codeRegion: null,
    nomRegion: null,
    description: null,
    edition: null,
    imageUrl: null,
    imageCredit: null,
  },
};

// Seules les identifiants de ce spec sont simulés ; tous les autres délèguent
// à l'implémentation réelle pour ne pas perturber les autres specs.
mock.module('@hexamap/api/services/share-card', () => ({
  ...realShareCard,
  loadSharedCard: (
    execOrId: Parameters<typeof realShareCard.loadSharedCard>[0] | string,
    maybeId?: string,
  ) => {
    const cardId = typeof execOrId === 'string' ? execOrId : maybeId;
    if (cardId === cacheTestCardId) return Promise.resolve(stubCard);
    if (cardId === missingCardId) return Promise.resolve(null);
    if (typeof execOrId === 'string') return originalLoadSharedCard(execOrId);
    if (maybeId === undefined) return Promise.resolve(null);
    return originalLoadSharedCard(execOrId, maybeId);
  },
}));

const { shareRoutes } = await import('../../../apps/api/src/routes/share');

const request = (cardId: string) =>
  shareRoutes.handle(new Request(`http://localhost/share/cards/${cardId}`));

describe('GET /share/cards/:cardId — Cache-Control', () => {
  it('marque la réponse 200 contenant le pseudo comme privée et non cacheable sans revalidation', async () => {
    const response = await request(cacheTestCardId);
    expect(response.status).toBe(200);

    const cacheControl = response.headers.get('cache-control') ?? '';
    const directives = cacheControl.split(',').map((value) => value.trim());
    expect(directives).toContain('private');
    expect(directives.some((value) => value === 'no-cache' || value === 'no-store')).toBe(true);

    const payload = (await response.json()) as { card: { ownerPseudo: string | null } };
    expect(payload.card.ownerPseudo).toBe('PseudoPublic');
  });

  it('conserve le 404 et son corps sans carte trouvée', async () => {
    const response = await request(missingCardId);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      code: 'SHARE_CARD_NOT_FOUND',
      message: 'Cette carte partagée est introuvable.',
    });
  });
});
