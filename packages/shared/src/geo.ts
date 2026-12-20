import type { Rarity } from './rarity';

/** Nombre de communes du référentiel France, source unique des copies publiques. */
export const FRANCE_COMMUNE_COUNT = 34_869;

/**
 * Le même nombre, formaté avec une espace normale : les copies et les tests
 * existants attendent `34 869`, pas l'espace insécable d'`Intl`.
 */
export const FRANCE_COMMUNE_COUNT_LABEL = String(FRANCE_COMMUNE_COUNT).replace(
  /\B(?=(\d{3})+(?!\d))/g,
  ' ',
);

/**
 * L'échantillon initial des pages communes : seules les villes légendaires et
 * mythiques (population ≥ 100 000 habitants) reçoivent une fiche prérendue.
 * Le générateur de pages, le corps SEO, le sitemap et le maillage partagent
 * cette règle unique pour ne jamais lier une URL qui n'existe pas.
 */
export const COMMUNE_PAGE_RARITIES = ['LEGENDAIRE', 'MYTHIQUE'] as const;

/** Code INSEE accepté par une URL de commune : cinq chiffres ou Corse `2A`/`2B`. */
export const COMMUNE_INSEE_CODE = /^(?:[0-9]{5}|2[AB][0-9]{3})$/;

/** Vrai si la rareté fait partie de l'échantillon public des pages communes. */
function isCommunePageRarity(rarity: Rarity): boolean {
  return (COMMUNE_PAGE_RARITIES as readonly Rarity[]).includes(rarity);
}

/**
 * Vrai si la commune a une fiche publique : rareté de l'échantillon et code
 * INSEE valide. Le prérendu, le sitemap, l'API et le maillage web partagent ce
 * prédicat pour ne jamais lier une URL qui n'existe pas.
 */
export function isCommunePage(code: string, rarity: Rarity): boolean {
  return isCommunePageRarity(rarity) && COMMUNE_INSEE_CODE.test(code);
}

/** Modèle TanStack et chemin public d'une fiche commune. */
export const COMMUNE_PAGE_PATH = '/communes/:code';
const COMMUNE_PAGE_PATH_PREFIX = '/communes/';

export function communePagePath(code: string): string {
  return `${COMMUNE_PAGE_PATH_PREFIX}${code}`;
}
