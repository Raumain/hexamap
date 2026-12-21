import type {
  AtlasCommune,
  AtlasDepartementDetail,
  AtlasSummary,
  AtlasSummaryDepartement,
  AtlasSummaryRegion,
} from '@hexamap/shared';
import { ATLAS_ROOM, departementSummary, nationalSummary, regionSummary } from '../content/atlas';
import type { AtlasSearch } from './atlas';
import { viewBoxToBox } from './atlas-gesture';
import { FRANCE_VIEWBOX } from './france-outline';

export interface OpenDepartement {
  code: string;
  nom: string;
}

export interface OpenRegion {
  code: string;
  nom: string;
}

/**
 * Les trois niveaux de la descente, empilés : une entrée par pas franchi, la
 * dernière fait foi. Remonter dépile d'exactement un niveau, ce qui rend le
 * retour vrai depuis n'importe quelle profondeur.
 *
 * `box` mémorise le cadre **recadré** de l'entité ouverte : c'est lui que la
 * remontée restaure, sans avoir à recalculer une boîte dans un SVG qui ne
 * contient plus l'entité.
 */
export type AtlasLevel =
  | { kind: 'national' }
  | { kind: 'region'; code: string; nom: string; box: string }
  | { kind: 'departement'; code: string; nom: string; box: string };

/** Un niveau réduit à ce qui décide de son cadre : son type et son code. */
export type AtlasTarget =
  | { kind: 'national' }
  | { kind: 'region'; code: string }
  | { kind: 'departement'; code: string };

export type MapEntityKind = 'region' | 'departement' | 'commune';

export interface MapEntity {
  key: string;
  kind: MapEntityKind;
  code: string;
  name: string;
  pathD: string;
  viewBox: string;
  coverage: number;
  possessed: boolean;
}

/** Le cadre de la carte principale, ou celui d'un encart d'outre-mer. */
export type MapFrame = 'metropole' | 'groupe';

export interface OverseasGroup {
  viewBox: string;
  entities: readonly MapEntity[];
  title: string;
}

/**
 * Le contour de l'entité **ouverte**, tracé au-dessus de ses enfants : entrer
 * dans une région cadre ses départements, entrer dans un département cadre ses
 * communes. Aucun `data-entity-code` : la parité entre les lignes de la table
 * et les tracés cliquables reste vraie.
 */
export interface MapOutline {
  pathD: string;
  kind: 'region' | 'departement';
  code: string;
}

/**
 * L'état transitoire d'un recadrage. `from` est aussi le `viewBox` **rendu par
 * React** pendant l'animation : la prop ne bouge donc pas, et un re-rendu (le
 * détail du département qui arrive) ne réécrit pas l'attribut en cours de route.
 */
export interface AtlasTransition {
  from: string;
  to: string;
  ghosts: MapEntity[];
  ghostOutline: MapOutline | null;
  /**
   * Jeton de génération, posé dès `applyViewBox` : une frame tardive d'une
   * animation précédente ne peut pas annuler la transition qui vient de naître.
   */
  run: number;
}

/** Durée du recadrage : assez long pour lire le mouvement, assez court pour rester un geste. */
export const ATLAS_ZOOM_MS = 480;

/** Fenêtre d'un double appui : deux appuis plus espacés sont deux appuis simples. */
export const DOUBLE_TAP_MS = 320;
/** Écart maximal entre les deux appuis d'un double appui, en pixels écran. */
export const DOUBLE_TAP_DISTANCE = 30;
/**
 * Report du clic tactile sur une entité. Il dépasse volontairement la fenêtre de
 * double appui : un second appui arrivé jusqu'à 320 ms doit encore pouvoir annuler
 * le report et zoomer, sans que l'entité se soit ouverte entre-temps.
 */
export const TOUCH_TAP_DEFER_MS = DOUBLE_TAP_MS + 20;

/** Marge du recadrage, en fraction du plus grand côté de la boîte cliquée. */
const FOCUS_PADDING = 0.12;

function roundHundredth(value: number): number {
  return Math.round(value * 100) / 100;
}

export function parseViewBox(value: string): [number, number, number, number] | null {
  const box = viewBoxToBox(value);
  return box === null ? null : [box.x, box.y, box.w, box.h];
}

/**
 * Interpolation d'un cadre : le **centre** à vitesse constante, la **taille** en
 * logarithme. Une interpolation linéaire des côtés donne une vitesse perçue qui
 * accélère puis ralentit ; ici le plan se resserre régulièrement, comme un
 * objectif qu'on tourne.
 */
export function interpolateViewBox(
  from: readonly [number, number, number, number],
  to: readonly [number, number, number, number],
  t: number,
): string {
  const [fromX, fromY, fromWidth, fromHeight] = from;
  const [toX, toY, toWidth, toHeight] = to;
  const centerX = fromX + fromWidth / 2 + (toX + toWidth / 2 - (fromX + fromWidth / 2)) * t;
  const centerY = fromY + fromHeight / 2 + (toY + toHeight / 2 - (fromY + fromHeight / 2)) * t;
  const width = fromWidth * (toWidth / fromWidth) ** t;
  const height = fromHeight * (toHeight / fromHeight) ** t;
  return `${roundHundredth(centerX - width / 2)} ${roundHundredth(centerY - height / 2)} ${roundHundredth(width)} ${roundHundredth(height)}`;
}

/**
 * Le cadre d'une entité, lu sur le tracé réellement rendu : c'est ce qui fait
 * voir ses enfants en grand, la géométrie n'étant jamais recalculée.
 */
function focusBoxFromSvg(
  svg: SVGSVGElement | null,
  kind: 'region' | 'departement',
  code: string,
): string | null {
  if (svg === null) return null;

  const target = Array.from(
    svg.querySelectorAll<SVGPathElement>('path[data-entity-kind][data-entity-code]'),
  ).find(
    (path) =>
      path.getAttribute('data-entity-kind') === kind &&
      path.getAttribute('data-entity-code') === code,
  );
  if (target === undefined) return null;

  try {
    const box = target.getBBox();
    if (box.width <= 0 || box.height <= 0) return null;
    // Un cadre **carré** et centré : le viewport est carré (`aspect-square`) et
    // le `viewBox` national aussi, donc `preserveAspectRatio` ne letterboxe plus
    // et l'échelle perçue, `S / max(width, height)`, reste monotone pendant le vol.
    const side = Math.max(box.width, box.height) * (1 + 2 * FOCUS_PADDING);
    const centerX = box.x + box.width / 2;
    const centerY = box.y + box.height / 2;
    return [
      roundHundredth(centerX - side / 2),
      roundHundredth(centerY - side / 2),
      roundHundredth(side),
      roundHundredth(side),
    ].join(' ');
  } catch {
    // Un moteur sans rendu (ou un tracé détaché) : pas de recadrage, le cadre
    // du groupe fera l'affaire.
    return null;
  }
}

/** Le `viewBox` du **groupe** d'un niveau — jamais le cadre recadré. */
export function frameViewBoxFor(level: AtlasTarget, summary: AtlasSummary): string {
  if (level.kind === 'region') {
    return summary.regions.find((region) => region.code === level.code)?.viewBox ?? summary.viewBox;
  }
  if (level.kind === 'departement') {
    return (
      summary.departements.find((departement) => departement.code === level.code)?.viewBox ??
      summary.viewBox
    );
  }
  return summary.viewBox;
}

/**
 * Le cadre cible d'une entité : recadré sur son tracé en métropole, celui du
 * groupe hors métropole. Un DROM est projeté dans le repère de son groupe ; le
 * recadrer davantage déplacerait ses communes hors de la fenêtre.
 */
export function focusViewBoxFor(
  target: AtlasTarget,
  summary: AtlasSummary,
  svg: SVGSVGElement | null,
): string {
  const frame = frameViewBoxFor(target, summary);
  if (frame !== summary.viewBox) return frame;
  if (target.kind === 'national') return frame;
  return focusBoxFromSvg(svg, target.kind, target.code) ?? frame;
}

/** Le cadre sur lequel un niveau se pose : son cadre mémorisé, ou la France. */
export function targetBoxFor(level: AtlasLevel, summary: AtlasSummary): string {
  return level.kind === 'national' ? summary.viewBox : level.box;
}

/** L'adresse qui décrit un niveau : c'est elle qu'on écrit en remontant. */
export function searchForLevel(level: AtlasTarget): AtlasSearch {
  if (level.kind === 'region') return { region: level.code };
  if (level.kind === 'departement') return { departement: level.code };
  return {};
}

/** Les entités du niveau courant, immédiatement — jamais après l'animation. */
export function entitiesFor(
  level: AtlasLevel,
  summary: AtlasSummary,
  detail: AtlasDepartementDetail | undefined,
): MapEntity[] {
  if (level.kind === 'region') {
    return departementMapEntities(
      summary.departements.filter((departement) => departement.codeRegion === level.code),
    );
  }
  if (level.kind === 'departement') {
    if (detail === undefined || detail.code !== level.code) return [];
    return communeMapEntities(detail.communes, detail.viewBox);
  }
  return splitByFrame(nationalMapEntities(summary), summary.viewBox).metropole;
}

/** Un code d'adresse profonde : une chaîne non vide, ignorée si inconnue plus tard. */
export function readCodeParam(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Le département qu'un code INSEE nomme, quand sa forme le permet : les deux
 * premiers caractères, `2A`/`2B` compris. Un code hors de cette forme ne déduit
 * rien — le département fourni par l'adresse, lui, fait foi.
 */
export function departementFromCommune(commune: string | undefined): string | undefined {
  if (commune === undefined) return undefined;
  const departement = commune.slice(0, 2);
  return /^(\d{2}|2[AB])$/.test(departement) ? departement : undefined;
}

/** La clé d'un niveau : elle seule décide du focus rendu au titre. */
export function levelKeyOf(level: AtlasLevel): string {
  return level.kind === 'national' ? 'national' : `${level.kind}-${level.code}`;
}

/** Le titre du niveau : le nom de l'entité ouverte, la France au national. */
export function levelTitleOf(level: AtlasLevel): string {
  return level.kind === 'national' ? ATLAS_ROOM.nationalTitle : level.nom;
}

/**
 * Rend le focus au titre de niveau sans déplacer le viewport.
 *
 * `preventScroll` est la voie standard. Safari iOS plus ancien l'ignore et
 * ramène la page au titre : la position de lecture lue avant le focus est alors
 * rétablie dès qu'elle a bougé.
 */
export function focusLevelTitle(element: HTMLElement | null): void {
  if (element === null) return;
  const { scrollX, scrollY } = window;
  element.focus({ preventScroll: true });
  if (window.scrollX !== scrollX || window.scrollY !== scrollY) {
    window.scrollTo(scrollX, scrollY);
  }
}

/** Le libellé du retour : vers la région parente, à défaut vers la France. */
export function backLabelFor(parent: AtlasLevel | undefined): string {
  return parent !== undefined && parent.kind === 'region'
    ? ATLAS_ROOM.backToRegion(parent.nom)
    : ATLAS_ROOM.backToNational;
}

/** Le détail n'est affiché que s'il est bien celui du département ouvert. */
export function shownDetailFor(
  detail: AtlasDepartementDetail | undefined,
  openCode: string | null,
): AtlasDepartementDetail | undefined {
  return detail !== undefined && detail.code === openCode ? detail : undefined;
}

/**
 * La commune sélectionnée **est** le paramètre d'adresse, rien d'autre : elle
 * n'existe que si le département affiché la contient réellement. Aucun état
 * local ne double donc l'URL — un clic, un lien profond et un rechargement
 * produisent la même lecture, et un code INSEE absent du détail ne sélectionne
 * rien, sans effet ni boucle.
 */
export function resolveSelection(
  level: AtlasLevel,
  shownDetail: AtlasDepartementDetail | undefined,
  commune: string | undefined,
): { selectedCommune: string | null; selectedCommuneInfo: AtlasCommune | undefined } {
  if (level.kind !== 'departement' || shownDetail === undefined || commune === undefined) {
    return { selectedCommune: null, selectedCommuneInfo: undefined };
  }
  const info = shownDetail.communes.find((candidate) => candidate.codeInsee === commune);
  return { selectedCommune: info === undefined ? null : commune, selectedCommuneInfo: info };
}

/** La région ouverte, ses départements et le nombre qu'il en possède. */
export function resolveRegion(
  level: AtlasLevel,
  summary: AtlasSummary | undefined,
): {
  region: AtlasSummaryRegion | undefined;
  departements: AtlasSummaryDepartement[];
  owned: number;
} {
  if (level.kind !== 'region' || summary === undefined) {
    return { region: undefined, departements: [], owned: 0 };
  }
  const region = summary.regions.find((candidate) => candidate.code === level.code);
  const departements =
    region === undefined
      ? []
      : summary.departements.filter((departement) => departement.codeRegion === region.code);
  const owned = departements.filter((departement) => departement.hasDepartementCard).length;
  return { region, departements, owned };
}

/** La ligne d'état du niveau : une phrase, jamais laissée vide par erreur. */
export function statusLineFor({
  level,
  summary,
  region,
  regionDepartements,
  regionOwned,
  shownDetail,
  detailPending,
}: {
  level: AtlasLevel;
  summary: AtlasSummary | undefined;
  region: AtlasSummaryRegion | undefined;
  regionDepartements: readonly AtlasSummaryDepartement[];
  regionOwned: number;
  shownDetail: AtlasDepartementDetail | undefined;
  detailPending: boolean;
}): string {
  if (level.kind === 'national') {
    return summary === undefined
      ? ''
      : nationalSummary(summary.regions.length, summary.departements.length);
  }
  if (level.kind === 'region') {
    return region === undefined
      ? ''
      : regionSummary(region.nom, regionDepartements.length, regionOwned);
  }
  if (shownDetail !== undefined) {
    return departementSummary(
      shownDetail.nom,
      shownDetail.communes.length,
      shownDetail.communesOwned,
    );
  }
  return detailPending ? ATLAS_ROOM.loadingDepartement : '';
}

/** Un résumé chargé, mais vide, n'a rien à dessiner : il n'affiche que le vide. */
export function isEmptyAtlas(summary: AtlasSummary | undefined): boolean {
  return summary !== undefined && summary.regions.length === 0 && summary.departements.length === 0;
}

/** Le résumé et le détail, quand ils sont là, sont-ils affichables ? */
export function hasLoadedLevel(summary: AtlasSummary | undefined): summary is AtlasSummary {
  return summary !== undefined && !isEmptyAtlas(summary);
}

/** Le contour et les entités du niveau, calculés ensemble. */
export function mapContentFor(
  level: AtlasLevel,
  summary: AtlasSummary | undefined,
  shownDetail: AtlasDepartementDetail | undefined,
): { outline: MapOutline | null; entities: MapEntity[] } {
  if (summary === undefined) return { outline: null, entities: [] };
  return { outline: outlineOf(level, summary), entities: entitiesFor(level, summary, shownDetail) };
}

/** Les encarts d'outre-mer n'existent qu'au niveau national. */
export function overseasGroupsFor(
  level: AtlasLevel,
  summary: AtlasSummary | undefined,
): OverseasGroup[] {
  if (level.kind !== 'national' || summary === undefined) return [];
  return splitByFrame(nationalMapEntities(summary), summary.viewBox).groups.map(
    ([viewBox, entities]) => ({ viewBox, entities, title: groupTitle(entities) }),
  );
}

/** Le niveau décide du cadre : métropole, ou groupe d'outre-mer. */
export function mapFrameFor(level: AtlasLevel, summary: AtlasSummary | undefined): MapFrame {
  return summary !== undefined && frameViewBoxFor(level, summary) !== summary.viewBox
    ? 'groupe'
    : 'metropole';
}

/** Le cadre rendu pendant le vol, ou celui du niveau, ou la France. */
export function displayedViewBoxFor(
  transition: { from: string } | null,
  viewBoxState: string | null,
  summary: AtlasSummary | undefined,
): string {
  return transition?.from ?? viewBoxState ?? summary?.viewBox ?? FRANCE_VIEWBOX;
}

/**
 * Le cadre de référence des gestes : celui que le niveau affiche — le recadrage
 * de l'entité ouverte, jamais la France entière. C'est lui que « Recentrer la
 * carte » restaure, et lui qui borne le glissement : sortir de ce cadre
 * montrerait des zones que le niveau ne dessine pas.
 */
export function baseViewBoxFor(level: AtlasLevel, summary: AtlasSummary | undefined): string {
  return summary === undefined ? FRANCE_VIEWBOX : targetBoxFor(level, summary);
}

/** Un département ou une région est complet quand toutes ses communes
 *  référencées sont possédées. Un groupe sans commune référencée ne compte pas
 *  comme complet : il n'a rien à couvrir. */
export function completeCount(
  entities: readonly { communesOwned: number; communesTotal: number }[],
): number {
  return entities.filter(
    (entity) => entity.communesTotal > 0 && entity.communesOwned >= entity.communesTotal,
  ).length;
}

function coverageRatio(owned: number, total: number): number {
  return total > 0 ? owned / total : 0;
}

/** Le contour de l'entité ouverte, ou `null` quand elle n'a pas de tracé. */
export function outlineOf(level: AtlasLevel, summary: AtlasSummary): MapOutline | null {
  if (level.kind === 'region') {
    const region = summary.regions.find((candidate) => candidate.code === level.code);
    if (region?.pathD == null) return null;
    return { pathD: region.pathD, kind: 'region', code: region.code };
  }

  if (level.kind === 'departement') {
    const departement = summary.departements.find((candidate) => candidate.code === level.code);
    if (departement?.pathD == null) return null;
    return { pathD: departement.pathD, kind: 'departement', code: departement.code };
  }

  return null;
}

function departementMapEntities(departements: readonly AtlasSummaryDepartement[]): MapEntity[] {
  const entities: MapEntity[] = [];
  for (const departement of departements) {
    if (departement.pathD === null) continue;
    entities.push({
      key: `departement-${departement.code}`,
      kind: 'departement',
      code: departement.code,
      name: departement.nom,
      pathD: departement.pathD,
      // Le cadre de la **ligne**, jamais celui de la carte : c'est ce qui
      // distingue la métropole des encarts d'outre-mer.
      viewBox: departement.viewBox,
      coverage: coverageRatio(departement.communesOwned, departement.communesTotal),
      possessed: departement.hasDepartementCard,
    });
  }
  return entities;
}

export function nationalMapEntities(summary: AtlasSummary): MapEntity[] {
  const entities: MapEntity[] = [];
  for (const region of summary.regions) {
    if (region.pathD === null) continue;
    entities.push({
      key: `region-${region.code}`,
      kind: 'region',
      code: region.code,
      name: region.nom,
      pathD: region.pathD,
      viewBox: region.viewBox,
      coverage: coverageRatio(region.communesOwned, region.communesTotal),
      possessed: region.hasRegionCard,
    });
  }
  entities.push(...departementMapEntities(summary.departements));
  return entities;
}

function communeMapEntities(communes: readonly AtlasCommune[], viewBox: string): MapEntity[] {
  const entities: MapEntity[] = [];
  for (const commune of communes) {
    if (commune.pathD === null) continue;
    entities.push({
      key: `commune-${commune.codeInsee}`,
      kind: 'commune',
      code: commune.codeInsee,
      name: commune.nom,
      pathD: commune.pathD,
      viewBox,
      coverage: 0,
      possessed: commune.hasCommuneCard,
    });
  }
  return entities;
}

/**
 * Découpe les entités nationales : métropole d'un côté, un encart par cadre de groupe.
 *
 * Chaque entité garde le `viewBox` de sa **ligne**, pas celui de la carte : un
 * département d'outre-mer et la région de son groupe partagent le même cadre,
 * donc le découpage se lit dans la réponse et jamais dans une liste de codes.
 */
export function splitByFrame(
  entities: readonly MapEntity[],
  metropoleViewBox: string,
): { metropole: MapEntity[]; groups: [string, MapEntity[]][] } {
  const metropole: MapEntity[] = [];
  const groups = new Map<string, MapEntity[]>();
  for (const entity of entities) {
    if (entity.viewBox === metropoleViewBox) {
      metropole.push(entity);
      continue;
    }
    const list = groups.get(entity.viewBox) ?? [];
    list.push(entity);
    groups.set(entity.viewBox, list);
  }
  return { metropole, groups: [...groups.entries()] };
}

/** Titre d'un encart : les régions du groupe, à défaut ses départements. */
export function groupTitle(entities: readonly MapEntity[]): string {
  const regions = entities.filter((entity) => entity.kind === 'region');
  if (regions.length > 0) return regions.map((entity) => entity.name).join(' · ');
  return entities
    .filter((entity) => entity.kind === 'departement')
    .map((entity) => entity.name)
    .join(' · ');
}

export interface EntityPaint {
  fillClass: string;
  fillOpacity: number;
  strokeClass: string;
  strokeWidth: number;
}

/**
 * Le niveau décide de l'aplat et du filet, la possession de leur intensité.
 *
 * Une entité possédée s'éclaire d'un fond doré clair, une entité manquante reste
 * dans le vert du cabinet ; la région, elle, n'est jamais qu'un contour. Aucune
 * couleur littérale : uniquement les jetons de `styles.css`.
 */
export function basePaint(entity: MapEntity): EntityPaint {
  if (entity.kind === 'region') {
    return {
      fillClass: 'fill-none',
      fillOpacity: 0,
      strokeClass: entity.possessed ? 'stroke-brass' : 'stroke-foil-hi',
      strokeWidth: entity.possessed ? 3.5 : 2,
    };
  }

  if (entity.kind === 'departement') {
    return entity.possessed
      ? {
          fillClass: 'fill-brass-pale',
          fillOpacity: 0.42 + 0.25 * entity.coverage,
          strokeClass: 'stroke-brass',
          strokeWidth: 3,
        }
      : {
          fillClass: 'fill-verdigris',
          fillOpacity: 0.06 + 0.39 * entity.coverage,
          strokeClass: 'stroke-veil-strong',
          strokeWidth: 1.5,
        };
  }

  return entity.possessed
    ? {
        fillClass: 'fill-brass-pale',
        fillOpacity: 0.4,
        strokeClass: 'stroke-verdigris',
        strokeWidth: 2.5,
      }
    : {
        fillClass: 'fill-vellum-2',
        fillOpacity: 0.06,
        strokeClass: 'stroke-veil-strong',
        strokeWidth: 1.25,
      };
}

/**
 * La sélection ne remplace **jamais** le remplissage : la possession doit rester
 * lisible sous l'anneau. Seul le filet change, pour dire « c'est celle-là » —
 * épais et clair, il tranche aussi bien sur le doré d'une commune possédée que
 * sur le vert pâle d'une commune manquante.
 */
export function entityPaint(entity: MapEntity, selected = false): EntityPaint {
  const paint = basePaint(entity);
  if (!selected) return paint;
  return { ...paint, strokeClass: 'stroke-vellum', strokeWidth: 3.5 };
}

/** L'action d'un tracé : ouvrir l'entité de son niveau, ou sélectionner sa commune. */
export function mapEntityHandler(
  entity: MapEntity,
  onOpenDepartement?: (departement: OpenDepartement) => void,
  onOpenRegion?: (region: OpenRegion) => void,
  onSelectCommune?: (code: string) => void,
): (() => void) | undefined {
  if (entity.kind === 'departement') {
    return onOpenDepartement === undefined
      ? undefined
      : () => onOpenDepartement({ code: entity.code, nom: entity.name });
  }
  if (entity.kind === 'region') {
    return onOpenRegion === undefined
      ? undefined
      : () => onOpenRegion({ code: entity.code, nom: entity.name });
  }
  return onSelectCommune === undefined ? undefined : () => onSelectCommune(entity.code);
}

/** La classe du curseur : seules les entités actionnables se signalent. */
export function entityPointerClass(handler: (() => void) | undefined, kind: MapEntityKind): string {
  if (handler === undefined) return '';
  return kind === 'commune'
    ? 'cursor-pointer hover:stroke-vellum'
    : 'cursor-pointer hover:stroke-brass';
}
