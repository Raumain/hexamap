import type { CardCategory } from '@hexamap/db';
import { type ChroniqueRefType, parseChroniqueFaits } from '@hexamap/shared';
import { db } from '../db';

/**
 * La chronique d'un lieu, lue dans `ref_chroniques` (§4.16).
 *
 * Extraite de `routes/cards.ts` sans changer un octet de sa sortie : la fiche
 * de carte et le corps prérendu des pages géographiques doivent raconter le
 * même texte, avec le même crédit. Le crédit est une obligation de licence
 * (Wikipédia FR, CC BY-SA 4.0) : il voyage avec le résumé, jamais séparément.
 *
 * Aucune table de joueur n'est lue ici — c'est un référentiel public.
 */

export interface Chronique {
  resume: string;
  faits: { label: string; valeur: string }[];
  sourceTitre: string | null;
  sourceUrl: string;
  licence: string;
}

/**
 * Une carte RUE n'a pas de chronique : la clé polymorphe ne couvre que trois
 * niveaux. Un monument n'en porte pas non plus : sa description vit dans
 * `ref_monuments`.
 */
const CHRONIQUE_REF_TYPE: Record<CardCategory, ChroniqueRefType | null> = {
  REGION: 'REGION',
  DEPARTEMENT: 'DEPARTEMENT',
  COMMUNE: 'COMMUNE',
  RUE: null,
  MONUMENT: null,
};

/** La chronique d'un lieu, ou `null` s'il n'en a pas (ou si sa catégorie n'en porte pas). */
export async function loadChronique(
  category: CardCategory,
  refCode: string,
): Promise<Chronique | null> {
  const refType = CHRONIQUE_REF_TYPE[category];
  if (refType === null) return null;

  const row = await db
    .selectFrom('ref_chroniques')
    .select(['resume', 'faits', 'source_titre', 'source_url', 'licence'])
    .where('ref_type', '=', refType)
    .where('ref_code', '=', refCode)
    .executeTakeFirst();

  if (!row) return null;

  return {
    resume: row.resume,
    faits: parseChroniqueFaits(row.faits),
    sourceTitre: row.source_titre,
    sourceUrl: row.source_url,
    licence: row.licence,
  };
}
