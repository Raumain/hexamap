import type {
  AtlasCommune,
  AtlasDepartementDetail,
  AtlasSummary,
  AtlasSummaryDepartement,
  AtlasSummaryRegion,
} from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate } from '@tanstack/react-router';
import { type ReactNode, type Ref, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AtlasShareButton } from '../components/atlas-share';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import {
  ATLAS_OBJECTIVE,
  ATLAS_ROOM,
  coveragePercent,
  departementSummary,
  nationalSummary,
  regionSummary,
} from '../content/atlas';
import {
  type AtlasSearch,
  atlasDepartementQueryOptions,
  atlasErrorMessage,
  atlasSummaryQueryOptions,
} from '../lib/atlas';
import {
  boxToViewBox,
  clampBox,
  type MapBox,
  minBoxWidth,
  panBox,
  viewBoxToBox,
  zoomBoxAt,
} from '../lib/atlas-gesture';
import { FRANCE_CORSICA_PATH, FRANCE_MAINLAND_PATH, FRANCE_VIEWBOX } from '../lib/france-outline';
import { useSessionState } from '../lib/session';

const retryButtonClass =
  'inline-flex min-h-11 items-center justify-center rounded-[2px] border border-brass/50 px-4 font-mono text-[10px] uppercase tracking-[0.14em] text-brass transition-colors duration-150 hover:border-brass hover:text-brass-pale';

const backButtonClass =
  'inline-flex min-h-11 items-center rounded-[2px] border border-brass/50 px-4 font-mono text-[10px] uppercase tracking-[0.14em] text-brass transition-colors duration-150 hover:border-brass hover:text-brass-pale';

const rowHeadClass = 'break-words py-2 pl-3 pr-2 text-left font-normal';
const cellClass = 'break-words py-2 pr-2';
const numericCellClass =
  'whitespace-nowrap py-2 pr-3 text-right font-mono tabular-nums text-vellum/70';
const headClass = 'py-2 pl-3 pr-2 text-left font-normal text-vellum/60';
const numericHeadClass = 'whitespace-nowrap py-2 pr-3 text-right font-normal text-vellum/60';
const linkClass = 'text-brass underline decoration-brass/40 underline-offset-2';
const entityButtonClass = 'text-left underline decoration-brass/40 underline-offset-2';

interface OpenDepartement {
  code: string;
  nom: string;
}

interface OpenRegion {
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
type AtlasLevel =
  | { kind: 'national' }
  | { kind: 'region'; code: string; nom: string; box: string }
  | { kind: 'departement'; code: string; nom: string; box: string };

/** Un niveau réduit à ce qui décide de son cadre : son type et son code. */
type AtlasTarget =
  | { kind: 'national' }
  | { kind: 'region'; code: string }
  | { kind: 'departement'; code: string };

type MapEntityKind = 'region' | 'departement' | 'commune';

interface MapEntity {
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
type MapFrame = 'metropole' | 'groupe';

/**
 * Le contour de l'entité **ouverte**, tracé au-dessus de ses enfants : entrer
 * dans une région cadre ses départements, entrer dans un département cadre ses
 * communes. Aucun `data-entity-code` : la parité entre les lignes de la table
 * et les tracés cliquables reste vraie.
 */
interface MapOutline {
  pathD: string;
  kind: 'region' | 'departement';
  code: string;
}

/** Durée du recadrage : assez long pour lire le mouvement, assez court pour rester un geste. */
const ATLAS_ZOOM_MS = 480;

/** Fenêtre d'un double appui : deux appuis plus espacés sont deux appuis simples. */
const DOUBLE_TAP_MS = 320;
/** Écart maximal entre les deux appuis d'un double appui, en pixels écran. */
const DOUBLE_TAP_DISTANCE = 30;
/**
 * Report du clic tactile sur une entité. Il dépasse volontairement la fenêtre de
 * double appui : un second appui arrivé jusqu'à 320 ms doit encore pouvoir annuler
 * le report et zoomer, sans que l'entité se soit ouverte entre-temps.
 */
const TOUCH_TAP_DEFER_MS = DOUBLE_TAP_MS + 20;

/** Marge du recadrage, en fraction du plus grand côté de la boîte cliquée. */
const FOCUS_PADDING = 0.12;

/**
 * L'état transitoire d'un recadrage. `from` est aussi le `viewBox` **rendu par
 * React** pendant l'animation : la prop ne bouge donc pas, et un re-rendu (le
 * détail du département qui arrive) ne réécrit pas l'attribut en cours de route.
 */
interface AtlasTransition {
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

function roundHundredth(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseViewBox(value: string): [number, number, number, number] | null {
  const box = viewBoxToBox(value);
  return box === null ? null : [box.x, box.y, box.w, box.h];
}

/**
 * Interpolation d'un cadre : le **centre** à vitesse constante, la **taille** en
 * logarithme. Une interpolation linéaire des côtés donne une vitesse perçue qui
 * accélère puis ralentit ; ici le plan se resserre régulièrement, comme un
 * objectif qu'on tourne.
 */
function interpolateViewBox(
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
function frameViewBoxFor(level: AtlasTarget, summary: AtlasSummary): string {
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
function focusViewBoxFor(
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
function targetBoxFor(level: AtlasLevel, summary: AtlasSummary): string {
  return level.kind === 'national' ? summary.viewBox : level.box;
}

/** L'adresse qui décrit un niveau : c'est elle qu'on écrit en remontant. */
function searchForLevel(level: AtlasTarget): AtlasSearch {
  if (level.kind === 'region') return { region: level.code };
  if (level.kind === 'departement') return { departement: level.code };
  return {};
}

/** Les entités du niveau courant, immédiatement — jamais après l'animation. */
function entitiesFor(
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

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Un code d'adresse profonde : une chaîne non vide, ignorée si inconnue plus tard. */
function readCodeParam(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Le département qu'un code INSEE nomme, quand sa forme le permet : les deux
 * premiers caractères, `2A`/`2B` compris. Un code hors de cette forme ne déduit
 * rien — le département fourni par l'adresse, lui, fait foi.
 */
function departementFromCommune(commune: string | undefined): string | undefined {
  if (commune === undefined) return undefined;
  const departement = commune.slice(0, 2);
  return /^(\d{2}|2[AB])$/.test(departement) ? departement : undefined;
}

export const Route = createFileRoute('/atlas')({
  validateSearch: (search: Record<string, unknown>): AtlasSearch => ({
    region: readCodeParam(search.region),
    departement: readCodeParam(search.departement),
    commune: readCodeParam(search.commune),
  }),
  component: AtlasPage,
});

function AtlasPage() {
  const session = useSessionState();

  if (session.status === 'loading') {
    return <p className="text-sm text-vellum/70">{ATLAS_ROOM.loadingSession}</p>;
  }

  if (session.status === 'unavailable') {
    return <SessionUnavailable onRetry={session.retry} />;
  }

  if (session.status === 'anonymous') {
    return <Navigate to="/login" />;
  }

  return (
    <section>
      <header>
        <p className="salon-eyebrow">{ATLAS_ROOM.eyebrow}</p>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <h1 className="font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
            {ATLAS_ROOM.title}
          </h1>
          <AtlasShareButton />
        </div>
        <div className="brass-rule mt-5 w-24" />
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-vellum/70">
          {ATLAS_ROOM.subtitle}
        </p>
        <ul className="mt-4 space-y-1 text-xs text-vellum/60">
          <li>{ATLAS_ROOM.legendFill}</li>
          <li>{ATLAS_ROOM.legendFillet}</li>
          <li>{ATLAS_ROOM.legendOpen}</li>
          <li>{ATLAS_ROOM.legendContour}</li>
          <li>{ATLAS_ROOM.legendSelection}</li>
          <li>{ATLAS_ROOM.legendGesture}</li>
          <li>{ATLAS_ROOM.overseasLegend}</li>
        </ul>
      </header>

      <AtlasBoard />
    </section>
  );
}

function AtlasBoard() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [history, setHistory] = useState<AtlasLevel[]>([]);
  const [viewBoxState, setViewBoxState] = useState<string | null>(null);
  const [transition, setTransition] = useState<AtlasTransition | null>(null);
  const [mapDisplaced, setMapDisplaced] = useState(false);
  const levelTitleRef = useRef<HTMLHeadingElement>(null);
  const mapSvgRef = useRef<SVGSVGElement | null>(null);
  const zoomRun = useRef(0);
  const gestureRun = useRef(0);
  /**
   * L'action d'un tracé, joignable depuis l'écouteur natif du geste. Le clic
   * tactile est étouffé puis rejoué par cette fonction : elle évite de dépendre du
   * `onClick` React que la capture a interrompu.
   */
  const replayEntityAction = useRef<(kind: string, code: string) => void>(() => {});

  const summaryQuery = useQuery(atlasSummaryQueryOptions());

  const current = history.at(-1);
  const level: AtlasLevel = current ?? { kind: 'national' };
  const levelKey = level.kind === 'national' ? 'national' : `${level.kind}-${level.code}`;
  const parent = history.length > 1 ? history[history.length - 2] : undefined;

  const openCode = level.kind === 'departement' ? level.code : null;
  const detailQuery = useQuery({
    ...atlasDepartementQueryOptions(openCode ?? ''),
    enabled: openCode !== null,
  });

  // Le titre de niveau reprend le focus à chaque descente ou remontée : aucune
  // surface de la carte n'est focusable, donc le clavier ne se perd pas dans le SVG.
  // La référence initialisée au niveau courant saute le tout premier rendu.
  const previousLevel = useRef(levelKey);
  useEffect(() => {
    if (previousLevel.current === levelKey) return;
    previousLevel.current = levelKey;
    levelTitleRef.current?.focus();
  }, [levelKey]);

  const summary = summaryQuery.data;
  const detail = detailQuery.data;

  // L'adresse profonde (`?region=`, `?departement=`, `?commune=`) ouvre son
  // niveau **une seule fois**, après l'arrivée du résumé : la garde couvre aussi
  // les navigations suivantes, car chaque clic réécrit désormais l'adresse. Un
  // re-rendu ou une entrée d'historique ne peut donc rouvrir un niveau ni
  // relancer le recadrage. Un code inconnu du référentiel est simplement ignoré.
  // Le département se déduit du préfixe de la commune quand l'adresse ne le
  // fournit pas ; quand elle le fournit, c'est lui qui fait foi, même incohérent
  // avec ce préfixe.
  const deepLinkApplied = useRef(false);
  useLayoutEffect(() => {
    if (deepLinkApplied.current || summary === undefined) return;
    deepLinkApplied.current = true;
    const svg = mapSvgRef.current;
    const departementCode = search.departement ?? departementFromCommune(search.commune);
    if (departementCode !== undefined) {
      const match = summary.departements.find((candidate) => candidate.code === departementCode);
      if (match !== undefined) {
        const box = focusViewBoxFor({ kind: 'departement', code: match.code }, summary, svg);
        setHistory([{ kind: 'departement', code: match.code, nom: match.nom, box }]);
        setViewBoxState(box);
        return;
      }
    }
    if (search.region !== undefined) {
      const match = summary.regions.find((candidate) => candidate.code === search.region);
      if (match !== undefined) {
        const box = focusViewBoxFor({ kind: 'region', code: match.code }, summary, svg);
        setHistory([{ kind: 'region', code: match.code, nom: match.nom, box }]);
        setViewBoxState(box);
      }
    }
  }, [summary, search.departement, search.region, search.commune]);

  const shownDetail = detail !== undefined && detail.code === openCode ? detail : undefined;

  // La commune sélectionnée **est** le paramètre d'adresse, rien d'autre : elle
  // n'existe que si le département affiché la contient réellement. Aucun état
  // local ne double donc l'URL — un clic, un lien profond et un rechargement
  // produisent la même lecture, et un code INSEE absent du détail ne sélectionne
  // rien, sans effet ni boucle.
  const selectedCommune =
    level.kind === 'departement' &&
    shownDetail !== undefined &&
    search.commune !== undefined &&
    shownDetail.communes.some((commune) => commune.codeInsee === search.commune)
      ? search.commune
      : null;

  // Sa possession vient de la même ligne que le tableau.
  const selectedCommuneInfo =
    selectedCommune === null
      ? undefined
      : shownDetail?.communes.find((commune) => commune.codeInsee === selectedCommune);

  const region: AtlasSummaryRegion | undefined =
    level.kind === 'region' && summary !== undefined
      ? summary.regions.find((candidate) => candidate.code === level.code)
      : undefined;

  const regionDepartements: AtlasSummaryDepartement[] =
    region !== undefined && summary !== undefined
      ? summary.departements.filter((departement) => departement.codeRegion === region.code)
      : [];

  const regionOwned = regionDepartements.filter(
    (departement) => departement.hasDepartementCard,
  ).length;

  const levelTitle = level.kind === 'national' ? ATLAS_ROOM.nationalTitle : level.nom;

  const backLabel =
    parent !== undefined && parent.kind === 'region'
      ? ATLAS_ROOM.backToRegion(parent.nom)
      : ATLAS_ROOM.backToNational;

  let statusLine = '';
  if (level.kind === 'national') {
    if (summary !== undefined) {
      statusLine = nationalSummary(summary.regions.length, summary.departements.length);
    }
  } else if (level.kind === 'region') {
    if (region !== undefined) {
      statusLine = regionSummary(region.nom, regionDepartements.length, regionOwned);
    }
  } else if (shownDetail !== undefined) {
    statusLine = departementSummary(
      shownDetail.nom,
      shownDetail.communes.length,
      shownDetail.communesOwned,
    );
  } else if (detailQuery.isPending) {
    statusLine = ATLAS_ROOM.loadingDepartement;
  }

  const isEmptyNational =
    summary !== undefined && summary.regions.length === 0 && summary.departements.length === 0;

  // Le contenu suit le niveau immédiatement : seuls le cadre et les fantômes
  // sont transitoires.
  const outline = summary === undefined ? null : outlineOf(level, summary);
  const entities = summary === undefined ? [] : entitiesFor(level, summary, shownDetail);
  const overseasGroups: OverseasGroup[] =
    level.kind === 'national' && summary !== undefined
      ? splitByFrame(nationalMapEntities(summary), summary.viewBox).groups.map(
          ([viewBox, groupEntities]) => ({
            viewBox,
            entities: groupEntities,
            title: groupTitle(groupEntities),
          }),
        )
      : [];
  const mapFrame: MapFrame =
    summary !== undefined && frameViewBoxFor(level, summary) !== summary.viewBox
      ? 'groupe'
      : 'metropole';
  const displayedViewBox = transition?.from ?? viewBoxState ?? summary?.viewBox ?? FRANCE_VIEWBOX;

  // Le cadre de référence des gestes : celui que le niveau affiche — le
  // recadrage de l'entité ouverte, jamais la France entière. C'est lui que
  // « Recentrer la carte » restaure, et lui qui borne le glissement : sortir de
  // ce cadre montrerait des zones que le niveau ne dessine pas.
  const levelBaseViewBox = summary === undefined ? FRANCE_VIEWBOX : targetBoxFor(level, summary);
  const mapReady = summary !== undefined;

  /**
   * Pose le cadre d'arrivée — animé quand les deux niveaux partagent le même
   * repère, immédiat sinon (changement de repère, cadre inchangé, mouvement
   * réduit).
   */
  const applyViewBox = (
    from: string,
    to: string,
    fromLevel: AtlasLevel,
    toLevel: AtlasLevel,
    ghosts: MapEntity[],
    ghostOutline: MapOutline | null,
  ): void => {
    if (summary === undefined || prefersReducedMotion()) {
      zoomRun.current += 1;
      setTransition(null);
      setViewBoxState(to);
      return;
    }
    // Métropole ↔ DROM : les deux cadres ne décrivent pas le même espace, une
    // interpolation ferait traverser la carte.
    if (frameViewBoxFor(fromLevel, summary) !== frameViewBoxFor(toLevel, summary) || from === to) {
      zoomRun.current += 1;
      setTransition(null);
      setViewBoxState(to);
      return;
    }
    const run = zoomRun.current + 1;
    zoomRun.current = run;
    setTransition({ from, to, ghosts, ghostOutline, run });
  };

  const openRegion = (region: OpenRegion): void => {
    if (summary === undefined) return;
    const svg = mapSvgRef.current;
    const from = svg?.getAttribute('viewBox') ?? viewBoxState ?? summary.viewBox;
    const box = focusViewBoxFor({ kind: 'region', code: region.code }, summary, svg);
    const entry: AtlasLevel = { kind: 'region', code: region.code, nom: region.nom, box };
    applyViewBox(from, box, level, entry, entities, outline);
    setHistory((stack) => [...stack, entry]);
    // Le niveau s'écrit dans l'adresse : `region` seul, donc `departement` et
    // `commune` sont retirés avec lui. `resetScroll: false` : une descente garde
    // la position de lecture, c'est le recadrage de la carte qui porte le zoom.
    void navigate({
      to: '/atlas',
      search: { region: region.code },
      replace: true,
      resetScroll: false,
    });
  };

  const openDepartement = (departement: OpenDepartement): void => {
    if (summary === undefined) return;
    const svg = mapSvgRef.current;
    const from = svg?.getAttribute('viewBox') ?? viewBoxState ?? summary.viewBox;
    const box = focusViewBoxFor({ kind: 'departement', code: departement.code }, summary, svg);
    const entry: AtlasLevel = {
      kind: 'departement',
      code: departement.code,
      nom: departement.nom,
      box,
    };
    applyViewBox(from, box, level, entry, entities, outline);
    setHistory((stack) => [...stack, entry]);
    // `departement` seul : une commune d'un autre département ne veut rien dire ici.
    void navigate({
      to: '/atlas',
      search: { departement: departement.code },
      replace: true,
      resetScroll: false,
    });
  };

  /** Bascule la commune désignée : un second clic sur la même la retire. */
  const toggleCommune = (code: string): void => {
    // La forme fonctionnelle préserve les autres clés (`departement`), `replace`
    // évite une entrée d'historique par clic.
    void navigate({
      to: '/atlas',
      search: (previous) => ({
        ...previous,
        commune: previous.commune === code ? undefined : code,
      }),
      replace: true,
      resetScroll: false,
    });
  };

  const goBack = (): void => {
    const target: AtlasLevel = parent ?? { kind: 'national' };
    // L'adresse suit la remontée : le niveau de destination est exactement l'état
    // que l'on vient de quitter.
    void navigate({
      to: '/atlas',
      search: searchForLevel(target),
      replace: true,
      resetScroll: false,
    });
    if (summary === undefined) {
      setHistory((stack) => stack.slice(0, -1));
      return;
    }
    const from = mapSvgRef.current?.getAttribute('viewBox') ?? viewBoxState ?? summary.viewBox;
    // Pas de fantômes en remontée : le contenu du parent est plus large et
    // couvre déjà la zone que le cadre élargit.
    applyViewBox(from, targetBoxFor(target, summary), level, target, [], null);
    setHistory((stack) => stack.slice(0, -1));
  };

  // L'action rejouée après un appui tactile différé. Le pseudo, le nom et le cadre
  // restent résolus par les mêmes fonctions que le `onClick` du tracé : rien n'est
  // recopié, et un niveau ouvert par ce chemin écrit l'adresse comme l'autre.
  replayEntityAction.current = (kind, code) => {
    if (summary === undefined) return;
    if (kind === 'region') {
      const region = summary.regions.find((candidate) => candidate.code === code);
      if (region !== undefined) openRegion({ code: region.code, nom: region.nom });
      return;
    }
    if (kind === 'departement') {
      const departement = summary.departements.find((candidate) => candidate.code === code);
      if (departement !== undefined) {
        openDepartement({ code: departement.code, nom: departement.nom });
      }
      return;
    }
    if (kind === 'commune') toggleCommune(code);
  };

  /**
   * Le doigt pilote la carte : un pointeur glisse, deux pincent, un double appui
   * resserre. Le `viewBox` est écrit directement sur le SVG — aucun état React ne
   * bouge pendant un mouvement, seuls « la carte est déplacée » (à la fin d'un
   * geste) et le niveau (ailleurs) provoquent un rendu.
   *
   * La capture du clic est posée sur la racine : un glissement avale le clic
   * qu'un navigateur émet après un geste, pour qu'un département ne s'ouvre pas
   * parce qu'on a déplacé la carte. Un appui tactile sur une entité est en plus
   * différé de `TOUCH_TAP_DEFER_MS` : un second appui dans la fenêtre de double
   * appui annule le report et zoome, au lieu d'ouvrir le niveau au premier tap.
   * Un clic souris, lui, part immédiatement.
   */
  useEffect(() => {
    const svg = mapSvgRef.current;
    if (svg === null || !mapReady) return;
    // Un niveau s'ouvre sur son propre cadre : le déplacement ne le suit pas.
    setMapDisplaced(false);

    const base = viewBoxToBox(levelBaseViewBox);
    if (base === null) return;
    const floor = minBoxWidth(base);

    const pointers = new Map<number, { x: number; y: number }>();
    let pan: { startX: number; startY: number; startBox: MapBox } | null = null;
    let pinch: { distance: number; midX: number; midY: number; startBox: MapBox } | null = null;
    let suppressClick = false;
    let moved = false;
    let lastTap: { at: number; x: number; y: number } | null = null;
    /** Type du dernier pointeur : un clic souris ne doit jamais être différé. */
    let lastPointerType = 'mouse';
    /** Le clic tactile en attente, et l'action qu'il rejouera s'il n'est pas annulé. */
    let pendingEntity: {
      timer: ReturnType<typeof setTimeout>;
      kind: string;
      code: string;
    } | null = null;

    const clearPendingEntity = (): void => {
      if (pendingEntity === null) return;
      clearTimeout(pendingEntity.timer);
      pendingEntity = null;
    };

    const currentBox = (): MapBox | null =>
      viewBoxToBox(svg.getAttribute('viewBox') ?? levelBaseViewBox);

    const write = (box: MapBox): void => {
      const viewBox = boxToViewBox(box);
      if (viewBox !== '') svg.setAttribute('viewBox', viewBox);
    };

    const settle = (box: MapBox): void => {
      setMapDisplaced(boxToViewBox(box) !== boxToViewBox(base));
    };

    // Un geste commence : il coupe le recadrage en vol, sinon la boucle d'images
    // du niveau et le doigt écriraient le même attribut à tour de rôle.
    const beginGesture = (): void => {
      zoomRun.current += 1;
      gestureRun.current += 1;
      setTransition(null);
      const live = svg.getAttribute('viewBox');
      if (live !== null) setViewBoxState(live);
    };

    // La capture n'est posée qu'une fois le glissement avéré : prise dès
    // `pointerdown`, elle redirige aussi le clic de compatibilité vers le SVG
    // et la sélection d'une commune ne serait plus jamais atteinte.
    const capture = (pointerId: number): void => {
      try {
        svg.setPointerCapture(pointerId);
      } catch {
        // Un événement synthétique n'a pas de pointeur actif : la capture est un confort.
      }
    };

    const animateTo = (target: MapBox): void => {
      const from = currentBox();
      const targetViewBox = boxToViewBox(target);
      if (from === null || targetViewBox === '') return;
      const apply = (): void => {
        write(target);
        setViewBoxState(targetViewBox);
        settle(target);
      };
      if (prefersReducedMotion()) {
        apply();
        return;
      }
      const run = gestureRun.current + 1;
      gestureRun.current = run;
      const startedAt = performance.now();
      const fromTuple: [number, number, number, number] = [from.x, from.y, from.w, from.h];
      const toTuple: [number, number, number, number] = [target.x, target.y, target.w, target.h];
      const step = (now: number): void => {
        if (gestureRun.current !== run) return;
        const progress = Math.min(1, (now - startedAt) / ATLAS_ZOOM_MS);
        svg.setAttribute(
          'viewBox',
          interpolateViewBox(fromTuple, toTuple, 1 - (1 - progress) ** 3),
        );
        if (progress < 1) {
          requestAnimationFrame(step);
          return;
        }
        apply();
      };
      requestAnimationFrame(step);
    };

    const zoomAtPoint = (clientX: number, clientY: number): void => {
      const rect = svg.getBoundingClientRect();
      const box = currentBox();
      if (rect.width <= 0 || box === null) return;
      // Déjà au plus près : le second double appui ramène le cadre du niveau.
      if (box.w <= floor * 1.01) {
        animateTo(base);
        return;
      }
      const scale = box.w / rect.width;
      const anchorU = box.x + (clientX - rect.left) * scale;
      const anchorV = box.y + (clientY - rect.top) * scale;
      animateTo(zoomBoxAt(box, 0.5, anchorU, anchorV, base, floor));
    };

    const onPointerDown = (event: PointerEvent): void => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      lastPointerType = event.pointerType;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      // Un second appui de la fenêtre de double appui annule le report en cours :
      // c'est lui qui zoome, jamais l'action du premier appui.
      if (event.pointerType !== 'mouse' && pendingEntity !== null && lastTap !== null) {
        const recent = Date.now() - lastTap.at <= DOUBLE_TAP_MS;
        const close =
          Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) <= DOUBLE_TAP_DISTANCE;
        if (recent && close) clearPendingEntity();
      }
      if (pointers.size === 1) {
        moved = false;
        suppressClick = false;
        pinch = null;
        beginGesture();
        const box = currentBox();
        pan = box === null ? null : { startX: event.clientX, startY: event.clientY, startBox: box };
        return;
      }
      if (pointers.size === 2) {
        const [first, second] = [...pointers.values()];
        if (first === undefined || second === undefined) return;
        const box = currentBox();
        if (box === null) return;
        for (const pointerId of pointers.keys()) capture(pointerId);
        pan = null;
        moved = true;
        suppressClick = true;
        pinch = {
          distance: Math.hypot(second.x - first.x, second.y - first.y),
          midX: (first.x + second.x) / 2,
          midY: (first.y + second.y) / 2,
          startBox: box,
        };
      }
    };

    const onPointerMove = (event: PointerEvent): void => {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0) return;

      if (pinch !== null && pointers.size >= 2) {
        const [first, second] = [...pointers.values()];
        if (first === undefined || second === undefined) return;
        const distance = Math.hypot(second.x - first.x, second.y - first.y);
        if (distance <= 0 || pinch.distance <= 0) return;
        const midX = (first.x + second.x) / 2;
        const midY = (first.y + second.y) / 2;
        const scale = pinch.startBox.w / rect.width;
        const anchorU = pinch.startBox.x + (pinch.midX - rect.left) * scale;
        const anchorV = pinch.startBox.y + (pinch.midY - rect.top) * scale;
        const zoomed = zoomBoxAt(
          pinch.startBox,
          pinch.distance / distance,
          anchorU,
          anchorV,
          base,
          floor,
        );
        // Les deux doigts emportent aussi leur milieu : pincer et glisser ensemble.
        write(clampBox(panBox(zoomed, midX - pinch.midX, midY - pinch.midY, rect.width), base));
        return;
      }

      if (pan === null) return;
      const dx = event.clientX - pan.startX;
      const dy = event.clientY - pan.startY;
      if (Math.hypot(dx, dy) > 8) {
        if (!moved) capture(event.pointerId);
        moved = true;
        suppressClick = true;
      }
      write(clampBox(panBox(pan.startBox, dx, dy, rect.width), base));
    };

    const onPointerUp = (event: PointerEvent): void => {
      pointers.delete(event.pointerId);
      try {
        svg.releasePointerCapture(event.pointerId);
      } catch {
        // Idem : un pointeur synthétique n'a jamais été capturé.
      }

      if (pointers.size > 0) {
        if (pointers.size === 1) {
          const remaining = [...pointers.values()][0];
          const box = currentBox();
          pinch = null;
          moved = true;
          suppressClick = true;
          pan =
            remaining === undefined || box === null
              ? null
              : { startX: remaining.x, startY: remaining.y, startBox: box };
        }
        return;
      }

      const box = currentBox();
      if (box !== null) settle(box);
      const isTap = pan !== null && !moved;
      pan = null;
      pinch = null;
      moved = false;
      if (!isTap) {
        lastTap = null;
        return;
      }
      const now = Date.now();
      if (
        lastTap !== null &&
        now - lastTap.at <= DOUBLE_TAP_MS &&
        Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) <= DOUBLE_TAP_DISTANCE
      ) {
        lastTap = null;
        // Le second appui est un zoom : le report du premier appui est annulé, et
        // le clic de compatibilité de ce second appui est avalé au passage.
        clearPendingEntity();
        suppressClick = true;
        zoomAtPoint(event.clientX, event.clientY);
        return;
      }
      lastTap = { at: now, x: event.clientX, y: event.clientY };
    };

    const onClickCapture = (event: MouseEvent): void => {
      if (suppressClick) {
        suppressClick = false;
        event.stopPropagation();
        event.preventDefault();
        return;
      }
      // Souris : le clic doit partir immédiatement, sans report ni latence ajoutée.
      if (lastPointerType === 'mouse') return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      // Un clic sur le fond de la carte n'a aucune entité : il ne se diffère pas.
      const entity = target.closest('[data-entity-kind]');
      if (entity === null) return;
      const kind = entity.getAttribute('data-entity-kind');
      const code = entity.getAttribute('data-entity-code');
      if (kind === null || code === null) return;
      // Un appui tactile sur une entité est différé : un second appui peut encore
      // arriver et zoomer. Le clic de compatibilité est étouffé, puis l'action
      // rejouée explicitement si la fenêtre de double appui se referme sans lui.
      event.stopPropagation();
      event.preventDefault();
      clearPendingEntity();
      const timer = setTimeout(() => {
        pendingEntity = null;
        replayEntityAction.current(kind, code);
      }, TOUCH_TAP_DEFER_MS);
      pendingEntity = { timer, kind, code };
    };

    svg.addEventListener('pointerdown', onPointerDown);
    svg.addEventListener('pointermove', onPointerMove);
    svg.addEventListener('pointerup', onPointerUp);
    svg.addEventListener('pointercancel', onPointerUp);
    svg.addEventListener('click', onClickCapture, true);

    return () => {
      // Un niveau qui change annule le report : l'entité de l'ancien cadre ne doit
      // pas s'ouvrir après coup, et un démontage ne laisse aucun minuteur.
      clearPendingEntity();
      gestureRun.current += 1;
      svg.removeEventListener('pointerdown', onPointerDown);
      svg.removeEventListener('pointermove', onPointerMove);
      svg.removeEventListener('pointerup', onPointerUp);
      svg.removeEventListener('pointercancel', onPointerUp);
      svg.removeEventListener('click', onClickCapture, true);
    };
  }, [levelBaseViewBox, mapReady]);

  /** « Recentrer la carte » : le cadre du niveau, d'un coup, et le bouton s'efface. */
  const recenterMap = (): void => {
    zoomRun.current += 1;
    gestureRun.current += 1;
    setTransition(null);
    const svg = mapSvgRef.current;
    if (svg !== null) svg.setAttribute('viewBox', levelBaseViewBox);
    setViewBoxState(levelBaseViewBox);
    setMapDisplaced(false);
  };

  // Le `viewBox` s'anime par `requestAnimationFrame`, jamais par un état React
  // par image : la prop reste `transition.from` pendant tout le vol, donc aucun
  // re-rendu (détail chargé, focus) ne réécrit l'attribut.
  useLayoutEffect(() => {
    if (transition === null) return;

    const svg = mapSvgRef.current;
    const from = parseViewBox(transition.from);
    const to = parseViewBox(transition.to);

    if (svg === null || from === null || to === null) {
      setTransition(null);
      setViewBoxState(transition.to);
      return;
    }

    zoomRun.current = Math.max(zoomRun.current, transition.run);
    const run = transition.run;
    let frame: number | null = null;
    let startedAt: number | null = null;

    const step = (now: number): void => {
      if (zoomRun.current !== run) return;
      startedAt ??= now;
      const progress = Math.min(1, (now - startedAt) / ATLAS_ZOOM_MS);
      const eased = 1 - (1 - progress) ** 3;
      svg.setAttribute('viewBox', interpolateViewBox(from, to, eased));
      if (progress < 1) {
        frame = requestAnimationFrame(step);
        return;
      }
      frame = null;
      setViewBoxState(transition.to);
      setTransition(null);
    };

    frame = requestAnimationFrame(step);

    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [transition]);

  return (
    <div className="mt-8 space-y-6">
      <div className="space-y-3">
        {history.length > 0 ? (
          <button type="button" onClick={goBack} className={backButtonClass}>
            {backLabel}
          </button>
        ) : null}
        <h2
          ref={levelTitleRef}
          tabIndex={-1}
          className="font-display text-2xl font-semibold text-vellum focus:outline-none"
        >
          {levelTitle}
        </h2>
        <p role="status" aria-live="polite" className="text-sm text-vellum/70">
          {statusLine}
        </p>
      </div>

      {summaryQuery.isPending ? (
        <div className="space-y-6">
          <AtlasMap viewBox={FRANCE_VIEWBOX} frame="metropole" entities={[]} />
          <p className="text-sm text-vellum/70">{ATLAS_ROOM.loadingSummary}</p>
        </div>
      ) : null}

      {summaryQuery.isError ? (
        <div className="space-y-4 rounded-sheet border border-danger/45 bg-danger/10 p-5 md:p-6">
          <p role="alert" className="text-sm text-vellum">
            {atlasErrorMessage(summaryQuery.error)}
          </p>
          <button
            type="button"
            onClick={() => void summaryQuery.refetch()}
            className={retryButtonClass}
          >
            {ATLAS_ROOM.retry}
          </button>
        </div>
      ) : null}

      {isEmptyNational ? (
        <p className="rounded-sheet border border-veil bg-cabinet-raised p-5 text-sm leading-relaxed text-vellum/70">
          {ATLAS_ROOM.emptyNational}
        </p>
      ) : null}

      {summary !== undefined && !isEmptyNational ? (
        <div className="space-y-6">
          <ObjectivePanel summary={summary} onOpenDepartement={openDepartement} />

          <p className="text-xs text-vellum/60">{ATLAS_ROOM.gestureHint}</p>

          <AtlasMap
            svgRef={mapSvgRef}
            viewBox={displayedViewBox}
            frame={mapFrame}
            entities={entities}
            outline={outline}
            ghosts={transition?.ghosts ?? []}
            ghostOutline={transition?.ghostOutline ?? null}
            onOpenDepartement={openDepartement}
            onOpenRegion={openRegion}
            onSelectCommune={level.kind === 'departement' ? toggleCommune : undefined}
            selectedCommune={level.kind === 'departement' ? selectedCommune : null}
            onRecenter={recenterMap}
            mapDisplaced={mapDisplaced}
          />

          {overseasGroups.length > 0 ? (
            <OverseasInsets
              groups={overseasGroups}
              onOpenDepartement={openDepartement}
              onOpenRegion={openRegion}
            />
          ) : null}

          {level.kind === 'national' ? (
            <NationalTable summary={summary} onOpen={openDepartement} onOpenRegion={openRegion} />
          ) : null}

          {level.kind === 'region' ? (
            region === undefined || regionDepartements.length === 0 ? (
              <p className="rounded-sheet border border-veil bg-cabinet-raised p-5 text-sm leading-relaxed text-vellum/70">
                {ATLAS_ROOM.emptyRegion}
              </p>
            ) : (
              <RegionTable departements={regionDepartements} onOpen={openDepartement} />
            )
          ) : null}

          {level.kind === 'departement' ? (
            detailQuery.isError ? (
              <div className="space-y-4 rounded-sheet border border-danger/45 bg-danger/10 p-5 md:p-6">
                <p role="alert" className="text-sm text-vellum">
                  {atlasErrorMessage(detailQuery.error)}
                </p>
                <button
                  type="button"
                  onClick={() => void detailQuery.refetch()}
                  className={retryButtonClass}
                >
                  {ATLAS_ROOM.retry}
                </button>
              </div>
            ) : shownDetail === undefined ? (
              <div aria-busy="true" className="space-y-3">
                <p className="text-sm text-vellum/70">{ATLAS_ROOM.loadingDepartement}</p>
              </div>
            ) : shownDetail.communes.length === 0 ? (
              <p className="rounded-sheet border border-veil bg-cabinet-raised p-5 text-sm leading-relaxed text-vellum/70">
                {ATLAS_ROOM.emptyDepartement}
              </p>
            ) : (
              <>
                {selectedCommuneInfo === undefined ? null : (
                  <p
                    role="status"
                    aria-live="polite"
                    className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-sheet border border-brass/40 bg-cabinet-raised px-4 py-3 text-sm text-vellum/80"
                  >
                    <span>
                      {ATLAS_ROOM.selectedCommune(
                        selectedCommuneInfo.nom,
                        selectedCommuneInfo.ownedCards,
                      )}
                    </span>
                    <Link
                      to="/collection"
                      search={{ commune: selectedCommuneInfo.codeInsee }}
                      className={`${linkClass} font-mono text-[10px] uppercase tracking-[0.14em]`}
                    >
                      {ATLAS_ROOM.cadastreLink}
                    </Link>
                  </p>
                )}
                <DepartementTable
                  detail={shownDetail}
                  selectedCommune={selectedCommune}
                  onSelect={toggleCommune}
                />
              </>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Un département ou une région est complet quand toutes ses communes
 *  référencées sont possédées. Un groupe sans commune référencée ne compte pas
 *  comme complet : il n'a rien à couvrir. */
function completeCount(
  entities: readonly { communesOwned: number; communesTotal: number }[],
): number {
  return entities.filter(
    (entity) => entity.communesTotal > 0 && entity.communesOwned >= entity.communesTotal,
  ).length;
}

/** L'objectif retenu et sa nature : `started` dit si le joueur possède déjà au
 *  moins une commune du département, donc si l'objectif est une progression ou
 *  un simple point de départ. */
interface AtlasObjective {
  departement: AtlasSummaryDepartement;
  started: boolean;
}

/** Le département incomplet à viser, ou `null` quand tous les départements
 *  chargés sont complets. Un département où le joueur a déjà commencé
 *  (`communesOwned > 0`) passe devant : viser un département vide ne mène à
 *  aucune carte manquante identifiable. S'il n'a commencé nulle part, le plus
 *  petit département sert de point de départ. À égalité, le premier rencontré
 *  gagne. Aucune requête : la réponse est déjà dans `summary.departements`. */
function nextObjective(departements: readonly AtlasSummaryDepartement[]): AtlasObjective | null {
  let started: AtlasObjective | null = null;
  let missingBest = Number.POSITIVE_INFINITY;
  let fallback: AtlasObjective | null = null;
  let totalBest = Number.POSITIVE_INFINITY;

  for (const departement of departements) {
    if (departement.communesTotal <= 0) continue;
    const missing = departement.communesTotal - departement.communesOwned;
    if (missing <= 0) continue;

    if (departement.communesOwned > 0) {
      if (missing >= missingBest) continue;
      missingBest = missing;
      started = { departement, started: true };
      continue;
    }

    if (departement.communesTotal >= totalBest) continue;
    totalBest = departement.communesTotal;
    fallback = { departement, started: false };
  }

  return started ?? fallback;
}

/** Le panneau d'objectifs : le prochain département à compléter, les deux
 *  compteurs de complétude, l'ouverture de ce département dans L'Atlas et le
 *  chemin vers la seule source de cartes neuves, Le Relevé. */
function ObjectivePanel({
  summary,
  onOpenDepartement,
}: {
  summary: AtlasSummary;
  onOpenDepartement: (departement: OpenDepartement) => void;
}) {
  const target = nextObjective(summary.departements);
  const departement = target?.departement ?? null;
  return (
    <section
      aria-labelledby="atlas-objectif-titre"
      className="rounded-sheet border border-brass/40 bg-cabinet-raised p-5 md:p-6"
    >
      <h3 id="atlas-objectif-titre" className="font-display text-xl font-semibold text-vellum">
        {target?.started === false ? ATLAS_OBJECTIVE.startTitle : ATLAS_OBJECTIVE.title}
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-vellum/70">
        {departement === null || target === null
          ? ATLAS_OBJECTIVE.complete
          : target.started
            ? ATLAS_OBJECTIVE.missing(
                departement.nom,
                departement.communesOwned,
                departement.communesTotal,
              )
            : ATLAS_OBJECTIVE.start(departement.nom, departement.communesTotal)}
      </p>
      {departement === null ? null : (
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/60">
          <span className="tabular-nums">
            {coveragePercent(departement.communesOwned, departement.communesTotal)}
          </span>
          <button
            type="button"
            onClick={() => onOpenDepartement(departement)}
            className={linkClass}
          >
            {ATLAS_OBJECTIVE.openMissing}
          </button>
          <Link to="/releve" className={linkClass}>
            {ATLAS_OBJECTIVE.releveLink}
          </Link>
        </p>
      )}
      <ul className="mt-4 space-y-1 font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/60">
        <li>
          {ATLAS_OBJECTIVE.departements(
            completeCount(summary.departements),
            summary.departements.length,
          )}
        </li>
        <li>{ATLAS_OBJECTIVE.regions(completeCount(summary.regions), summary.regions.length)}</li>
      </ul>
    </section>
  );
}

function coverageRatio(owned: number, total: number): number {
  return total > 0 ? owned / total : 0;
}

/** Le contour de l'entité ouverte, ou `null` quand elle n'a pas de tracé. */
function outlineOf(level: AtlasLevel, summary: AtlasSummary): MapOutline | null {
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

function nationalMapEntities(summary: AtlasSummary): MapEntity[] {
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
function splitByFrame(entities: readonly MapEntity[], metropoleViewBox: string) {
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
function groupTitle(entities: readonly MapEntity[]): string {
  const regions = entities.filter((entity) => entity.kind === 'region');
  if (regions.length > 0) return regions.map((entity) => entity.name).join(' · ');
  return entities
    .filter((entity) => entity.kind === 'departement')
    .map((entity) => entity.name)
    .join(' · ');
}

interface EntityPaint {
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
function basePaint(entity: MapEntity): EntityPaint {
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
function entityPaint(entity: MapEntity, selected = false): EntityPaint {
  const paint = basePaint(entity);
  if (!selected) return paint;
  return { ...paint, strokeClass: 'stroke-vellum', strokeWidth: 3.5 };
}

interface MapSurfaceProps {
  viewBox: string;
  entities: readonly MapEntity[];
  frame: MapFrame;
  /** Ouvre un département depuis la carte — la même action que sa ligne de table. */
  onOpenDepartement?: (departement: OpenDepartement) => void;
  /** Ouvre une région depuis la carte — la même action que sa ligne de table. */
  onOpenRegion?: (region: OpenRegion) => void;
  /** Sélectionne une commune depuis la carte — la même action que son bouton de table. */
  onSelectCommune?: (code: string) => void;
  /** Le code INSEE de la commune sélectionnée, cerclée d'un anneau clair. */
  selectedCommune?: string | null;
  /** Le contour de l'entité ouverte, tracé au-dessus de ses enfants. */
  outline?: MapOutline | null;
  /** La carte du niveau précédent, visible sous la nouvelle pendant le zoom. */
  ghosts?: readonly MapEntity[];
  ghostOutline?: MapOutline | null;
  svgRef?: Ref<SVGSVGElement>;
  className?: string;
}

/**
 * La surface SVG nue, sans `<figure>`. Elle ne choisit que son cadre : le `pathD`
 * est passé tel quel, donc aucune géométrie n'est recalculée dans le navigateur.
 *
 * Les fantômes n'ont aucun attribut `data-entity-*` : la parité entre les lignes
 * de la table et les tracés cliquables reste vraie pendant toute la transition.
 */
function MapSurface({
  viewBox,
  entities,
  frame,
  onOpenDepartement,
  onOpenRegion,
  onSelectCommune,
  selectedCommune = null,
  outline = null,
  ghosts = [],
  ghostOutline = null,
  svgRef,
  className = 'h-auto w-full',
}: MapSurfaceProps) {
  return (
    <svg
      ref={svgRef}
      viewBox={viewBox}
      data-map-frame={frame}
      aria-hidden="true"
      focusable="false"
      role="presentation"
      className={className}
    >
      {ghosts.map((ghost) => {
        const paint = entityPaint(ghost);
        return (
          <path
            key={`ghost-${ghost.key}`}
            d={ghost.pathD}
            data-ghost="true"
            fillOpacity={paint.fillOpacity}
            strokeWidth={paint.strokeWidth}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
            className={`${paint.fillClass} ${paint.strokeClass}`}
          />
        );
      })}
      {ghostOutline === null ? null : (
        <path
          d={ghostOutline.pathD}
          data-ghost-outline="true"
          fill="none"
          className="stroke-brass"
          strokeWidth={5}
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
        />
      )}
      {/* La teinte de l'entité ouverte est tracée **sous** ses enfants, sans contour :
          l'aplat indigo les aurait masqués s'il avait été rendu avec le contour de laiton. */}
      {outline === null ? null : (
        <path
          d={outline.pathD}
          data-map-zone="open"
          fillOpacity={0.22}
          className="fill-indigo"
          pointerEvents="none"
        />
      )}
      {entities.length === 0 && outline === null && ghosts.length === 0 ? (
        <>
          <path
            d={FRANCE_MAINLAND_PATH}
            className="fill-vellum-2 stroke-veil-strong"
            fillOpacity={0.06}
            strokeWidth={0.75}
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={FRANCE_CORSICA_PATH}
            className="fill-vellum-2 stroke-veil-strong"
            fillOpacity={0.06}
            strokeWidth={0.75}
            vectorEffect="non-scaling-stroke"
          />
        </>
      ) : (
        entities.map((entity) => {
          const selected = entity.kind === 'commune' && entity.code === selectedCommune;
          const paint = entityPaint(entity, selected);
          const handler =
            entity.kind === 'departement'
              ? onOpenDepartement === undefined
                ? undefined
                : () => onOpenDepartement({ code: entity.code, nom: entity.name })
              : entity.kind === 'region'
                ? onOpenRegion === undefined
                  ? undefined
                  : () => onOpenRegion({ code: entity.code, nom: entity.name })
                : onSelectCommune === undefined
                  ? undefined
                  : () => onSelectCommune(entity.code);
          return (
            // biome-ignore lint/a11y/noStaticElementInteractions: le SVG est aria-hidden et purement décoratif ; l'ouverture de l'entité est doublée par le bouton de la table équivalente, seul chemin accessible.
            <path
              key={entity.key}
              d={entity.pathD}
              data-entity-code={entity.code}
              data-entity-kind={entity.kind}
              data-possession={entity.possessed ? 'true' : 'false'}
              data-selected={selected ? 'true' : undefined}
              fillOpacity={paint.fillOpacity}
              strokeWidth={paint.strokeWidth}
              vectorEffect="non-scaling-stroke"
              onClick={handler}
              className={`${paint.fillClass} ${paint.strokeClass} transition-[fill-opacity,stroke] duration-300 motion-reduce:transition-none ${
                handler === undefined
                  ? ''
                  : entity.kind === 'commune'
                    ? 'cursor-pointer hover:stroke-vellum'
                    : 'cursor-pointer hover:stroke-brass'
              }`}
            />
          );
        })
      )}
      {outline === null ? null : (
        <path
          d={outline.pathD}
          data-map-outline="true"
          data-map-outline-kind={outline.kind}
          data-map-outline-code={outline.code}
          fill="none"
          className="stroke-brass"
          strokeWidth={5}
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
        />
      )}
    </svg>
  );
}

interface AtlasMapProps {
  viewBox: string;
  entities: readonly MapEntity[];
  frame: MapFrame;
  /** Ouvre un département depuis la carte — la même action que sa ligne de table. */
  onOpenDepartement?: (departement: OpenDepartement) => void;
  /** Ouvre une région depuis la carte — la même action que sa ligne de table. */
  onOpenRegion?: (region: OpenRegion) => void;
  /** Sélectionne une commune depuis la carte — la même action que son bouton de table. */
  onSelectCommune?: (code: string) => void;
  /** Le code INSEE de la commune sélectionnée, cerclée d'un anneau clair. */
  selectedCommune?: string | null;
  /** Le contour de l'entité ouverte, tracé au-dessus de ses enfants. */
  outline?: MapOutline | null;
  ghosts?: readonly MapEntity[];
  ghostOutline?: MapOutline | null;
  svgRef?: Ref<SVGSVGElement>;
  /** Recentre la carte sur le cadre du niveau — rendu seulement si elle est déplacée. */
  onRecenter?: () => void;
  /** Vrai quand le geste a quitté le cadre du niveau : le bouton de recentrage paraît. */
  mapDisplaced?: boolean;
}

function AtlasMap({
  viewBox,
  entities,
  frame,
  onOpenDepartement,
  onOpenRegion,
  onSelectCommune,
  selectedCommune = null,
  outline = null,
  ghosts = [],
  ghostOutline = null,
  svgRef,
  onRecenter,
  mapDisplaced = false,
}: AtlasMapProps) {
  return (
    <figure className="rounded-[2px] border border-veil bg-cabinet-sunk p-3 md:p-6">
      <MapSurface
        svgRef={svgRef}
        viewBox={viewBox}
        entities={entities}
        frame={frame}
        onOpenDepartement={onOpenDepartement}
        onOpenRegion={onOpenRegion}
        onSelectCommune={onSelectCommune}
        selectedCommune={selectedCommune}
        outline={outline}
        ghosts={ghosts}
        ghostOutline={ghostOutline}
        // Cadre **stable** : un tracé allongé change le ratio intrinsèque du SVG,
        // et la page sauterait à chaque cadrage. Les encarts d'outre-mer gardent,
        // eux, le ratio de leur groupe (`h-auto w-full` par défaut).
        className="atlas-map aspect-square w-full"
      />
      {mapDisplaced && onRecenter !== undefined ? (
        <div className="mt-2 flex justify-end">
          <button type="button" onClick={onRecenter} className={retryButtonClass}>
            {ATLAS_ROOM.recenterMap}
          </button>
        </div>
      ) : null}
    </figure>
  );
}

interface OverseasGroup {
  viewBox: string;
  entities: readonly MapEntity[];
  title: string;
}

interface OverseasInsetsProps {
  groups: readonly OverseasGroup[];
  onOpenDepartement?: (departement: OpenDepartement) => void;
  onOpenRegion?: (region: OpenRegion) => void;
}

/**
 * Un encart par groupe d'outre-mer, à côté de la métropole. Chaque encart est un
 * `<svg>` nu — jamais un `<figure>`, pour ne pas troubler la lecture `figure svg`
 * du banc existant — dont le `viewBox` est celui du groupe lu dans la réponse.
 */
function OverseasInsets({ groups, onOpenDepartement, onOpenRegion }: OverseasInsetsProps) {
  return (
    <section className="rounded-[2px] border border-veil/60 p-3">
      <p className="text-xs text-vellum/70">{ATLAS_ROOM.overseasTitle}</p>
      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {groups.map((group) => (
          <div key={group.viewBox}>
            <h3 className="text-xs font-semibold text-vellum/80">{group.title}</h3>
            <MapSurface
              viewBox={group.viewBox}
              entities={group.entities}
              frame="groupe"
              onOpenDepartement={onOpenDepartement}
              onOpenRegion={onOpenRegion}
            />
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-vellum/60">{ATLAS_ROOM.overseasCaption}</p>
    </section>
  );
}

interface NationalTableProps {
  summary: AtlasSummary;
  onOpen: (departement: OpenDepartement) => void;
  onOpenRegion?: (region: OpenRegion) => void;
}

function NationalTable({ summary, onOpen, onOpenRegion }: NationalTableProps) {
  return (
    <TableFrame>
      <tbody>
        {summary.regions.map((region) => (
          <tr key={`region-${region.code}`} className="border-t border-veil/40 align-top">
            <th scope="row" className={rowHeadClass}>
              {onOpenRegion === undefined ? (
                region.nom
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenRegion({ code: region.code, nom: region.nom })}
                  className={entityButtonClass}
                >
                  <span className="sr-only">{ATLAS_ROOM.openRegion}</span>
                  {region.nom}
                </button>
              )}
            </th>
            <td
              className={`${cellClass} ${region.hasRegionCard ? 'text-brass' : 'text-vellum/70'}`}
            >
              {region.hasRegionCard ? ATLAS_ROOM.possessed : ATLAS_ROOM.missing}
            </td>
            <td className={numericCellClass}>
              {coveragePercent(region.communesOwned, region.communesTotal)}
            </td>
          </tr>
        ))}
        {summary.departements.map((departement) => (
          <tr key={`departement-${departement.code}`} className="border-t border-veil/40 align-top">
            <th scope="row" className={rowHeadClass}>
              <button
                type="button"
                onClick={() => onOpen({ code: departement.code, nom: departement.nom })}
                className={entityButtonClass}
              >
                <span className="sr-only">{ATLAS_ROOM.openDepartment}</span>
                {departement.nom}
              </button>
            </th>
            <td
              className={`${cellClass} ${departement.hasDepartementCard ? 'text-brass' : 'text-vellum/70'}`}
            >
              {departement.hasDepartementCard ? ATLAS_ROOM.possessed : ATLAS_ROOM.missing}
            </td>
            <td className={numericCellClass}>
              <span className="block">
                {coveragePercent(departement.communesOwned, departement.communesTotal)}
              </span>
              <Link to="/collection" search={{ q: departement.code }} className={linkClass}>
                <span className="sr-only">{ATLAS_ROOM.openDepartmentAtCadastre}</span>
                {ATLAS_ROOM.cadastreLink}
              </Link>
            </td>
          </tr>
        ))}
      </tbody>
    </TableFrame>
  );
}

interface RegionTableProps {
  departements: readonly AtlasSummaryDepartement[];
  onOpen: (departement: OpenDepartement) => void;
}

/** Le niveau région : les seuls départements de la région ouverte. */
function RegionTable({ departements, onOpen }: RegionTableProps) {
  return (
    <TableFrame>
      <tbody>
        {departements.map((departement) => (
          <tr key={departement.code} className="border-t border-veil/40 align-top">
            <th scope="row" className={rowHeadClass}>
              <button
                type="button"
                onClick={() => onOpen({ code: departement.code, nom: departement.nom })}
                className={entityButtonClass}
              >
                <span className="sr-only">{ATLAS_ROOM.openDepartment}</span>
                {departement.nom}
              </button>
            </th>
            <td
              className={`${cellClass} ${departement.hasDepartementCard ? 'text-brass' : 'text-vellum/70'}`}
            >
              {departement.hasDepartementCard ? ATLAS_ROOM.possessed : ATLAS_ROOM.missing}
            </td>
            <td className={numericCellClass}>
              <span className="block">
                {coveragePercent(departement.communesOwned, departement.communesTotal)}
              </span>
              <Link to="/collection" search={{ q: departement.code }} className={linkClass}>
                <span className="sr-only">{ATLAS_ROOM.openDepartmentAtCadastre}</span>
                {ATLAS_ROOM.cadastreLink}
              </Link>
            </td>
          </tr>
        ))}
      </tbody>
    </TableFrame>
  );
}

/** Le cadre commun des trois tables : même légende, mêmes colonnes, même encre. */
function TableFrame({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-sheet border border-veil bg-cabinet-raised">
      <table className="w-full table-fixed border-collapse text-xs">
        <caption className="sr-only">{ATLAS_ROOM.tableCaption}</caption>
        <colgroup>
          <col className="w-[48%]" />
          <col className="w-[24%]" />
          <col className="w-[28%]" />
        </colgroup>
        <thead>
          <tr className="border-b border-veil">
            <th scope="col" className={headClass}>
              {ATLAS_ROOM.columnEntity}
            </th>
            <th scope="col" className={headClass}>
              {ATLAS_ROOM.columnState}
            </th>
            <th scope="col" className={numericHeadClass}>
              {ATLAS_ROOM.columnCoverage}
            </th>
          </tr>
        </thead>
        {children}
      </table>
    </div>
  );
}

interface DepartementTableProps {
  detail: AtlasDepartementDetail;
  /** Le code INSEE de la commune désignée, ou `null`. */
  selectedCommune: string | null;
  /** Bascule la sélection d'une commune — la même action que son tracé. */
  onSelect: (code: string) => void;
}

/**
 * Le niveau département. Le nom **sélectionne** la commune, comme le tracé : la
 * carte n'est pas le seul chemin, et la table reste le chemin accessible. Le
 * Cadastre garde son action propre, une colonne à droite, comme aux niveaux
 * national et région — aucune destination ne disparaît.
 */
function DepartementTable({ detail, selectedCommune, onSelect }: DepartementTableProps) {
  return (
    <div className="overflow-hidden rounded-sheet border border-veil bg-cabinet-raised">
      <table className="w-full table-fixed border-collapse text-xs">
        <caption className="sr-only">{ATLAS_ROOM.tableCaption}</caption>
        <colgroup>
          <col className="w-[50%]" />
          <col className="w-[26%]" />
          <col className="w-[24%]" />
        </colgroup>
        <thead>
          <tr className="border-b border-veil">
            <th scope="col" className={headClass}>
              {ATLAS_ROOM.columnEntity}
            </th>
            <th scope="col" className={headClass}>
              {ATLAS_ROOM.columnState}
            </th>
            <th scope="col" className={numericHeadClass}>
              {ATLAS_ROOM.columnCoverage}
            </th>
          </tr>
        </thead>
        <tbody>
          {detail.communes.map((commune) => {
            const selected = commune.codeInsee === selectedCommune;
            return (
              <tr
                key={commune.codeInsee}
                aria-current={selected ? 'true' : undefined}
                className={`border-t border-veil/40 align-top ${selected ? 'bg-brass/10' : ''}`}
              >
                <th scope="row" className={rowHeadClass}>
                  <button
                    type="button"
                    onClick={() => onSelect(commune.codeInsee)}
                    aria-pressed={selected}
                    className={`${entityButtonClass} ${selected ? 'text-brass' : ''}`}
                  >
                    <span className="sr-only">{ATLAS_ROOM.selectCommune}</span>
                    {commune.nom}
                  </button>
                </th>
                <td
                  className={`${cellClass} ${commune.ownedCards > 0 ? 'text-brass' : 'text-vellum/70'}`}
                >
                  {commune.ownedCards > 0
                    ? `${ATLAS_ROOM.possessed} (${ATLAS_ROOM.copies(commune.ownedCards)})`
                    : ATLAS_ROOM.missing}
                </td>
                <td className={numericCellClass}>
                  <span className="block">
                    {coveragePercent(commune.ownedCards > 0 ? 1 : 0, 1)}
                  </span>
                  <Link
                    to="/collection"
                    search={{ commune: commune.codeInsee }}
                    className={linkClass}
                  >
                    <span className="sr-only">{ATLAS_ROOM.openCommune}</span>
                    {ATLAS_ROOM.cadastreLink}
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
