import type { SortingState } from '@tanstack/react-table';
import { COLLECTION_SORT } from '../content/collection';

export type CollectionSortValue = (typeof COLLECTION_SORT.options)[number]['value'];

const SORT_VALUES: ReadonlySet<string> = new Set(
  COLLECTION_SORT.options.map((option) => option.value),
);

function isCollectionSortValue(value: string): value is CollectionSortValue {
  return SORT_VALUES.has(value);
}

/** Le menu ne décrit qu'un tri à la fois : le premier état de la table le nourrit. */
export function sortingToValue(sorting: SortingState): CollectionSortValue {
  const first = sorting[0];
  if (!first) return '';
  const value = `${first.id}:${first.desc ? 'desc' : 'asc'}`;
  return isCollectionSortValue(value) ? value : '';
}

/** Une valeur hors menu — y compris `''` — retombe sur l'ordre d'origine, jamais sur une colonne inventée. */
export function valueToSorting(value: string): SortingState {
  if (value === '' || !isCollectionSortValue(value)) return [];
  const separator = value.lastIndexOf(':');
  return [
    {
      id: value.slice(0, separator),
      desc: value.slice(separator + 1) === 'desc',
    },
  ];
}
