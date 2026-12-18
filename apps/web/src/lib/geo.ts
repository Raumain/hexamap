import type { GeoStats, Rarity } from '@hexamap/shared';
import { queryOptions } from '@tanstack/react-query';
import { FALLBACK_MESSAGE } from '../content/messages';
import { api } from './api';
import { isApiErrorValue } from './tickets';

/**
 * Les pages géographiques, lues par des routes **publiques**. Aucune donnée de
 * joueur : le référentiel, ses compteurs et le barème. Le classement des
 * communes est celui du serveur (`score_base`), jamais un tri du navigateur.
 */

interface GeoRarityCount {
  rarity: Rarity;
  count: number;
}

interface GeoCommune {
  code: string;
  nom: string;
  population: number;
  rarity: Rarity;
  score: number;
}

interface GeoDepartmentSummary {
  code: string;
  nom: string;
  population: number;
  communes: number;
  byRarity: GeoRarityCount[];
}

interface GeoRegionSummary {
  code: string;
  nom: string;
  departments: number;
  communes: number;
  byRarity: GeoRarityCount[];
}

export interface GeoRegionDetail {
  code: string;
  nom: string;
  byRarity: GeoRarityCount[];
  departments: GeoDepartmentSummary[];
  topCommunes: GeoCommune[];
  stats: GeoStats | null;
}

export interface GeoDepartmentDetail {
  code: string;
  nom: string;
  population: number;
  region: { code: string; nom: string };
  byRarity: GeoRarityCount[];
  topCommunes: GeoCommune[];
  neighbours: Array<{ code: string; nom: string }>;
  stats: GeoStats | null;
}

interface GeoChronique {
  resume: string;
  faits: Array<{ label: string; valeur: string }>;
  sourceTitre: string | null;
  sourceUrl: string;
  licence: string;
}

export interface GeoCommuneDetail {
  code: string;
  nom: string;
  population: number;
  rarity: Rarity;
  score: number;
  codeDepartement: string;
  nomDepartement: string;
  codeRegion: string;
  nomRegion: string;
  chronique: GeoChronique | null;
}

function messageOf(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'value' in error) {
    const body = (error as { value: unknown }).value;
    if (isApiErrorValue(body)) return body.message;
  }
  if (isApiErrorValue(error)) return error.message;
  return FALLBACK_MESSAGE;
}

async function fetchRegions(): Promise<GeoRegionSummary[]> {
  const { data, error } = await api.api.v1.geo.regions.get();
  if (error) throw new Error(messageOf(error));
  if (data && typeof data === 'object' && 'regions' in data) return data.regions;
  throw new Error(FALLBACK_MESSAGE);
}

async function fetchRegion(code: string): Promise<GeoRegionDetail> {
  const { data, error } = await api.api.v1.geo.regions({ code }).get();
  if (error) throw new Error(messageOf(error));
  if (data && typeof data === 'object' && 'departments' in data) return data;
  throw new Error(FALLBACK_MESSAGE);
}

async function fetchDepartement(code: string): Promise<GeoDepartmentDetail> {
  const { data, error } = await api.api.v1.geo.departements({ code }).get();
  if (error) throw new Error(messageOf(error));
  if (data && typeof data === 'object' && 'neighbours' in data) return data;
  throw new Error(FALLBACK_MESSAGE);
}

async function fetchCommune(code: string): Promise<GeoCommuneDetail> {
  const { data, error } = await api.api.v1.geo.communes({ code }).get();
  if (error) throw new Error(messageOf(error));
  if (data && typeof data === 'object' && 'codeDepartement' in data) return data;
  throw new Error(FALLBACK_MESSAGE);
}

export function regionsQueryOptions() {
  return queryOptions({
    queryKey: ['geo', 'regions'] as const,
    queryFn: fetchRegions,
    staleTime: 300_000,
    retry: false,
  });
}

export function regionQueryOptions(code: string) {
  return queryOptions({
    queryKey: ['geo', 'region', code] as const,
    queryFn: () => fetchRegion(code),
    staleTime: 300_000,
    retry: false,
  });
}

export function departementQueryOptions(code: string) {
  return queryOptions({
    queryKey: ['geo', 'departement', code] as const,
    queryFn: () => fetchDepartement(code),
    staleTime: 300_000,
    retry: false,
  });
}

export function communeQueryOptions(code: string) {
  return queryOptions({
    queryKey: ['geo', 'commune', code] as const,
    queryFn: () => fetchCommune(code),
    staleTime: 300_000,
    retry: false,
  });
}
