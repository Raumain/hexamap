/**
 * Code INSEE de la commune à laquelle rattacher une ligne d'adressage.
 * Paris, Lyon et Marseille publient leurs adresses par arrondissement
 * (75101-75120, 69381-69389, 13201-13216) : ce sont des toponymes
 * d'adressage, pas des communes. Le référentiel ne connaît que la commune
 * racine, et `nb_communes` doit compter des communes, jamais des arrondissements.
 */
export function resolveCommuneCode(code: string): string {
  if (!/^[0-9]{5}$/.test(code)) return code;

  const value = Number.parseInt(code, 10);
  if (value >= 75101 && value <= 75120) return '75056';
  if (value >= 69381 && value <= 69389) return '69123';
  if (value >= 13201 && value <= 13216) return '13055';
  return code;
}
