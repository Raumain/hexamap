import type { CardCategory, Rarity } from '@hexamap/db';
import { RARITY_LABELS } from '@hexamap/shared';
import { db } from '../db';
import { resolveCardDetail } from './card-detail';
import { cardNomKey, type Executor, resolveCardAssets, resolveCardNoms } from './draw';

/** Libellés français des catégories affichées sur la page partagée. */
const CATEGORY_LABELS: Record<CardCategory, string> = {
  REGION: 'Région',
  DEPARTEMENT: 'Département',
  COMMUNE: 'Commune',
  RUE: 'Rue',
  MONUMENT: 'Monument',
};

/** UUID canonique, insensible à la casse : toute autre forme est refusée avant la base. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Borne de sécurité sur le pseudo affiché : un pseudo anormal est masqué. */
const OWNER_PSEUDO_MAX_LENGTH = 60;

export interface SharedCardView {
  id: string;
  category: 'REGION' | 'DEPARTEMENT' | 'COMMUNE' | 'RUE' | 'MONUMENT';
  categoryLabel: string;
  refCode: string;
  nom: string;
  rarity: Rarity | null;
  rarityLabel: string | null;
  score: number | null;
  blasonUrl: string | null;
  blasonCredit: string | null;
  ownerPseudo: string | null;
  region: { code: string; nom: string } | null;
  departement: { code: string; nom: string } | null;
  detail: {
    population: number | null;
    nbCommunes: number | null;
    codeDepartement: string | null;
    nomDepartement: string | null;
    codeRegion: string | null;
    nomRegion: string | null;
    description: string | null;
    edition: string | null;
    imageUrl: string | null;
    imageCredit: string | null;
  };
}

/** Vrai si la valeur est un UUID strict (insensible à la casse). */
export function validateShareCardId(value: string): boolean {
  return UUID_PATTERN.test(value);
}

interface PlaceRef {
  code: string;
  nom: string;
}

/**
 * Le pseudo n'est visible que si la vitrine n'est pas explicitement privée,
 * s'il reste raisonnable et s'il ne ressemble pas à une adresse électronique.
 */
function visibleOwnerPseudo(
  pseudo: string | null,
  name: string | null,
  profilePublic: boolean | null,
): string | null {
  if (profilePublic === false) return null;
  const candidate = (pseudo ?? name ?? '').trim();
  if (candidate.length === 0 || candidate.length > OWNER_PSEUDO_MAX_LENGTH) return null;
  if (candidate.includes('@')) return null;
  return candidate;
}

interface Parents {
  region: PlaceRef | null;
  departement: PlaceRef | null;
}

function place(code: string | null, nom: string | null): PlaceRef | null {
  if (code === null || nom === null || code.length === 0 || nom.length === 0) return null;
  return { code, nom };
}

/**
 * Déduit la région et le département sans jamais inventer : ils viennent du
 * détail résolu (ou de la première commune d'une rue, quand elle existe).
 */
function resolveParents(
  category: CardCategory,
  refCode: string,
  resolvedNom: string | undefined,
  detail: Awaited<ReturnType<typeof resolveCardDetail>>,
): Parents {
  switch (category) {
    case 'REGION':
      return {
        region: resolvedNom === undefined ? null : { code: refCode, nom: resolvedNom },
        departement: null,
      };
    case 'DEPARTEMENT':
    case 'COMMUNE':
    case 'MONUMENT':
      return {
        region: place(detail.codeRegion, detail.nomRegion),
        departement: place(detail.codeDepartement, detail.nomDepartement),
      };
    case 'RUE': {
      const first = detail.communes?.[0];
      if (first === undefined) return { region: null, departement: null };
      return {
        region: place(first.codeRegion, first.nomRegion),
        departement: place(first.codeDepartement, first.nomDepartement),
      };
    }
  }
}

/**
 * Charge la vue publique d'une carte possédée, ou `null` si l'identifiant est
 * invalide ou la carte absente. Ne sélectionne ni courriel ni solde ; une
 * erreur de lecture remonte à l'appelant.
 */
async function loadSharedCardWith(exec: Executor, id: string): Promise<SharedCardView | null> {
  if (!validateShareCardId(id)) return null;

  const row = await exec
    .selectFrom('user_cards')
    .leftJoin('user', 'user.id', 'user_cards.user_id')
    .leftJoin('user_profiles', 'user_profiles.user_id', 'user_cards.user_id')
    .select([
      'user_cards.id as id',
      'user_cards.category as category',
      'user_cards.ref_code as ref_code',
      'user_cards.rarity as rarity',
      'user_cards.score as score',
      'user.pseudo as owner_pseudo',
      'user.name as owner_name',
      'user_profiles.profile_public as profile_public',
    ])
    .where('user_cards.id', '=', id.toLowerCase())
    .executeTakeFirst();

  if (row === undefined) return null;

  const card = { category: row.category, ref_code: row.ref_code };
  const key = cardNomKey(card.category, card.ref_code);
  const [noms, assets, detail] = await Promise.all([
    resolveCardNoms(exec, [card]),
    resolveCardAssets(exec, [card]),
    resolveCardDetail(exec, row.category, row.ref_code),
  ]);

  const resolvedNom = noms.get(key);
  const nom = resolvedNom ?? row.ref_code;
  const cardAssets = assets.get(key);
  const parents = resolveParents(row.category, row.ref_code, resolvedNom, detail);
  const rarity = row.rarity;

  return {
    id: row.id,
    category: row.category,
    categoryLabel: CATEGORY_LABELS[row.category],
    refCode: row.ref_code,
    nom,
    rarity,
    rarityLabel: rarity === null ? null : RARITY_LABELS[rarity],
    score: row.score,
    blasonUrl: cardAssets?.blasonUrl ?? null,
    blasonCredit: cardAssets?.blasonCredit ?? null,
    ownerPseudo: visibleOwnerPseudo(row.owner_pseudo, row.owner_name, row.profile_public),
    region: parents.region,
    departement: parents.departement,
    detail: {
      population: detail.population,
      nbCommunes: detail.nbCommunes,
      codeDepartement: detail.codeDepartement,
      nomDepartement: detail.nomDepartement,
      codeRegion: detail.codeRegion,
      nomRegion: detail.nomRegion,
      description: detail.description ?? null,
      edition: detail.edition ?? null,
      imageUrl: detail.imageUrl ?? null,
      imageCredit: detail.imageCredit ?? null,
    },
  };
}

/** Surcharge route : base racine résolue par le service, sans `db` importé par la route. */
export function loadSharedCard(id: string): Promise<SharedCardView | null>;
export function loadSharedCard(exec: Executor, id: string): Promise<SharedCardView | null>;
export async function loadSharedCard(
  execOrId: Executor | string,
  id?: string,
): Promise<SharedCardView | null> {
  if (typeof execOrId === 'string') {
    return loadSharedCardWith(db, execOrId);
  }
  if (id === undefined) return null;
  return loadSharedCardWith(execOrId, id);
}
