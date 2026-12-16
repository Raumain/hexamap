/**
 * Passeport du cartographe — limites, validations et statistiques pures
 * (`.docs/02-database.md` §4.28, `.docs/01-architecture.md` §2.16).
 *
 * Le serveur reste seul juge des écritures ; ces fonctions ne dépendent ni de
 * la base ni de l'horloge réelle : `now` est injecté pour des tests déterministes.
 */

export const PASSPORT_MAX_ENTRIES = 200;
export const PASSPORT_NOTE_MAX = 280;

export interface PassportEntry {
  codeInsee: string;
  nom: string;
  codeDepartement: string;
  departementNom: string;
  codeRegion: string;
  regionNom: string;
  visitedOn: string;
  note: string | null;
}

export interface PassportStats {
  communes: number;
  departements: number;
  regions: number;
}

export interface PassportResponse {
  entries: PassportEntry[];
  stats: PassportStats;
  maxEntries: number;
}

export interface PassportEntryInput {
  codeInsee: string;
  visitedOn: string;
  note?: string | null;
}

const PARIS_DATE = new Intl.DateTimeFormat('fr-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Date civile `AAAA-MM-JJ` à Europe/Paris, jour de référence du Passeport. */
export function parisDateString(now: Date): string {
  const parts = PARIS_DATE.formatToParts(now);
  let year = '';
  let month = '';
  let day = '';
  for (const part of parts) {
    if (part.type === 'year') year = part.value;
    else if (part.type === 'month') month = part.value;
    else if (part.type === 'day') day = part.value;
  }
  return `${year}-${month}-${day}`;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Vrai seulement pour une date civile réelle au format strict `AAAA-MM-JJ`. */
export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return false;

  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export type PassportDateProblem = 'INVALID' | 'FUTURE';

/**
 * Problème de date de visite, ou `null` si la date est valide et non future
 * par rapport au jour civil de Paris de `now`.
 */
export function passportDateProblem(value: string, now: Date): PassportDateProblem | null {
  if (!isValidIsoDate(value)) return 'INVALID';
  if (value > parisDateString(now)) return 'FUTURE';
  return null;
}

export type PassportNoteResult =
  | { ok: true; note: string | null }
  | { ok: false; reason: 'TOO_LONG' };

/**
 * Normalise une note : espaces retirés, vide devient `null`, et une note de
 * plus de `PASSPORT_NOTE_MAX` caractères est invalide.
 */
export function normalizePassportNote(note: string | null | undefined): PassportNoteResult {
  if (note === null || note === undefined) return { ok: true, note: null };
  const trimmed = note.trim();
  if (trimmed.length === 0) return { ok: true, note: null };
  if (trimmed.length > PASSPORT_NOTE_MAX) return { ok: false, reason: 'TOO_LONG' };
  return { ok: true, note: trimmed };
}

/** Compte les communes, départements et régions distincts d'une liste d'étapes. */
export function computePassportStats(
  entries: readonly Pick<PassportEntry, 'codeInsee' | 'codeDepartement' | 'codeRegion'>[],
): PassportStats {
  const communes = new Set<string>();
  const departements = new Set<string>();
  const regions = new Set<string>();

  for (const entry of entries) {
    communes.add(entry.codeInsee);
    departements.add(entry.codeDepartement);
    regions.add(entry.codeRegion);
  }

  return {
    communes: communes.size,
    departements: departements.size,
    regions: regions.size,
  };
}
