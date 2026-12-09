import type { PalmaresArchiveKind } from '@hexamap/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from './api';
import type { PalmaresCard } from './palmares';
import { isApiErrorValue } from './tickets';

/**
 * Les archives du Palmarès, lues par une route **publique** : aucune session,
 * aucune donnée de joueur qui ne soit déjà publique. Le serveur rend le
 * règlement gelé ; le navigateur ne recalcule ni rang ni score.
 */

export interface ArchiveWinner {
  rank: number;
  score: number;
  tableauId: string | null;
  player: { id: string; pseudo: string; profilePublic: boolean; title: string | null };
  cards: PalmaresCard[];
}

export interface PalmaresArchive {
  kind: PalmaresArchiveKind;
  label: string;
  settledAt: string;
  winners: ArchiveWinner[];
}

export interface ArchiveWeek {
  label: string;
  settledAt: string;
}

const FALLBACK_MESSAGE = 'Une erreur est survenue. Réessayez.';

function messageOf(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'value' in error) {
    const body = (error as { value: unknown }).value;
    if (isApiErrorValue(body)) return body.message;
  }
  if (isApiErrorValue(error)) return error.message;
  return FALLBACK_MESSAGE;
}

export async function fetchPalmaresArchive(label: string): Promise<PalmaresArchive> {
  const { data, error } = await api.api.v1.archives.palmares({ label }).get();
  if (error) throw new Error(messageOf(error));
  if (data && typeof data === 'object' && 'winners' in data) return data as PalmaresArchive;
  throw new Error(FALLBACK_MESSAGE);
}

export async function fetchArchiveWeeks(): Promise<ArchiveWeek[]> {
  const { data, error } = await api.api.v1.archives.palmares.get();
  if (error) throw new Error(messageOf(error));
  if (data && typeof data === 'object' && 'weeks' in data) {
    return (data as { weeks: ArchiveWeek[] }).weeks;
  }
  throw new Error(FALLBACK_MESSAGE);
}

export const palmaresArchiveQueryKey = (label: string) => ['palmares', 'archive', label] as const;

export function palmaresArchiveQueryOptions(label: string) {
  return queryOptions({
    queryKey: palmaresArchiveQueryKey(label),
    queryFn: () => fetchPalmaresArchive(label),
    staleTime: 300_000,
    retry: false,
  });
}

export const archiveWeeksQueryKey = ['palmares', 'archives'] as const;

export function archiveWeeksQueryOptions() {
  return queryOptions({
    queryKey: archiveWeeksQueryKey,
    queryFn: fetchArchiveWeeks,
    staleTime: 300_000,
    retry: false,
  });
}
