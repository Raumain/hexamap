import { describe, expect, it } from 'bun:test';
import type {
  AtlasDepartementDetail,
  AtlasSummary,
  AtlasSummaryDepartement,
  AtlasSummaryRegion,
} from '@hexamap/shared';
import { ATLAS_ROOM } from '../../../apps/web/src/content/atlas';
import {
  backLabelFor,
  basePaint,
  baseViewBoxFor,
  completeCount,
  departementFromCommune,
  displayedViewBoxFor,
  entitiesFor,
  entityPaint,
  entityPointerClass,
  focusViewBoxFor,
  frameViewBoxFor,
  groupTitle,
  hasLoadedLevel,
  interpolateViewBox,
  isEmptyAtlas,
  levelKeyOf,
  levelTitleOf,
  mapContentFor,
  mapEntityHandler,
  mapFrameFor,
  nationalMapEntities,
  outlineOf,
  overseasGroupsFor,
  parseViewBox,
  readCodeParam,
  resolveRegion,
  resolveSelection,
  searchForLevel,
  shownDetailFor,
  splitByFrame,
  statusLineFor,
  targetBoxFor,
} from '../../../apps/web/src/lib/atlas-view';

const METROPOLE = '0 0 1000 1000';
const GROUPE = '0 0 200 200';

function region(overrides: Partial<AtlasSummaryRegion> = {}): AtlasSummaryRegion {
  return {
    code: '11',
    nom: 'Île-de-France',
    pathD: 'M0 0L10 10Z',
    viewBox: METROPOLE,
    hasRegionCard: true,
    communesOwned: 2,
    communesTotal: 4,
    ...overrides,
  };
}

function departement(overrides: Partial<AtlasSummaryDepartement> = {}): AtlasSummaryDepartement {
  return {
    code: '75',
    nom: 'Paris',
    codeRegion: '11',
    pathD: 'M0 0L5 5Z',
    viewBox: METROPOLE,
    hasDepartementCard: true,
    communesOwned: 1,
    communesTotal: 1,
    ...overrides,
  };
}

function summary(): AtlasSummary {
  return {
    viewBox: METROPOLE,
    regions: [
      region(),
      region({
        code: '01',
        nom: 'Guadeloupe',
        pathD: 'M1 1L2 2Z',
        viewBox: GROUPE,
        hasRegionCard: false,
        communesOwned: 0,
        communesTotal: 1,
      }),
    ],
    departements: [
      departement(),
      departement({
        code: '92',
        nom: 'Hauts-de-Seine',
        pathD: null,
        hasDepartementCard: false,
        communesOwned: 1,
        communesTotal: 2,
      }),
      departement({
        code: '971',
        nom: 'Guadeloupe',
        codeRegion: '01',
        pathD: 'M1 1L3 3Z',
        viewBox: GROUPE,
        hasDepartementCard: false,
        communesOwned: 0,
        communesTotal: 1,
      }),
    ],
  };
}

function detail(): AtlasDepartementDetail {
  return {
    viewBox: METROPOLE,
    code: '75',
    nom: 'Paris',
    communesOwned: 1,
    communesTotal: 2,
    communes: [
      {
        codeInsee: '75056',
        nom: 'Paris',
        pathD: 'M0 0L5 5Z',
        viewBox: METROPOLE,
        ownedCards: 2,
        hasCommuneCard: true,
      },
      {
        codeInsee: '75101',
        nom: 'Paris 1er',
        pathD: null,
        viewBox: METROPOLE,
        ownedCards: 0,
        hasCommuneCard: false,
      },
    ],
  };
}

const REGION_LEVEL = {
  kind: 'region' as const,
  code: '11',
  nom: 'Île-de-France',
  box: '100 100 400 400',
};
const DEPARTEMENT_LEVEL = {
  kind: 'departement' as const,
  code: '75',
  nom: 'Paris',
  box: '200 200 200 200',
};

describe('D36 — modèle de L’Atlas', () => {
  it('lit les paramètres d’adresse et déduit le département d’une commune', () => {
    expect(readCodeParam('  75 ')).toBe('75');
    expect(readCodeParam('')).toBeUndefined();
    expect(readCodeParam('   ')).toBeUndefined();
    expect(readCodeParam(75)).toBeUndefined();

    expect(departementFromCommune('75056')).toBe('75');
    expect(departementFromCommune('2A004')).toBe('2A');
    expect(departementFromCommune('2B033')).toBe('2B');
    expect(departementFromCommune('97123')).toBe('97');
    expect(departementFromCommune('abc')).toBeUndefined();
    expect(departementFromCommune(undefined)).toBeUndefined();
  });

  it('décrit un niveau : clé, titre, retour et adresse', () => {
    expect(levelKeyOf({ kind: 'national' })).toBe('national');
    expect(levelKeyOf(REGION_LEVEL)).toBe('region-11');
    expect(levelKeyOf(DEPARTEMENT_LEVEL)).toBe('departement-75');

    expect(levelTitleOf({ kind: 'national' })).toBe(ATLAS_ROOM.nationalTitle);
    expect(levelTitleOf(REGION_LEVEL)).toBe('Île-de-France');

    expect(backLabelFor(undefined)).toBe(ATLAS_ROOM.backToNational);
    expect(backLabelFor(REGION_LEVEL)).toBe(ATLAS_ROOM.backToRegion('Île-de-France'));
    expect(backLabelFor(DEPARTEMENT_LEVEL)).toBe(ATLAS_ROOM.backToNational);

    expect(searchForLevel({ kind: 'national' })).toEqual({});
    expect(searchForLevel({ kind: 'region', code: '11' })).toEqual({ region: '11' });
    expect(searchForLevel({ kind: 'departement', code: '75' })).toEqual({ departement: '75' });
  });

  it('ne montre un détail que pour le département réellement ouvert', () => {
    const paris = detail();
    expect(shownDetailFor(paris, '75')).toBe(paris);
    expect(shownDetailFor(paris, '92')).toBeUndefined();
    expect(shownDetailFor(paris, null)).toBeUndefined();
    expect(shownDetailFor(undefined, '75')).toBeUndefined();
  });

  it('résout la sélection de commune uniquement dans le département ouvert', () => {
    const paris = detail();
    expect(resolveSelection(DEPARTEMENT_LEVEL, paris, '75056')).toEqual({
      selectedCommune: '75056',
      selectedCommuneInfo: paris.communes[0],
    });
    expect(resolveSelection(DEPARTEMENT_LEVEL, paris, '99999')).toEqual({
      selectedCommune: null,
      selectedCommuneInfo: undefined,
    });
    expect(resolveSelection(REGION_LEVEL, paris, '75056')).toEqual({
      selectedCommune: null,
      selectedCommuneInfo: undefined,
    });
  });

  it('résout une région, ses départements et le nombre de possédés', () => {
    const resolved = resolveRegion(REGION_LEVEL, summary());
    expect(resolved.region?.nom).toBe('Île-de-France');
    expect(resolved.departements.map((item) => item.code)).toEqual(['75', '92']);
    expect(resolved.owned).toBe(1);

    expect(resolveRegion({ kind: 'national' }, summary())).toEqual({
      region: undefined,
      departements: [],
      owned: 0,
    });
    expect(resolveRegion(REGION_LEVEL, undefined)).toEqual({
      region: undefined,
      departements: [],
      owned: 0,
    });
  });

  it('compose la ligne d’état du niveau sans jamais la laisser vide par erreur', () => {
    const data = summary();
    const paris = detail();
    const regionResolved = resolveRegion(REGION_LEVEL, data);

    expect(
      statusLineFor({
        level: { kind: 'national' },
        summary: data,
        region: undefined,
        regionDepartements: [],
        regionOwned: 0,
        shownDetail: undefined,
        detailPending: false,
      }),
    ).toBe('Niveau national : 2 régions et 3 départements.');

    expect(
      statusLineFor({
        level: REGION_LEVEL,
        summary: data,
        region: regionResolved.region,
        regionDepartements: regionResolved.departements,
        regionOwned: regionResolved.owned,
        shownDetail: undefined,
        detailPending: false,
      }),
    ).toBe('Île-de-France : 2 départements, 1 possédé.');

    expect(
      statusLineFor({
        level: DEPARTEMENT_LEVEL,
        summary: data,
        region: undefined,
        regionDepartements: [],
        regionOwned: 0,
        shownDetail: paris,
        detailPending: false,
      }),
    ).toBe('Département Paris : 2 communes, 1 couverte.');

    expect(
      statusLineFor({
        level: DEPARTEMENT_LEVEL,
        summary: data,
        region: undefined,
        regionDepartements: [],
        regionOwned: 0,
        shownDetail: undefined,
        detailPending: true,
      }),
    ).toBe(ATLAS_ROOM.loadingDepartement);

    expect(
      statusLineFor({
        level: DEPARTEMENT_LEVEL,
        summary: data,
        region: undefined,
        regionDepartements: [],
        regionOwned: 0,
        shownDetail: undefined,
        detailPending: false,
      }),
    ).toBe('');
  });

  it('distingue un résumé vide d’un résumé affichable', () => {
    const empty: AtlasSummary = { viewBox: METROPOLE, regions: [], departements: [] };
    expect(isEmptyAtlas(undefined)).toBe(false);
    expect(isEmptyAtlas(empty)).toBe(true);
    expect(isEmptyAtlas(summary())).toBe(false);

    expect(hasLoadedLevel(undefined)).toBe(false);
    expect(hasLoadedLevel(empty)).toBe(false);
    expect(hasLoadedLevel(summary())).toBe(true);
  });

  it('compte les entités complètes sans compter les groupes sans communes référencées', () => {
    expect(
      completeCount([
        { communesOwned: 10, communesTotal: 10 },
        { communesOwned: 0, communesTotal: 0 },
        { communesOwned: 3, communesTotal: 4 },
      ]),
    ).toBe(1);
    expect(completeCount([])).toBe(0);
  });

  it('calcule le cadre d’un niveau et son repli sans SVG', () => {
    const data = summary();
    expect(frameViewBoxFor({ kind: 'national' }, data)).toBe(METROPOLE);
    expect(frameViewBoxFor({ kind: 'region', code: '01' }, data)).toBe(GROUPE);
    expect(frameViewBoxFor({ kind: 'region', code: 'inconnue' }, data)).toBe(METROPOLE);
    expect(frameViewBoxFor({ kind: 'departement', code: '971' }, data)).toBe(GROUPE);

    expect(focusViewBoxFor({ kind: 'national' }, data, null)).toBe(METROPOLE);
    expect(focusViewBoxFor({ kind: 'region', code: '01' }, data, null)).toBe(GROUPE);
    expect(focusViewBoxFor({ kind: 'region', code: '11' }, data, null)).toBe(METROPOLE);
    expect(focusViewBoxFor({ kind: 'departement', code: '75' }, data, null)).toBe(METROPOLE);

    expect(targetBoxFor({ kind: 'national' }, data)).toBe(METROPOLE);
    expect(targetBoxFor(REGION_LEVEL, data)).toBe(REGION_LEVEL.box);
    expect(baseViewBoxFor({ kind: 'national' }, undefined)).toBe(METROPOLE);
    expect(baseViewBoxFor(REGION_LEVEL, data)).toBe(REGION_LEVEL.box);
  });

  it('choisit le cadre rendu : transition, état local, résumé, France', () => {
    const data = summary();
    expect(displayedViewBoxFor({ from: '1 2 300 300' }, '4 5 600 600', data)).toBe('1 2 300 300');
    expect(displayedViewBoxFor(null, '4 5 600 600', data)).toBe('4 5 600 600');
    expect(displayedViewBoxFor(null, null, data)).toBe(METROPOLE);
    expect(displayedViewBoxFor(null, null, undefined)).toBe(METROPOLE);
  });

  it('découpe les entités nationales entre métropole et groupes d’outre-mer', () => {
    const data = summary();
    const entities = nationalMapEntities(data);
    expect(entities.map((entity) => entity.key)).toEqual([
      'region-11',
      'region-01',
      'departement-75',
      'departement-971',
    ]);

    const split = splitByFrame(entities, data.viewBox);
    expect(split.metropole.map((entity) => entity.key)).toEqual(['region-11', 'departement-75']);
    expect(split.groups).toHaveLength(1);
    const [groupViewBox, groupEntities] = split.groups[0] ?? [];
    expect(groupViewBox).toBe(GROUPE);
    expect(groupTitle(groupEntities ?? [])).toBe('Guadeloupe');
    expect(groupTitle(split.metropole)).toBe('Île-de-France');
  });

  it('résout les entités, le contour et les encarts selon le niveau', () => {
    const data = summary();
    const paris = detail();

    const national = mapContentFor({ kind: 'national' }, data, undefined);
    expect(national.outline).toBeNull();
    expect(national.entities.map((entity) => entity.key)).toEqual(['region-11', 'departement-75']);

    const region = mapContentFor(REGION_LEVEL, data, undefined);
    expect(region.outline).toEqual({ pathD: 'M0 0L10 10Z', kind: 'region', code: '11' });
    expect(region.entities.map((entity) => entity.key)).toEqual(['departement-75']);

    const departementContent = mapContentFor(DEPARTEMENT_LEVEL, data, paris);
    expect(departementContent.outline).toEqual({
      pathD: 'M0 0L5 5Z',
      kind: 'departement',
      code: '75',
    });
    expect(departementContent.entities.map((entity) => entity.key)).toEqual(['commune-75056']);

    // Un détail d'un autre département ne dessine aucune commune.
    expect(entitiesFor(DEPARTEMENT_LEVEL, data, undefined)).toEqual([]);
    expect(
      entitiesFor(DEPARTEMENT_LEVEL, data, { ...paris, code: '92' }).map((entity) => entity.key),
    ).toEqual([]);
    expect(outlineOf({ kind: 'national' }, data)).toBeNull();

    const groups = overseasGroupsFor({ kind: 'national' }, data);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.viewBox).toBe(GROUPE);
    expect(overseasGroupsFor(REGION_LEVEL, data)).toEqual([]);

    expect(mapFrameFor({ ...REGION_LEVEL, code: '01' }, data)).toBe('groupe');
    expect(mapFrameFor(REGION_LEVEL, data)).toBe('metropole');
    expect(mapFrameFor({ kind: 'national' }, undefined)).toBe('metropole');
  });

  it('peint les entités selon leur niveau, leur possession et leur sélection', () => {
    const data = summary();
    const entities = nationalMapEntities(data);
    const regionEnt = entities.find((entity) => entity.key === 'region-11');
    const regionMissing = entities.find((entity) => entity.key === 'region-01');
    const departementEnt = entities.find((entity) => entity.key === 'departement-75');
    const communeEnt = mapContentFor(DEPARTEMENT_LEVEL, data, detail()).entities[0];
    if (
      regionEnt === undefined ||
      regionMissing === undefined ||
      departementEnt === undefined ||
      communeEnt === undefined
    ) {
      throw new Error('Fixture d’atlas incomplète');
    }

    expect(basePaint(regionEnt)).toEqual({
      fillClass: 'fill-none',
      fillOpacity: 0,
      strokeClass: 'stroke-brass',
      strokeWidth: 3.5,
    });
    expect(basePaint(regionMissing).strokeClass).toBe('stroke-foil-hi');
    expect(basePaint(regionMissing).strokeWidth).toBe(2);

    expect(basePaint(departementEnt).fillClass).toBe('fill-brass-pale');
    expect(basePaint(departementEnt).fillOpacity).toBeCloseTo(0.67, 5);
    const departementMissing = basePaint({
      ...departementEnt,
      possessed: false,
      coverage: 0.5,
    });
    expect(departementMissing.fillClass).toBe('fill-verdigris');
    expect(departementMissing.fillOpacity).toBeCloseTo(0.255, 5);
    expect(departementMissing.strokeClass).toBe('stroke-veil-strong');

    expect(basePaint(communeEnt).fillClass).toBe('fill-brass-pale');
    expect(basePaint(communeEnt).strokeClass).toBe('stroke-verdigris');
    const communeMissing = basePaint({ ...communeEnt, possessed: false });
    expect(communeMissing.fillClass).toBe('fill-vellum-2');

    const selected = entityPaint(communeEnt, true);
    expect(selected.fillClass).toBe(basePaint(communeEnt).fillClass);
    expect(selected.fillOpacity).toBe(basePaint(communeEnt).fillOpacity);
    expect(selected.strokeClass).toBe('stroke-vellum');
    expect(selected.strokeWidth).toBe(3.5);
    expect(entityPaint(communeEnt)).toEqual(basePaint(communeEnt));
  });

  it('relie un tracé à la bonne action et ne signale que les entités actionnables', () => {
    const data = summary();
    const entities = nationalMapEntities(data);
    const regionEnt = entities.find((entity) => entity.key === 'region-11');
    const departementEnt = entities.find((entity) => entity.key === 'departement-75');
    const communeEnt = mapContentFor(DEPARTEMENT_LEVEL, data, detail()).entities[0];
    if (regionEnt === undefined || departementEnt === undefined || communeEnt === undefined) {
      throw new Error('Fixture d’atlas incomplète');
    }

    const calls: string[] = [];
    const onOpenRegion = (item: { code: string; nom: string }) => calls.push(`region:${item.code}`);
    const onOpenDepartement = (item: { code: string; nom: string }) =>
      calls.push(`departement:${item.code}`);
    const onSelectCommune = (code: string) => calls.push(`commune:${code}`);

    mapEntityHandler(regionEnt, onOpenDepartement, onOpenRegion, onSelectCommune)?.();
    mapEntityHandler(departementEnt, onOpenDepartement, onOpenRegion, onSelectCommune)?.();
    mapEntityHandler(communeEnt, onOpenDepartement, onOpenRegion, onSelectCommune)?.();
    expect(calls).toEqual(['region:11', 'departement:75', 'commune:75056']);

    expect(mapEntityHandler(regionEnt)).toBeUndefined();
    expect(mapEntityHandler(departementEnt)).toBeUndefined();
    expect(mapEntityHandler(communeEnt)).toBeUndefined();

    expect(entityPointerClass(undefined, 'region')).toBe('');
    expect(entityPointerClass(() => {}, 'commune')).toContain('hover:stroke-vellum');
    expect(entityPointerClass(() => {}, 'departement')).toContain('hover:stroke-brass');
  });

  it('interpole un cadre au centre constant et à taille géométrique', () => {
    expect(parseViewBox('0 0 1000 1000')).toEqual([0, 0, 1000, 1000]);
    expect(parseViewBox('illisible')).toBeNull();

    const from: [number, number, number, number] = [0, 0, 1000, 1000];
    const to: [number, number, number, number] = [500, 500, 100, 100];
    expect(interpolateViewBox(from, to, 0)).toBe('0 0 1000 1000');
    expect(interpolateViewBox(from, to, 1)).toBe('500 500 100 100');

    const mid = parseViewBox(interpolateViewBox(from, to, 0.5));
    expect(mid).not.toBeNull();
    if (mid === null) return;
    expect(mid[0] + mid[2] / 2).toBeCloseTo(525, 2);
    expect(mid[1] + mid[3] / 2).toBeCloseTo(525, 2);
    expect(mid[2]).toBeCloseTo(1000 * Math.sqrt(0.1), 2);
  });
});
