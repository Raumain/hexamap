import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Navigate } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AtlasLevelHeader,
  AtlasLoadedLevel,
  AtlasQueryError,
  AtlasSummaryLoading,
} from '../components/atlas-level';
import { AtlasShareButton } from '../components/atlas-share';
import { CompletionRewardsSection } from '../components/completion-rewards-section';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import { ATLAS_ROOM } from '../content/atlas';
import {
  type AtlasSearch,
  atlasDepartementQueryOptions,
  atlasSummaryQueryOptions,
} from '../lib/atlas';
import {
  ATLAS_ZOOM_MS,
  type AtlasLevel,
  type AtlasTransition,
  backLabelFor,
  baseViewBoxFor,
  departementFromCommune,
  displayedViewBoxFor,
  focusLevelTitle,
  focusViewBoxFor,
  frameViewBoxFor,
  hasLoadedLevel,
  interpolateViewBox,
  isEmptyAtlas,
  levelKeyOf,
  levelTitleOf,
  type MapEntity,
  type MapOutline,
  mapContentFor,
  mapFrameFor,
  type OpenDepartement,
  type OpenRegion,
  overseasGroupsFor,
  parseViewBox,
  readCodeParam,
  resolveRegion,
  resolveSelection,
  searchForLevel,
  shownDetailFor,
  statusLineFor,
  targetBoxFor,
} from '../lib/atlas-view';
import { prefersReducedMotion } from '../lib/reduced-motion';
import { useSessionState } from '../lib/session';
import { useAtlasMapGesture } from '../lib/use-atlas-gesture';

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

      <CompletionRewardsSection />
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
  const levelKey = levelKeyOf(level);
  const parent = history.length > 1 ? history[history.length - 2] : undefined;

  const openCode = level.kind === 'departement' ? level.code : null;
  const detailQuery = useQuery({
    ...atlasDepartementQueryOptions(openCode ?? ''),
    enabled: openCode !== null,
  });

  // Le titre de niveau reprend le focus à chaque descente ou remontée : aucune
  // surface de la carte n'est focusable, donc le clavier ne se perd pas dans le SVG.
  // Le focus ne déplace pas le viewport : ouvrir une ligne basse de la table ne
  // remonte plus la page en haut sur mobile. La référence initialisée au niveau
  // courant saute le tout premier rendu.
  const previousLevel = useRef(levelKey);
  useEffect(() => {
    if (previousLevel.current === levelKey) return;
    previousLevel.current = levelKey;
    focusLevelTitle(levelTitleRef.current);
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

  const shownDetail = shownDetailFor(detail, openCode);
  // La commune sélectionnée **est** le paramètre d'adresse, rien d'autre : elle
  // n'existe que si le département affiché la contient réellement. Aucun état
  // local ne double donc l'URL — un clic, un lien profond et un rechargement
  // produisent la même lecture, et un code INSEE absent du détail ne sélectionne
  // rien, sans effet ni boucle.
  const { selectedCommune, selectedCommuneInfo } = resolveSelection(
    level,
    shownDetail,
    search.commune,
  );

  const {
    region,
    departements: regionDepartements,
    owned: regionOwned,
  } = resolveRegion(level, summary);

  const levelTitle = levelTitleOf(level);
  const statusLine = statusLineFor({
    level,
    summary,
    region,
    regionDepartements,
    regionOwned,
    shownDetail,
    detailPending: detailQuery.isPending,
  });

  const isEmptyNational = isEmptyAtlas(summary);

  // Le contenu suit le niveau immédiatement : seuls le cadre et les fantômes
  // sont transitoires.
  const { outline, entities } = mapContentFor(level, summary, shownDetail);
  const overseasGroups = overseasGroupsFor(level, summary);
  const mapFrame = mapFrameFor(level, summary);
  const displayedViewBox = displayedViewBoxFor(transition, viewBoxState, summary);

  // Le cadre de référence des gestes : celui que le niveau affiche — le
  // recadrage de l'entité ouverte, jamais la France entière. C'est lui que
  // « Recentrer la carte » restaure, et lui qui borne le glissement : sortir de
  // ce cadre montrerait des zones que le niveau ne dessine pas.
  const levelBaseViewBox = baseViewBoxFor(level, summary);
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

  useAtlasMapGesture({
    svgRef: mapSvgRef,
    baseViewBox: levelBaseViewBox,
    ready: mapReady,
    zoomRun,
    gestureRun,
    replayEntityAction,
    setTransition,
    setMapDisplaced,
    setViewBoxState,
  });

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
      <AtlasLevelHeader
        levelTitle={levelTitle}
        levelTitleRef={levelTitleRef}
        statusLine={statusLine}
      />

      {summaryQuery.isPending ? <AtlasSummaryLoading /> : null}

      {summaryQuery.isError ? (
        <AtlasQueryError error={summaryQuery.error} onRetry={() => void summaryQuery.refetch()} />
      ) : null}

      {isEmptyNational ? (
        <p className="rounded-sheet border border-veil bg-cabinet-raised p-5 text-sm leading-relaxed text-vellum/70">
          {ATLAS_ROOM.emptyNational}
        </p>
      ) : null}

      {hasLoadedLevel(summary) ? (
        <AtlasLoadedLevel
          view={{
            level,
            summary,
            transition,
            entities,
            outline,
            mapFrame,
            displayedViewBox,
            overseasGroups,
            region,
            regionDepartements,
            shownDetail,
            selectedCommune,
            selectedCommuneInfo,
            detailError: detailQuery.error,
          }}
          actions={{
            svgRef: mapSvgRef,
            onOpenDepartement: openDepartement,
            onOpenRegion: openRegion,
            onSelectCommune: toggleCommune,
            onRetryDetail: () => void detailQuery.refetch(),
            hasHistory: history.length > 0,
            backLabel: backLabelFor(parent),
            onBack: goBack,
            mapDisplaced,
            onRecenter: recenterMap,
          }}
        />
      ) : null}
    </div>
  );
}
