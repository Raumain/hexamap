import type { Rarity } from '@hexamap/shared';
import { craftGroupKey, groupExemplaires, RARITY, rankCardsByCompatibility } from '@hexamap/shared';

/** Carte minimale du tiroir : le reste du type de l'appelant est conservé par `T`. */
export interface DrawerCardEntry {
  id: string;
  category: string;
  refCode: string;
  rarity: Rarity;
  acquiredAt?: string;
}

export interface DrawerRow<T extends DrawerCardEntry> {
  /** Identité de la ligne : la clé de groupe, jamais l'identifiant d'une copie. */
  id: string;
  /** Copie réellement proposée au clic. */
  card: T;
  /** Copies sélectionnables du groupe, c'est-à-dire celles que l'appelant a laissées passer. */
  count: number;
  /** Vraie dès qu'**une** copie du groupe valide un lien, pas seulement le représentant. */
  compatible: boolean;
}

/**
 * Lignes du tiroir de La Planche : une par carte possédée — catégorie, référence et
 * rareté —, jamais une par copie. `eligible` est déjà filtré par l'appelant
 * (catégorie de l'emplacement, `locked`, recherche), donc `count` ne compte que des
 * copies réellement sélectionnables : une copie verrouillée n'arrive jamais ici.
 * Aucune mutation : compatibles d'abord, puis, dans chaque camp, les raretés
 * décroissantes (Mythique en tête). À rareté et compatibilité égales, l'ordre
 * reçu est conservé (tri stable).
 */
export function tableauDrawerRows<T extends DrawerCardEntry>(
  eligible: readonly T[],
  compatibleIds: readonly string[],
): DrawerRow<T>[] {
  const compatibleSet = new Set(compatibleIds);

  // La compatibilité appartient au groupe : une copie compatible rend la ligne
  // compatible même quand ce n'est pas la copie représentative.
  const compatibleKeys = new Set<string>();
  for (const card of eligible) {
    if (compatibleSet.has(card.id)) compatibleKeys.add(craftGroupKey(card));
  }

  const rows: DrawerRow<T>[] = groupExemplaires(eligible).map((group) => ({
    id: group.key,
    card: group.representative,
    count: group.count,
    compatible: compatibleKeys.has(group.key),
  }));

  // Tri secondaire par rareté décroissante (RARITY est l'ordre canonique, son
  // index est le rang), appliqué à une copie : l'entrée React n'est jamais mutée.
  // `Array.prototype.sort` est stable, donc l'ordre reçu survit à rareté égale.
  const byRarity = [...rows].sort(
    (left, right) => RARITY.indexOf(right.card.rarity) - RARITY.indexOf(left.card.rarity),
  );

  // Tri primaire par compatibilité : même règle que le domaine, appliquée à la
  // clé de groupe. Entrée jamais mutée.
  return rankCardsByCompatibility(
    byRarity,
    new Set(byRarity.filter((row) => row.compatible).map((row) => row.id)),
  );
}
