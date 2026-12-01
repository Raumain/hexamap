import { describe, expect, it } from 'bun:test';
import { COLLECTION_SORT } from '../../../apps/web/src/content/collection';
import {
  type CollectionSortValue,
  sortingToValue,
  valueToSorting,
} from '../../../apps/web/src/lib/collection-sort';

const MENU_VALUES: CollectionSortValue[] = COLLECTION_SORT.options.map((option) => option.value);

describe('Cadastre tri §3.1 — le menu nourrit la table', () => {
  it('Cadastre tri §3.1 — une table sans tri rend l’ordre d’origine', () => {
    expect(sortingToValue([])).toBe('');
  });

  it('Cadastre tri §3.1 — l’ordre d’origine ne trie rien', () => {
    expect(valueToSorting('')).toEqual([]);
  });

  it('Cadastre tri §3.1 — chaque valeur du menu fait l’aller-retour', () => {
    for (const value of MENU_VALUES) {
      const sorting = valueToSorting(value);
      expect(sortingToValue(sorting), `Aller-retour rompu pour « ${value} »`).toBe(value);
    }
  });

  it('Cadastre tri §3.1 — décroissant et croissant se lisent dans `desc`', () => {
    expect(valueToSorting('exemplaireCount:desc')).toEqual([{ id: 'exemplaireCount', desc: true }]);
    expect(valueToSorting('exemplaireCount:asc')).toEqual([{ id: 'exemplaireCount', desc: false }]);
  });

  it('Cadastre tri §3.1 — « Carte (A à Z) » trie sur le nom, croissant', () => {
    expect(valueToSorting('nom:asc')).toEqual([{ id: 'nom', desc: false }]);
  });
});

describe('Cadastre tri §3.2 — une seule source, jamais une colonne inventée', () => {
  it('Cadastre tri §3.2 — un tri multiple ne retient que le premier', () => {
    const sorting = [
      { id: 'exemplaireCount', desc: true },
      { id: 'score', desc: false },
    ];
    expect(sortingToValue(sorting)).toBe('exemplaireCount:desc');
  });

  it('Cadastre tri §3.2 — une valeur inconnue ne produit aucun identifiant de colonne', () => {
    for (const value of ['inconnu:desc', 'exemplaireCount', '', 'rarity:asc']) {
      expect(valueToSorting(value), `Valeur non vide pour « ${value} »`).toEqual([]);
    }
  });

  it('Cadastre tri §3.2 — un tri hors menu se présente comme l’ordre d’origine', () => {
    expect(sortingToValue([{ id: 'rarity', desc: true }])).toBe('');
  });

  it('Cadastre tri §3.2 — le menu ne déclare aucune valeur en double', () => {
    expect(new Set(MENU_VALUES).size).toBe(MENU_VALUES.length);
  });
});
