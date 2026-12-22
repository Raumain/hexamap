import {
  communeSeoBody,
  departementSeoBody,
  palmaresArchivePath,
  palmaresArchiveSeoBody,
  palmaresArchivesIndexSeoBody,
  palmaresArchiveTitle,
  playerShowcaseMeta,
  playerShowcaseSeoBody,
  playerUnavailableMeta,
  regionSeoBody,
  regionsIndexSeoBody,
  renderSeoBody,
  type SeoBodyModel,
  type SeoPageMeta,
  seoPageForPath,
  shareCardMeta,
  shareCardSeoBody,
  staticSeoBody,
} from '@hexamap/shared';
import type { Chronique } from '../services/chronique';
import type {
  GeoCommuneDetail,
  GeoDepartmentDetail,
  GeoRegionDetail,
  GeoRegionSummary,
} from '../services/geo';
import type { PalmaresArchive } from '../services/palmares-archive';
import type { PlayerProfile } from '../services/profile';
import type { SharedCardView } from '../services/share-card';
import type { SeoCollectionItem } from './seo-html';

/**
 * L'assemblage des modèles et des pages SEO à partir de données déjà chargées.
 *
 * Module **pur** : aucune dépendance d'exécution aux services, à la base, au
 * cache ou à l'environnement — seuls des types de vue de service sont importés —
 * et aucune lecture d'horloge. Le chargeur (`seo-body-loader.ts`) valide l'URL,
 * lit les données et gère cache et invalidation ; ce module se contente de
 * transformer ces données en modèle (`SeoBodyModel`) ou en page rendue
 * (`SeoPageMeta` + fragment HTML).
 */

/** Le corps prérendu des pages fixes, ou `null` si le chemin n'en a pas. */
export function staticSeoBodyHtml(pathname: string): string | null {
  const model = staticSeoBody(pathname);
  return model === null ? null : renderSeoBody(model);
}

/** Total des communes, tous paliers confondus — la source des comptes affichés. */
function totalCommunes(byRarity: ReadonlyArray<{ count: number }>): number {
  return byRarity.reduce((sum, row) => sum + row.count, 0);
}

/** `/regions` : l'index des régions du référentiel. */
export function regionsIndexModel(regions: ReadonlyArray<GeoRegionSummary>): SeoBodyModel {
  return regionsIndexSeoBody(regions.map(({ code, nom }) => ({ code, nom })));
}

/** `/regions/:code` : le modèle à partir du détail et de la chronique chargés. */
export function regionDetailModel(
  detail: GeoRegionDetail,
  chronique: Chronique | null,
): SeoBodyModel {
  return regionSeoBody({
    code: detail.code,
    nom: detail.nom,
    communes: totalCommunes(detail.byRarity),
    departments: detail.departments.map((department) => ({
      code: department.code,
      nom: department.nom,
      communes: department.communes,
    })),
    topCommunes: detail.topCommunes,
    chronique,
    stats: detail.stats,
  });
}

/** `/departements/:code` : le modèle à partir du détail et de la chronique chargés. */
export function departementDetailModel(
  detail: GeoDepartmentDetail,
  chronique: Chronique | null,
): SeoBodyModel {
  return departementSeoBody({
    code: detail.code,
    nom: detail.nom,
    communes: totalCommunes(detail.byRarity),
    region: detail.region,
    topCommunes: detail.topCommunes,
    neighbours: detail.neighbours,
    chronique,
    stats: detail.stats,
  });
}

/** `/communes/:code` : le modèle à partir de la fiche et de la chronique chargées. */
export function communeDetailModel(
  detail: GeoCommuneDetail,
  chronique: Chronique | null,
): SeoBodyModel {
  return communeSeoBody({ ...detail, chronique });
}

/** Une page résolue : son descripteur de `<head>` et son fragment de corps. */
export interface SeoPageContent {
  page: SeoPageMeta;
  bodyHtml: string | null;
}

/** `/players/:id` : la page publique d'une vitrine chargée. */
export function playerShowcasePage(profile: PlayerProfile): SeoPageContent {
  return {
    page: playerShowcaseMeta(profile.displayName, profile.id),
    bodyHtml: renderSeoBody(playerShowcaseSeoBody(profile)),
  };
}

/** La page d'une vitrine privée, inconnue ou mal formée : `noindex`, sans corps. */
export function unavailablePlayerPage(): SeoPageContent {
  return { page: playerUnavailableMeta(), bodyHtml: null };
}

const SHARE_SCORE_FORMAT = new Intl.NumberFormat('fr-FR');

/** `/partage/carte/:id` : la page publique d'une carte partagée chargée. */
export function shareCardPage(card: SharedCardView): { page: SeoPageMeta; bodyHtml: string } {
  return {
    page: shareCardMeta({
      cardId: card.id,
      nom: card.nom,
      categoryLabel: card.categoryLabel,
      rarityLabel: card.rarityLabel,
      score: card.score,
      pseudo: card.ownerPseudo,
    }),
    bodyHtml: renderSeoBody(
      shareCardSeoBody({
        nom: card.nom,
        categoryLabel: card.categoryLabel,
        rarityLabel: card.rarityLabel,
        scoreLabel: card.score === null ? null : `${SHARE_SCORE_FORMAT.format(card.score)} pts`,
        pseudo: card.ownerPseudo,
        region: card.region,
        departement: card.departement,
      }),
    ),
  };
}

/** `/archives/palmares` : l'index des semaines closes. */
export function archivesIndexModel(
  weeks: ReadonlyArray<{ label: string; settledAt: Date }>,
): SeoBodyModel {
  return palmaresArchivesIndexSeoBody(
    weeks.map((week) => ({
      label: week.label,
      settledAt: week.settledAt.toISOString(),
    })),
  );
}

/**
 * `/archives/palmares/:label` : la page d'une archive réglée, ou `null` si la
 * table de routage partagée ne connaît pas ce chemin.
 */
export function archiveDetailPage(
  archive: PalmaresArchive,
  pathname: string,
): { page: SeoPageMeta; bodyHtml: string } | null {
  const page = seoPageForPath(pathname);
  if (page === null) return null;
  const bodyHtml = renderSeoBody(
    palmaresArchiveSeoBody({
      kind: archive.kind,
      label: archive.label,
      settledAt: archive.settledAt,
      winners: archive.winners,
    }),
  );
  return { page, bodyHtml };
}

/** Les éléments ordonnés de `/regions` pour l'`ItemList` du JSON-LD. */
export function regionCollectionItems(
  regions: ReadonlyArray<GeoRegionSummary>,
): SeoCollectionItem[] {
  return regions.map(({ code, nom }) => ({ name: nom, path: `/regions/${code}` }));
}

/** Les éléments ordonnés de `/archives/palmares` pour l'`ItemList` du JSON-LD. */
export function archiveCollectionItems(
  weeks: ReadonlyArray<{ label: string; settledAt: Date }>,
): SeoCollectionItem[] {
  return weeks.map((week) => ({
    name: palmaresArchiveTitle(week.label) ?? week.label,
    path: palmaresArchivePath(week.label),
  }));
}
