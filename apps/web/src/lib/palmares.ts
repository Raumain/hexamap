import type {
  Category,
  PalmaresBadgeKey,
  PalmaresPeriodKind,
  PalmaresTheme,
  Rarity,
} from '@hexamap/shared';
import { queryOptions } from '@tanstack/react-query';
import { FALLBACK_MESSAGE } from '../content/messages';
import { api } from './api';
import { isApiErrorValue } from './tickets';

class PalmaresApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'PalmaresApiError';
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

function throwPalmaresError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new PalmaresApiError(info.message, info.code);
}

export interface PalmaresCard {
  cardId: string | null;
  category: Category;
  refCode: string;
  nom: string;
  rarity: Rarity;
  score: number;
  blasonUrl: string | null;
  blasonCredit: string | null;
  /** Le badge que porte la carte — celui qui se lit sur sa planche. */
  badge: { key: PalmaresBadgeKey; periodKind: PalmaresPeriodKind; periodLabel: string } | null;
}

/** L'échelle demandée : `week` et `theme` classent les tableaux, `day` les cartes grattées. */
export type PalmaresPeriod = 'week' | 'theme' | 'day';

export type { PalmaresTheme };

/**
 * Une ligne du classement telle que le serveur la rend. `rank` et `score` sont
 * ceux que le serveur a calculés — `tableaux.score` figé pour la semaine, le
 * score de la révélation pour le jour : le navigateur ne les recalcule jamais,
 * et n'importe aucune formule. `yours` dit si la ligne appartient au joueur
 * courant : seule condition qui rende le Cartel lisible. Selon l'échelle,
 * `cards` porte les quatre lieux du tableau et `card` la carte unique du jour.
 */
export interface PalmaresEntry {
  rank: number;
  tableauId: string;
  name: string;
  score: number;
  createdAt: string;
  yours: boolean;
  player: { id: string; pseudo: string; profilePublic: boolean; title: string | null };
  cards: PalmaresCard[];
  card: PalmaresCard | null;
}

/**
 * Une seule forme pour les deux échelles. `week` et ses bornes sont toujours
 * présents ; `day` et les siennes ne le sont que pour `period=day`.
 */
export interface Palmares {
  period: PalmaresPeriod;
  week: string;
  weekStart: string;
  weekEnd: string;
  day: string | null;
  dayStart: string | null;
  dayEnd: string | null;
  current: boolean;
  total: number;
  items: PalmaresEntry[];
  /** Le thème de la semaine, rendu pour `period=theme` seulement ; `null` sinon. */
  theme: PalmaresTheme | null;
}

const palmaresQueryKey = (period: PalmaresPeriod) => ['palmares', period] as const;

async function fetchPalmares(period: PalmaresPeriod): Promise<Palmares> {
  const { data, error } = await api.api.v1.palmares.get({
    query: { period },
  });
  if (error) throwPalmaresError(error);
  if (data && typeof data === 'object' && 'items' in data) {
    return data;
  }
  throwPalmaresError(data);
}

export function palmaresQueryOptions(period: PalmaresPeriod) {
  return queryOptions({
    queryKey: palmaresQueryKey(period),
    queryFn: () => fetchPalmares(period),
    staleTime: 30_000,
    retry: false,
  });
}

export function palmaresErrorMessage(error: unknown): string {
  if (error instanceof PalmaresApiError) {
    switch (error.code) {
      case 'UNAUTHORIZED':
        return 'Votre session a expiré. Reconnectez-vous pour lire le classement.';
      default:
        break;
    }
  }
  return error instanceof Error ? error.message : FALLBACK_MESSAGE;
}
