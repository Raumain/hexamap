import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query';
import { FALLBACK_MESSAGE } from '../content/messages';
import { api } from './api';
import { isApiErrorValue } from './tickets';

export const collectionQueryKey = ['collection', 'cards'] as const;
const collectionGroupedQueryKey = [...collectionQueryKey, 'grouped'] as const;
/**
 * Taille d'une page de `GET /cards` lors de la reconstruction de la collection
 * complète ; correspond au plafond `limit` accepté par la route (1 000).
 */
const FULL_COLLECTION_PAGE_SIZE = 1000;
/** Taille d'une page du Cadastre côté `GET /collection/cards`. */
const COLLECTION_PAGE_SIZE = 100;

class CollectionApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'CollectionApiError';
    this.code = code;
  }
}

function toApiErrorInfo(value: unknown): { code: string | null; message: string } {
  // Eden renvoie `error` sous la forme `{ status, value }` ; l'extraction suit.
  if (typeof value === 'object' && value !== null && 'value' in value) {
    const body = value.value;
    if (isApiErrorValue(body)) {
      return { code: body.code, message: body.message };
    }
  }
  if (isApiErrorValue(value)) {
    return { code: value.code, message: value.message };
  }
  return { code: null, message: FALLBACK_MESSAGE };
}

function throwCollectionError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new CollectionApiError(info.message, info.code);
}

async function fetchCollectionPage(limit: number, offset: number) {
  const { data, error } = await api.api.v1.cards.get({
    query: { limit, offset },
  });
  if (error) throwCollectionError(error);
  if (data && typeof data === 'object' && 'items' in data) {
    return { items: data.items, total: data.total };
  }
  throwCollectionError(data);
}

type CollectionCardsPage = NonNullable<Awaited<ReturnType<typeof fetchCollectionPage>>>;
export type CollectionCard = CollectionCardsPage['items'][number];

/**
 * La collection complète, reconstruite page par page (`limit`/`offset`) jusqu'au
 * `total` annoncé par le serveur. Le filtrage, la recherche, le tri et le
 * groupement d'exemplaires restent côté client : ils ont besoin de toutes les
 * cartes. Les identifiants déjà vus sont écartés pour qu'une écriture concurrente
 * entre deux pages ne duplique jamais une carte ; une page vide arrête la boucle.
 */
async function fetchCollectionCards(): Promise<{ items: CollectionCard[]; total: number }> {
  const first = await fetchCollectionPage(FULL_COLLECTION_PAGE_SIZE, 0);
  const items: CollectionCard[] = [...first.items];
  const seen = new Set(first.items.map((card) => card.id));
  const { total } = first;
  let offset = first.items.length;

  while (offset < total && offset > 0) {
    const page = await fetchCollectionPage(FULL_COLLECTION_PAGE_SIZE, offset);
    if (page.items.length === 0) break;
    for (const card of page.items) {
      if (seen.has(card.id)) continue;
      seen.add(card.id);
      items.push(card);
    }
    offset += page.items.length;
  }

  return { items, total };
}

export const collectionQueryOptions = queryOptions({
  queryKey: collectionQueryKey,
  queryFn: fetchCollectionCards,
  staleTime: 30_000,
  retry: false,
});

export type CollectionGroupedCard = CollectionCard & { exemplaireCount: number };

interface CollectionGroupedFilters {
  categorie: string[];
  rarete: string[];
  q: string;
  sort: string;
}

interface CollectionGroupedPage {
  items: CollectionGroupedCard[];
  total: number;
  nextOffset: number | null;
  sort: string;
  totalCards: number;
  byCategory: Array<{ category: string; count: number }>;
}

function isCollectionGroupedPage(value: unknown): value is CollectionGroupedPage {
  if (typeof value !== 'object' || value === null) return false;
  if (!('items' in value) || !Array.isArray(value.items)) return false;
  if (!('total' in value) || typeof value.total !== 'number') return false;
  if (
    !('nextOffset' in value) ||
    (typeof value.nextOffset !== 'number' && value.nextOffset !== null)
  ) {
    return false;
  }
  if (!('sort' in value) || typeof value.sort !== 'string') return false;
  if (!('totalCards' in value) || typeof value.totalCards !== 'number') return false;
  if (!('byCategory' in value) || !Array.isArray(value.byCategory)) return false;
  return true;
}

async function fetchCollectionGroupedPage(
  filters: CollectionGroupedFilters,
  offset: number,
): Promise<CollectionGroupedPage> {
  const query: {
    categorie?: string;
    rarete?: string;
    q?: string;
    sort?: string;
    limit: number;
    offset: number;
  } = { limit: COLLECTION_PAGE_SIZE, offset };
  if (filters.categorie.length > 0) query.categorie = filters.categorie.join(',');
  if (filters.rarete.length > 0) query.rarete = filters.rarete.join(',');
  const q = filters.q.trim();
  if (q.length > 0) query.q = q;
  if (filters.sort.length > 0) query.sort = filters.sort;
  const { data, error } = await api.api.v1.collection.cards.get({ query });
  if (error) throwCollectionError(error);
  if (isCollectionGroupedPage(data)) return data;
  throwCollectionError(data);
}

export function collectionGroupedQueryOptions(filters: CollectionGroupedFilters) {
  return infiniteQueryOptions({
    queryKey: [...collectionGroupedQueryKey, filters] as const,
    queryFn: ({ pageParam }) => fetchCollectionGroupedPage(filters, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset ?? undefined,
    staleTime: 30_000,
    retry: false,
    placeholderData: keepPreviousData,
  });
}

export function collectionErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : FALLBACK_MESSAGE;
}
