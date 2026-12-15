import type { Category, Rarity } from './rarity';

/**
 * Les souhaits (`.docs/02-database.md` §4.19).
 *
 * Le plafond est un réglage de jeu (`WISHLIST_MAX`) dont `20` est la valeur par
 * défaut ; aucun montant ni limite ne vit hors de `game_config` en runtime.
 */
export const WISHLIST_DEFAULT_MAX = 20;

export const WISHLIST_CATEGORIES = ['REGION', 'DEPARTEMENT', 'COMMUNE', 'RUE'] as const;

export type WishlistCategory = (typeof WISHLIST_CATEGORIES)[number];

const WISHLIST_CATEGORY_SET: ReadonlySet<string> = new Set(WISHLIST_CATEGORIES);

export function isWishlistCategory(value: unknown): value is WishlistCategory {
  return typeof value === 'string' && WISHLIST_CATEGORY_SET.has(value);
}

export const WISHLIST_MATCH_NOTIFICATION = 'WISHLIST_MATCH' as const;

export interface WishlistEntry {
  category: WishlistCategory;
  refCode: string;
  nom: string;
  rarity: Rarity | null;
  createdAt: string;
}

export interface WishlistMatch {
  category: WishlistCategory;
  refCode: string;
  nom: string;
  friendId: string;
  pseudo: string;
  copies: number;
}

export interface WishlistView {
  items: WishlistEntry[];
  limit: number;
}

export interface WishlistMatchesView {
  items: WishlistMatch[];
  nextCursor: string | null;
}

export function wishlistReferenceKey(category: Category, refCode: string): string {
  return `${category}:${refCode}`;
}
