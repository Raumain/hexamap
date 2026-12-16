import { type DisplayCategory, MONUMENT_CATEGORY } from './display-category';
import { CATEGORY, type Rarity } from './rarity';

/**
 * Albums personnalisés, vitrine épinglée et cadres gagnables
 * (`.docs/02-database.md` §4.29).
 *
 * Règles pures uniquement : limites, validation de nom et catégories admises.
 * Aucune dépendance à la base, au réseau ou à l'horloge.
 */

export const ALBUM_MAX_COUNT = 5;
export const ALBUM_MAX_ENTRIES = 50;
export const ALBUM_NAME_MAX = 60;

/** Catégories admises dans un album : les quatre catégories de jeu et `MONUMENT`. */
export const ALBUM_CATEGORIES = [...CATEGORY, MONUMENT_CATEGORY] as const;

export type AlbumCategory = DisplayCategory;

export function isAlbumCategory(value: string): value is AlbumCategory {
  return (ALBUM_CATEGORIES as readonly string[]).includes(value);
}

export type AlbumNameResult =
  | { ok: true; name: string }
  | { ok: false; reason: 'EMPTY' | 'TOO_LONG' };

/** Normalise un nom d'album : `trim`, vide refusé, 1 à `ALBUM_NAME_MAX` caractères. */
export function normalizeAlbumName(value: string): AlbumNameResult {
  const name = value.trim();
  if (name.length === 0) return { ok: false, reason: 'EMPTY' };
  if (name.length > ALBUM_NAME_MAX) return { ok: false, reason: 'TOO_LONG' };
  return { ok: true, name };
}

/** Résumé d'un album privé, tel que `GET /albums` le rend. */
export interface AlbumSummary {
  id: string;
  name: string;
  entryCount: number;
  updatedAt: string;
}

/** Une entrée d'album, avec possession réelle du joueur au moment de la lecture. */
export interface AlbumEntry {
  category: AlbumCategory;
  refCode: string;
  nom: string;
  owned: boolean;
}

/** Détail d'un album : ses entrées ordonnées, sans compteur d'entrées séparé. */
export interface AlbumDetail {
  id: string;
  name: string;
  entries: AlbumEntry[];
}

export interface AlbumListResponse {
  albums: AlbumSummary[];
  maxAlbums: number;
}

export interface AlbumDetailResponse {
  album: AlbumDetail;
  maxEntries: number;
}

/** Une carte possédée épinglée sur la vitrine, positionnée de 1 à 5. */
export interface PinnedCard {
  position: number;
  userCardId: string;
  category: AlbumCategory;
  refCode: string;
  rarity: Rarity;
  nom: string;
  score: number;
  blasonUrl: string | null;
  blasonCredit: string | null;
}
