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
