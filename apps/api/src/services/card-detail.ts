import type { BadgeKey, CardCategory, PalmaresPeriodKind } from '@hexamap/db';
import { badgePeriodLabel } from '@hexamap/shared';
import type { Executor } from './draw';

/** Une commune où une rue est présente, avec ses parents administratifs. */
interface RueCommune {
  codeInsee: string;
  nom: string;
  codeDepartement: string;
  nomDepartement: string;
  codeRegion: string;
  nomRegion: string;
}

/** Fiche détaillée d'une carte : tout ce que la page de détail affiche en plus de la carte. */
export interface CardDetail {
  population: number | null;
  nbCommunes: number | null;
  latitude: number | null;
  longitude: number | null;
  codeDepartement: string | null;
  nomDepartement: string | null;
  codeRegion: string | null;
  nomRegion: string | null;
  /** Échantillon borné des communes d'une rue ; `null` pour les autres catégories. */
  communes: RueCommune[] | null;
  /*
   * Champs propres au monument (`§4.27`), optionnels pour que la fiche d'une
   * carte géographique garde exactement sa forme historique.
   */
  description?: string | null;
  edition?: string | null;
  imageUrl?: string | null;
  imageCredit?: string | null;
}

export const EMPTY_CARD_DETAIL: CardDetail = {
  population: null,
  nbCommunes: null,
  latitude: null,
  longitude: null,
  codeDepartement: null,
  nomDepartement: null,
  codeRegion: null,
  nomRegion: null,
  communes: null,
};

/** Nombre maximal de communes rendues pour une fiche de rue. */
const RUE_COMMUNES_SAMPLE = 6;

/**
 * Résout la fiche d'une carte depuis son référentiel. Ne lève jamais : une
 * référence absente rend une fiche vide (les colonnes sont nullables côté API).
 */
export async function resolveCardDetail(
  exec: Executor,
  category: CardCategory,
  refCode: string,
): Promise<CardDetail> {
  try {
    switch (category) {
      case 'REGION':
        // Une région n'a aucun parent géographique.
        return { ...EMPTY_CARD_DETAIL };
      case 'DEPARTEMENT': {
        const row = await exec
          .selectFrom('ref_departements')
          .select(['code', 'nom', 'population', 'code_region'])
          .where('code', '=', refCode)
          .executeTakeFirst();
        if (!row) {
          return { ...EMPTY_CARD_DETAIL };
        }
        const region = await exec
          .selectFrom('ref_regions')
          .select(['nom'])
          .where('code', '=', row.code_region)
          .executeTakeFirst();
        return {
          ...EMPTY_CARD_DETAIL,
          population: row.population,
          codeDepartement: row.code,
          nomDepartement: row.nom,
          codeRegion: row.code_region,
          nomRegion: region?.nom ?? null,
        };
      }
      case 'COMMUNE': {
        const row = await exec
          .selectFrom('ref_communes')
          .select(['population', 'latitude', 'longitude', 'code_departement', 'code_region'])
          .where('code_insee', '=', refCode)
          .executeTakeFirst();
        if (!row) {
          return { ...EMPTY_CARD_DETAIL };
        }
        const [departement, region] = await Promise.all([
          exec
            .selectFrom('ref_departements')
            .select(['nom'])
            .where('code', '=', row.code_departement)
            .executeTakeFirst(),
          exec
            .selectFrom('ref_regions')
            .select(['nom'])
            .where('code', '=', row.code_region)
            .executeTakeFirst(),
        ]);
        return {
          ...EMPTY_CARD_DETAIL,
          population: row.population,
          latitude: row.latitude,
          longitude: row.longitude,
          codeDepartement: row.code_departement,
          nomDepartement: departement?.nom ?? null,
          codeRegion: row.code_region,
          nomRegion: region?.nom ?? null,
        };
      }
      case 'RUE': {
        const row = await exec
          .selectFrom('ref_odonymes')
          .select(['nb_communes'])
          .where('id', '=', refCode)
          .executeTakeFirst();
        if (!row) {
          return { ...EMPTY_CARD_DETAIL };
        }
        const rows = await exec
          .selectFrom('commune_odonymes')
          .innerJoin('ref_communes', 'ref_communes.code_insee', 'commune_odonymes.code_insee')
          .innerJoin('ref_departements', 'ref_departements.code', 'ref_communes.code_departement')
          .innerJoin('ref_regions', 'ref_regions.code', 'ref_communes.code_region')
          .select([
            'ref_communes.code_insee as code_insee',
            'ref_communes.nom as nom',
            'ref_departements.code as code_departement',
            'ref_departements.nom as nom_departement',
            'ref_regions.code as code_region',
            'ref_regions.nom as nom_region',
          ])
          .where('commune_odonymes.odonyme_id', '=', refCode)
          .orderBy('ref_communes.code_insee', 'asc')
          .limit(RUE_COMMUNES_SAMPLE)
          .execute();
        const communes: RueCommune[] = rows.map((commune) => ({
          codeInsee: commune.code_insee,
          nom: commune.nom,
          codeDepartement: commune.code_departement,
          nomDepartement: commune.nom_departement,
          codeRegion: commune.code_region,
          nomRegion: commune.nom_region,
        }));
        return { ...EMPTY_CARD_DETAIL, nbCommunes: row.nb_communes, communes };
      }
      case 'MONUMENT': {
        const row = await exec
          .selectFrom('ref_monuments')
          .select([
            'code_departement',
            'code_region',
            'description',
            'edition',
            'image_url',
            'image_credit',
          ])
          .where('code', '=', refCode)
          .executeTakeFirst();
        if (!row) {
          return { ...EMPTY_CARD_DETAIL };
        }
        const [departement, region] = await Promise.all([
          exec
            .selectFrom('ref_departements')
            .select(['nom'])
            .where('code', '=', row.code_departement)
            .executeTakeFirst(),
          exec
            .selectFrom('ref_regions')
            .select(['nom'])
            .where('code', '=', row.code_region)
            .executeTakeFirst(),
        ]);
        return {
          ...EMPTY_CARD_DETAIL,
          codeDepartement: row.code_departement,
          nomDepartement: departement?.nom ?? null,
          codeRegion: row.code_region,
          nomRegion: region?.nom ?? null,
          description: row.description,
          edition: row.edition,
          imageUrl: row.image_url,
          imageCredit: row.image_credit,
        };
      }
    }
  } catch {
    return { ...EMPTY_CARD_DETAIL };
  }
}

/** Le badge de concours porté par une carte gagnante du jour, pour le Cartel. */
export interface CardBadge {
  key: BadgeKey;
  periodKind: PalmaresPeriodKind;
  periodLabel: string;
  label: string;
}

/** Prestige d'un métal : plus petit = plus prestigieux. */
const BADGE_RANK: Record<BadgeKey, number> = { OR: 0, ARGENT: 1, BRONZE: 2 };

/**
 * Lit, pour une page de cartes, le badge que chacune expose, en **une seule**
 * requête. Une carte peut porter plusieurs trophées (plusieurs périodes) : on
 * n'en rend qu'un, le plus prestigieux — `OR`, puis `ARGENT`, puis `BRONZE` —,
 * et à métal égal le plus récent (`earned_at desc`).
 *
 * `source_card_id` est en `on delete set null`, donc un badge survit à la
 * disparition de la carte ; une carte disparue n'apparaît simplement plus ici.
 */
export async function loadCardBadges(
  exec: Executor,
  cardIds: readonly string[],
): Promise<Map<string, CardBadge>> {
  const ids = [...new Set(cardIds)];
  const badges = new Map<string, CardBadge>();
  if (ids.length === 0) {
    return badges;
  }

  const rows = await exec
    .selectFrom('user_badges')
    .select(['source_card_id', 'badge_key', 'period_kind', 'period_label'])
    .where('source_card_id', 'in', ids)
    .orderBy('earned_at', 'desc')
    .execute();

  for (const row of rows) {
    if (row.source_card_id === null) {
      continue;
    }
    const previous = badges.get(row.source_card_id);
    // Le parcours est du plus récent au plus ancien : le premier métal vu est le
    // plus récent de ce métal, et un métal moins prestigieux ne remplace jamais.
    if (previous !== undefined && BADGE_RANK[previous.key] <= BADGE_RANK[row.badge_key]) {
      continue;
    }
    badges.set(row.source_card_id, {
      key: row.badge_key,
      periodKind: row.period_kind,
      periodLabel: row.period_label,
      label: badgePeriodLabel(row.period_kind, row.period_label),
    });
  }

  return badges;
}

/**
 * Tous les badges d'une carte, en **une seule** requête, déjà triés : métal
 * décroissant (`OR`, puis `ARGENT`, puis `BRONZE`), et à métal égal le plus
 * récent (`earned_at desc`). Le premier élément est donc celui que `badge`
 * expose déjà ; le Cartel lit la liste entière.
 */
export async function loadCardBadgeList(exec: Executor, cardId: string): Promise<CardBadge[]> {
  const rows = await exec
    .selectFrom('user_badges')
    .select(['badge_key', 'period_kind', 'period_label', 'earned_at'])
    .where('source_card_id', '=', cardId)
    .execute();

  return rows
    .sort((a, b) => {
      const byPrestige = BADGE_RANK[a.badge_key] - BADGE_RANK[b.badge_key];
      if (byPrestige !== 0) {
        return byPrestige;
      }
      return b.earned_at.getTime() - a.earned_at.getTime();
    })
    .map((row) => ({
      key: row.badge_key,
      periodKind: row.period_kind,
      periodLabel: row.period_label,
      label: badgePeriodLabel(row.period_kind, row.period_label),
    }));
}

/** Le badge d'une seule carte ; le premier de la liste, sans tri divergent. */
export async function loadCardBadge(exec: Executor, cardId: string): Promise<CardBadge | null> {
  return (await loadCardBadgeList(exec, cardId))[0] ?? null;
}
