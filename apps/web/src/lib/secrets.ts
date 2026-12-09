import { queryOptions } from '@tanstack/react-query';
import { api } from './api';
import { isApiErrorValue } from './tickets';

/**
 * Un secret **débloqué**, tel que l'API le rend.
 *
 * Ce module ne connaît pas le catalogue : il reste dans `apps/api`, et le
 * bundle web ne reçoit que les lignes déjà acquises. Aucune clé n'est donc
 * importée ici, et `key` reste une simple chaîne opaque.
 */
export interface UnlockedSecret {
  key: string;
  label: string;
  description: string;
  payout: number;
  /** Le titre que ce secret ouvre, s'il en ouvre un. */
  title?: string;
}

export interface SecretsView {
  secrets: UnlockedSecret[];
  /** Le libellé du titre actif, résolu par le serveur ; `null` si aucun. */
  activeTitle: string | null;
}

const FALLBACK_MESSAGE = 'Une erreur est survenue. Réessayez.';

export class SecretsApiError extends Error {
  readonly code: string | null;

  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'SecretsApiError';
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

function throwSecretsError(value: unknown): never {
  const info = toApiErrorInfo(value);
  throw new SecretsApiError(info.message, info.code);
}

export const secretsQueryKey = ['secrets'] as const;

export async function fetchUnlockedSecrets(): Promise<SecretsView> {
  const { data, error } = await api.api.v1.secrets.get();
  if (error) throwSecretsError(error);
  if (data && typeof data === 'object' && 'secrets' in data) {
    return { secrets: data.secrets, activeTitle: data.activeTitle };
  }
  throwSecretsError(data);
}

export function secretsQueryOptions() {
  return queryOptions({
    queryKey: secretsQueryKey,
    queryFn: fetchUnlockedSecrets,
    staleTime: 30_000,
    retry: false,
  });
}

/**
 * Choisit le titre affiché, ou l'efface avec `null`. Le serveur vérifie que le
 * secret est débloqué ; un titre verrouillé répond `403 SECRET_NOT_UNLOCKED`,
 * dont le message est déjà en français et se montre tel quel.
 */
export async function setProfileTitle(title: string | null): Promise<string | null> {
  // Eden réduit le corps de `t.Union([t.Null(), ...littéraux])` à `null` : la
  // liste fermée des clés reste l'autorité du serveur, qui refuse une clé hors
  // catalogue (422) ou non débloquée (403). Le bundle web ne connaissant pas le
  // catalogue, la clé n'y est qu'une chaîne opaque ; l'assertion se limite à ce
  // point d'entrée et ne traverse aucune logique.
  const body = { title } as Parameters<typeof api.api.v1.profile.title.patch>[0];
  const { data, error } = await api.api.v1.profile.title.patch(body);
  if (error) throwSecretsError(error);
  if (data && typeof data === 'object' && 'title' in data) {
    return data.title;
  }
  throwSecretsError(data);
}

/** Le message du serveur d'abord : c'est lui qui connaît le refus. */
export function secretErrorMessage(error: unknown): string {
  if (error instanceof SecretsApiError) {
    return error.message;
  }
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return FALLBACK_MESSAGE;
}
