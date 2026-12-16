import type {
  AlbumCategory,
  AlbumDetail,
  AlbumDetailResponse,
  AlbumListResponse,
} from '@hexamap/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { ALBUMS_ERRORS } from '../content/albums';
import { api } from './api';
import { isApiErrorValue } from './tickets';

class AlbumApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'AlbumApiError';
    this.code = code;
  }
}

function toApiErrorInfo(value: unknown): { code: string | null; message: string } {
  if (typeof value === 'object' && value !== null && 'value' in value) {
    const body = value.value;
    if (isApiErrorValue(body)) {
      return { code: body.code, message: body.message };
    }
  }
  if (isApiErrorValue(value)) {
    return { code: value.code, message: value.message };
  }
  return { code: null, message: ALBUMS_ERRORS.fallback };
}

function throwAlbumError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new AlbumApiError(info.message, info.code);
}

/** Message français par code stable ; le message serveur reste le repli. */
export function albumsErrorMessage(error: unknown): string {
  if (error instanceof AlbumApiError) {
    const codes: Record<string, string> = ALBUMS_ERRORS.codes;
    const mapped = error.code ? codes[error.code] : undefined;
    if (mapped) return mapped;
    return error.message;
  }
  if (error instanceof Error && error.message.length > 0) return error.message;
  return ALBUMS_ERRORS.unreachable;
}

const albumsQueryKey = ['albums', 'list'] as const;
const albumDetailQueryKey = (albumId: string) => ['albums', 'detail', albumId] as const;

async function fetchAlbums(): Promise<AlbumListResponse> {
  const { data, error } = await api.api.v1.albums.get();
  if (error) throwAlbumError(error);
  if (data && typeof data === 'object' && 'albums' in data && 'maxAlbums' in data) {
    return data;
  }
  throwAlbumError(data);
}

export function albumsQueryOptions() {
  return queryOptions({
    queryKey: albumsQueryKey,
    queryFn: fetchAlbums,
    staleTime: 15_000,
    retry: false,
  });
}

async function fetchAlbumDetail(albumId: string): Promise<AlbumDetailResponse> {
  const { data, error } = await api.api.v1.albums({ id: albumId }).get();
  if (error) throwAlbumError(error);
  if (data && typeof data === 'object' && 'album' in data && 'maxEntries' in data) {
    return data;
  }
  throwAlbumError(data);
}

export function albumDetailQueryOptions(albumId: string) {
  return queryOptions({
    queryKey: albumDetailQueryKey(albumId),
    queryFn: () => fetchAlbumDetail(albumId),
    staleTime: 15_000,
    retry: false,
  });
}

async function createAlbum(name: string): Promise<AlbumDetail> {
  const { data, error } = await api.api.v1.albums.post({ name });
  if (error) throwAlbumError(error);
  if (data && typeof data === 'object' && 'album' in data) {
    return data.album;
  }
  throwAlbumError(data);
}

async function renameAlbum(albumId: string, name: string): Promise<AlbumDetail> {
  const { data, error } = await api.api.v1.albums({ id: albumId }).patch({ name });
  if (error) throwAlbumError(error);
  if (data && typeof data === 'object' && 'album' in data) {
    return data.album;
  }
  throwAlbumError(data);
}

async function deleteAlbum(albumId: string): Promise<boolean> {
  const { data, error } = await api.api.v1.albums({ id: albumId }).delete();
  if (error) throwAlbumError(error);
  if (data && typeof data === 'object' && 'deleted' in data) {
    return data.deleted;
  }
  throwAlbumError(data);
}

interface AlbumEntryInput {
  readonly albumId: string;
  readonly category: AlbumCategory;
  readonly refCode: string;
}

async function addAlbumEntry(input: AlbumEntryInput): Promise<AlbumDetail> {
  const { data, error } = await api.api.v1
    .albums({ id: input.albumId })
    .entries.post({ category: input.category, refCode: input.refCode });
  if (error) throwAlbumError(error);
  if (data && typeof data === 'object' && 'album' in data) {
    return data.album;
  }
  throwAlbumError(data);
}

async function removeAlbumEntry(input: AlbumEntryInput): Promise<AlbumDetail> {
  const { data, error } = await api.api.v1
    .albums({ id: input.albumId })
    .entries({ category: input.category })({ refCode: input.refCode })
    .delete();
  if (error) throwAlbumError(error);
  if (data && typeof data === 'object' && 'album' in data) {
    return data.album;
  }
  throwAlbumError(data);
}

function invalidateAlbums(queryClient: ReturnType<typeof useQueryClient>): void {
  void queryClient.invalidateQueries({ queryKey: albumsQueryKey });
  void queryClient.invalidateQueries({ queryKey: ['albums', 'detail'] });
}

export function useCreateAlbumMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createAlbum,
    onSuccess: () => invalidateAlbums(queryClient),
  });
}

export function useRenameAlbumMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ albumId, name }: { albumId: string; name: string }) =>
      renameAlbum(albumId, name),
    onSuccess: () => invalidateAlbums(queryClient),
  });
}

export function useDeleteAlbumMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteAlbum,
    onSuccess: () => invalidateAlbums(queryClient),
  });
}

export function useAddAlbumEntryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: addAlbumEntry,
    onSuccess: () => invalidateAlbums(queryClient),
  });
}

export function useRemoveAlbumEntryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: removeAlbumEntry,
    onSuccess: () => invalidateAlbums(queryClient),
  });
}

/* ── Recherche de références pour les entrées d’album ─────────────────────── */

async function fetchRefRegions() {
  const { data, error } = await api.api.v1.ref.regions.get();
  if (error) throwAlbumError(error);
  if (data && typeof data === 'object' && 'items' in data) return data;
  throwAlbumError(data);
}

export function albumRefRegionsQueryOptions() {
  return queryOptions({
    queryKey: ['albums', 'ref', 'regions'] as const,
    queryFn: fetchRefRegions,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

async function fetchRefDepartements() {
  const { data, error } = await api.api.v1.ref.departements.get();
  if (error) throwAlbumError(error);
  if (data && typeof data === 'object' && 'items' in data) return data;
  throwAlbumError(data);
}

export function albumRefDepartementsQueryOptions() {
  return queryOptions({
    queryKey: ['albums', 'ref', 'departements'] as const,
    queryFn: fetchRefDepartements,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

async function fetchRefCommunes(q: string) {
  const { data, error } = await api.api.v1.ref.communes.get({
    query: { q, limit: 20 },
  });
  if (error) throwAlbumError(error);
  if (data && typeof data === 'object' && 'items' in data) return data;
  throwAlbumError(data);
}

export function albumRefCommunesQueryOptions(q: string) {
  const trimmed = q.trim();
  return queryOptions({
    queryKey: ['albums', 'ref', 'communes', trimmed] as const,
    queryFn: () => fetchRefCommunes(trimmed),
    enabled: trimmed.length >= 2,
    staleTime: 60_000,
    retry: false,
  });
}

async function fetchRefOdonymes(q: string) {
  const { data, error } = await api.api.v1.ref.odonymes.get({
    query: { q, limit: 20 },
  });
  if (error) throwAlbumError(error);
  if (data && typeof data === 'object' && 'items' in data) return data;
  throwAlbumError(data);
}

export function albumRefOdonymesQueryOptions(q: string) {
  const trimmed = q.trim();
  return queryOptions({
    queryKey: ['albums', 'ref', 'odonymes', trimmed] as const,
    queryFn: () => fetchRefOdonymes(trimmed),
    enabled: trimmed.length >= 2,
    staleTime: 60_000,
    retry: false,
  });
}

async function fetchMonuments() {
  const { data, error } = await api.api.v1.monuments.get();
  if (error) throwAlbumError(error);
  if (data && typeof data === 'object' && 'monuments' in data) return data;
  throwAlbumError(data);
}

export function albumMonumentsQueryOptions() {
  return queryOptions({
    queryKey: ['albums', 'ref', 'monuments'] as const,
    queryFn: fetchMonuments,
    staleTime: 60_000,
    retry: false,
  });
}
