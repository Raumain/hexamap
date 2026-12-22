import { type Database, sql } from '@hexamap/db';
import {
  ATLAS_VIEWBOX,
  type AtlasDepartementDetail,
  type AtlasShare,
  type AtlasSummary,
  type AtlasSummaryDepartement,
  type AtlasSummaryRegion,
} from '@hexamap/shared';
import type { Kysely } from 'kysely';
import { db } from '../db';

/**
 * Agrégats de l'atlas.
 *
 * Chaque fonction émet **une seule** instruction : deux CTE pour le résumé, un
 * `json_build_object` pour la charge. Le `viewBox` de tête du résumé reste
 * `ATLAS_VIEWBOX`, tandis que celui du détail et celui de chaque entité viennent
 * du groupe lu en base ; chaque CTE qui lit `user_cards` porte son filtre
 * `user_id` — sans lui, un voisin lirait les cartes d'autrui.
 */

type SummaryPayload = {
  regions: AtlasSummaryRegion[];
  departements: AtlasSummaryDepartement[];
};

type DepartementPayload = AtlasDepartementDetail;

type SharePayload = AtlasShare;

export async function loadAtlasSummary(
  database: Kysely<Database>,
  userId: string,
): Promise<AtlasSummary> {
  const result = await database
    .selectNoFrom([
      sql<SummaryPayload>`(
        with region_owned as (
          select c.code_region as code, count(distinct uc.ref_code)::int as communes_owned
          from user_cards uc
          join ref_communes c on c.code_insee = uc.ref_code
          where uc.user_id = ${userId} and uc.category = 'COMMUNE'
          group by c.code_region
        ),
        region_totals as (
          select code_region as code, count(*)::int as communes_total
          from ref_communes
          group by code_region
        ),
        region_cards as (
          select distinct ref_code as code
          from user_cards
          where user_id = ${userId} and category = 'REGION'
        ),
        departement_owned as (
          select c.code_departement as code, count(distinct uc.ref_code)::int as communes_owned
          from user_cards uc
          join ref_communes c on c.code_insee = uc.ref_code
          where uc.user_id = ${userId} and uc.category = 'COMMUNE'
          group by c.code_departement
        ),
        departement_totals as (
          select code_departement as code, count(*)::int as communes_total
          from ref_communes
          group by code_departement
        ),
        departement_cards as (
          select distinct ref_code as code
          from user_cards
          where user_id = ${userId} and category = 'DEPARTEMENT'
        )
        select json_build_object(
          'regions', coalesce((
            select json_agg(json_build_object(
              'code', r.code,
              'nom', r.nom,
              'pathD', r.path_d,
              'viewBox', r.view_box,
              'hasRegionCard', rc.code is not null,
              'communesOwned', coalesce(ro.communes_owned, 0),
              'communesTotal', coalesce(rt.communes_total, 0)
            ) order by r.code)
            from ref_regions r
            left join region_owned ro on ro.code = r.code
            left join region_totals rt on rt.code = r.code
            left join region_cards rc on rc.code = r.code
          ), '[]'::json),
          'departements', coalesce((
            select json_agg(json_build_object(
              'code', d.code,
              'nom', d.nom,
              'codeRegion', d.code_region,
              'pathD', d.path_d,
              'viewBox', d.view_box,
              'hasDepartementCard', dc.code is not null,
              'communesOwned', coalesce(dop.communes_owned, 0),
              'communesTotal', coalesce(dt.communes_total, 0)
            ) order by d.code)
            from ref_departements d
            left join departement_owned dop on dop.code = d.code
            left join departement_totals dt on dt.code = d.code
            left join departement_cards dc on dc.code = d.code
          ), '[]'::json)
        )
      )`.as('payload'),
    ])
    .executeTakeFirstOrThrow();
  return {
    viewBox: ATLAS_VIEWBOX,
    regions: result.payload.regions,
    departements: result.payload.departements,
  };
}

export async function loadAtlasDepartement(
  database: Kysely<Database>,
  code: string,
  userId: string,
): Promise<AtlasDepartementDetail | null> {
  const result = await database
    .selectNoFrom([
      sql<DepartementPayload | null>`(
        with owned as (
          select ref_code as code_insee, count(*)::int as owned_cards
          from user_cards
          where user_id = ${userId} and category = 'COMMUNE'
          group by ref_code
        )
        select json_build_object(
          'code', d.code,
          'viewBox', d.view_box,
          'nom', d.nom,
          'communesOwned', (
            select count(*)::int
            from owned o
            join ref_communes c on c.code_insee = o.code_insee
            where c.code_departement = d.code
          ),
          'communesTotal', (
            select count(*)::int
            from ref_communes c
            where c.code_departement = d.code
          ),
          'communes', coalesce((
            select json_agg(json_build_object(
              'codeInsee', c.code_insee,
              'nom', c.nom,
              'pathD', c.path_d,
              'viewBox', c.view_box,
              'ownedCards', coalesce(o.owned_cards, 0),
              'hasCommuneCard', coalesce(o.owned_cards, 0) > 0
            ) order by c.nom, c.code_insee)
            from ref_communes c
            left join owned o on o.code_insee = c.code_insee
            where c.code_departement = d.code
          ), '[]'::json)
        ) as payload
        from ref_departements d
        where d.code = ${code} and d.path_d is not null
      )`.as('payload'),
    ])
    .executeTakeFirst();

  if (!result) return null;

  const payload = result.payload;
  // La sous-requête rend une ligne nulle quand le code est inconnu ou hors carte.
  if (!payload) return null;

  return payload;
}

/**
 * Le partage de L'Atlas : le pseudo et les compteurs, en **une seule** instruction.
 *
 * `owned` compte les `ref_code` distincts sans joindre le référentiel — une carte
 * hors référentiel reste une carte possédée. Les agrégats par région, eux, passent
 * par les jointures (`ref_departements`, `ref_communes`), comme `loadAtlasSummary`.
 */
export async function loadAtlasShare(
  database: Kysely<Database>,
  userId: string,
): Promise<AtlasShare> {
  const result = await database
    .selectNoFrom([
      sql<SharePayload>`(
        with owned as (
          select
            (count(distinct ref_code) filter (where category = 'REGION'))::int as region,
            (count(distinct ref_code) filter (where category = 'DEPARTEMENT'))::int as departement,
            (count(distinct ref_code) filter (where category = 'COMMUNE'))::int as commune,
            (count(distinct ref_code) filter (where category = 'RUE'))::int as rue
          from user_cards
          where user_id = ${userId}
        ),
        region_cards as (
          select distinct ref_code as code
          from user_cards
          where user_id = ${userId} and category = 'REGION'
        ),
        departement_owned as (
          select d.code_region as code, count(distinct uc.ref_code)::int as owned_count
          from user_cards uc
          join ref_departements d on d.code = uc.ref_code
          where uc.user_id = ${userId} and uc.category = 'DEPARTEMENT'
          group by d.code_region
        ),
        departement_totals as (
          select code_region as code, count(*)::int as total_count
          from ref_departements
          group by code_region
        ),
        commune_owned as (
          select c.code_region as code, count(distinct uc.ref_code)::int as owned_count
          from user_cards uc
          join ref_communes c on c.code_insee = uc.ref_code
          where uc.user_id = ${userId} and uc.category = 'COMMUNE'
          group by c.code_region
        ),
        commune_totals as (
          select code_region as code, count(*)::int as total_count
          from ref_communes
          group by code_region
        )
        select json_build_object(
          'pseudo', (select u.pseudo from "user" u where u.id = ${userId}),
          'counts', json_build_object(
            'region', json_build_object(
              'owned', (select region from owned),
              'total', (select count(*)::int from ref_regions)
            ),
            'departement', json_build_object(
              'owned', (select departement from owned),
              'total', (select count(*)::int from ref_departements)
            ),
            'commune', json_build_object(
              'owned', (select commune from owned),
              'total', (select count(*)::int from ref_communes)
            ),
            'rue', json_build_object(
              'owned', (select rue from owned),
              'total', (select count(*)::int from ref_odonymes)
            )
          ),
          'regions', coalesce((
            select json_agg(json_build_object(
              'code', r.code,
              'nom', r.nom,
              'hasRegionCard', rc.code is not null,
              'departementsOwned', coalesce(dop.owned_count, 0),
              'departementsTotal', coalesce(dt.total_count, 0),
              'communesOwned', coalesce(cop.owned_count, 0),
              'communesTotal', coalesce(ct.total_count, 0)
            ) order by r.code)
            from ref_regions r
            left join region_cards rc on rc.code = r.code
            left join departement_owned dop on dop.code = r.code
            left join departement_totals dt on dt.code = r.code
            left join commune_owned cop on cop.code = r.code
            left join commune_totals ct on ct.code = r.code
          ), '[]'::json)
        )
      )`.as('payload'),
    ])
    .executeTakeFirstOrThrow();

  return result.payload;
}

/** Résumé de l'atlas pour les routes, lu sur la base racine. */
export async function getAtlasSummary(userId: string): Promise<AtlasSummary> {
  return loadAtlasSummary(db, userId);
}

/** Détail d'un département pour les routes, lu sur la base racine. */
export async function getAtlasDepartement(
  code: string,
  userId: string,
): Promise<AtlasDepartementDetail | null> {
  return loadAtlasDepartement(db, code, userId);
}

/** Partage de l'atlas pour les routes, lu sur la base racine. */
export async function getAtlasShare(userId: string): Promise<AtlasShare> {
  return loadAtlasShare(db, userId);
}
