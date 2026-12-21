import type {
  AtlasCommune,
  AtlasDepartementDetail,
  AtlasSummary,
  AtlasSummaryDepartement,
  AtlasSummaryRegion,
} from '@hexamap/shared';
import { Link } from '@tanstack/react-router';
import type { Ref } from 'react';
import { ATLAS_ROOM } from '../content/atlas';
import { atlasErrorMessage } from '../lib/atlas';
import type {
  AtlasLevel,
  AtlasTransition,
  MapEntity,
  MapFrame,
  MapOutline,
  OpenDepartement,
  OpenRegion,
  OverseasGroup,
} from '../lib/atlas-view';
import { FRANCE_VIEWBOX } from '../lib/france-outline';
import { backButtonClass, linkClass, retryButtonClass } from './atlas-classes';
import { AtlasMap, OverseasInsets } from './atlas-map';
import { ObjectivePanel } from './atlas-objective';
import { DepartementTable, NationalTable, RegionTable } from './atlas-tables';

interface AtlasLevelHeaderProps {
  hasHistory: boolean;
  backLabel: string;
  levelTitle: string;
  levelTitleRef: Ref<HTMLHeadingElement>;
  statusLine: string;
  mapDisplaced?: boolean;
  onRecenter?: () => void;
  onBack: () => void;
}

/** L'en-tête du niveau : le retour et le recentrage alignés, le titre, l'état. */
export function AtlasLevelHeader({
  hasHistory,
  backLabel,
  levelTitle,
  levelTitleRef,
  statusLine,
  mapDisplaced = false,
  onRecenter,
  onBack,
}: AtlasLevelHeaderProps) {
  const showRecenter = mapDisplaced && onRecenter !== undefined;
  return (
    <div className="space-y-3">
      {hasHistory || showRecenter ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {hasHistory ? (
            <button type="button" onClick={onBack} className={backButtonClass}>
              {backLabel}
            </button>
          ) : null}
          {showRecenter ? (
            <button type="button" onClick={onRecenter} className={`${retryButtonClass} ml-auto`}>
              {ATLAS_ROOM.recenterMap}
            </button>
          ) : null}
        </div>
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
  );
}

/** Le résumé n'est pas encore là : la carte vide tient la place. */
export function AtlasSummaryLoading() {
  return (
    <div className="space-y-6">
      <AtlasMap viewBox={FRANCE_VIEWBOX} frame="metropole" entities={[]} />
      <p className="text-sm text-vellum/70">{ATLAS_ROOM.loadingSummary}</p>
    </div>
  );
}

/** La même surface d'erreur pour le résumé et pour le détail d'un département. */
export function AtlasQueryError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className="space-y-4 rounded-sheet border border-danger/45 bg-danger/10 p-5 md:p-6">
      <p role="alert" className="text-sm text-vellum">
        {atlasErrorMessage(error)}
      </p>
      <button type="button" onClick={onRetry} className={retryButtonClass}>
        {ATLAS_ROOM.retry}
      </button>
    </div>
  );
}

/** Tout ce qu'un niveau affiche, déjà résolu par `AtlasBoard`. */
export interface AtlasLevelView {
  level: AtlasLevel;
  summary: AtlasSummary;
  transition: AtlasTransition | null;
  entities: readonly MapEntity[];
  outline: MapOutline | null;
  mapFrame: MapFrame;
  displayedViewBox: string;
  overseasGroups: readonly OverseasGroup[];
  region: AtlasSummaryRegion | undefined;
  regionDepartements: readonly AtlasSummaryDepartement[];
  shownDetail: AtlasDepartementDetail | undefined;
  selectedCommune: string | null;
  selectedCommuneInfo: AtlasCommune | undefined;
  detailError: Error | null;
}

/** Les actions d'un niveau : carte, tables et reprise sur erreur. */
export interface AtlasLevelActions {
  svgRef: Ref<SVGSVGElement>;
  onOpenDepartement: (departement: OpenDepartement) => void;
  onOpenRegion: (region: OpenRegion) => void;
  onSelectCommune: (code: string) => void;
  onRetryDetail: () => void;
}

/** Le niveau chargé : la carte, ses encarts, et la table du niveau. */
export function AtlasLoadedLevel({
  view,
  actions,
}: {
  view: AtlasLevelView;
  actions: AtlasLevelActions;
}) {
  const { level } = view;
  return (
    <div className="space-y-6">
      <ObjectivePanel summary={view.summary} onOpenDepartement={actions.onOpenDepartement} />

      <p className="text-xs text-vellum/60">{ATLAS_ROOM.gestureHint}</p>

      <AtlasMap
        svgRef={actions.svgRef}
        viewBox={view.displayedViewBox}
        frame={view.mapFrame}
        entities={view.entities}
        outline={view.outline}
        ghosts={view.transition?.ghosts ?? []}
        ghostOutline={view.transition?.ghostOutline ?? null}
        onOpenDepartement={actions.onOpenDepartement}
        onOpenRegion={actions.onOpenRegion}
        onSelectCommune={level.kind === 'departement' ? actions.onSelectCommune : undefined}
        selectedCommune={level.kind === 'departement' ? view.selectedCommune : null}
      />

      {view.overseasGroups.length > 0 ? (
        <OverseasInsets
          groups={view.overseasGroups}
          onOpenDepartement={actions.onOpenDepartement}
          onOpenRegion={actions.onOpenRegion}
        />
      ) : null}

      {level.kind === 'national' ? (
        <NationalTable
          summary={view.summary}
          onOpen={actions.onOpenDepartement}
          onOpenRegion={actions.onOpenRegion}
        />
      ) : null}

      {level.kind === 'region' ? (
        <AtlasRegionLevel
          region={view.region}
          departements={view.regionDepartements}
          onOpen={actions.onOpenDepartement}
        />
      ) : null}

      {level.kind === 'departement' ? (
        <AtlasDepartementLevel
          error={view.detailError}
          detail={view.shownDetail}
          selectedCommune={view.selectedCommune}
          selectedCommuneInfo={view.selectedCommuneInfo}
          onRetry={actions.onRetryDetail}
          onSelect={actions.onSelectCommune}
        />
      ) : null}
    </div>
  );
}

interface AtlasRegionLevelProps {
  region: AtlasSummaryRegion | undefined;
  departements: readonly AtlasSummaryDepartement[];
  onOpen: (departement: OpenDepartement) => void;
}

/** Le niveau région : une région inconnue ou vide laisse son message. */
function AtlasRegionLevel({ region, departements, onOpen }: AtlasRegionLevelProps) {
  if (region === undefined || departements.length === 0) {
    return (
      <p className="rounded-sheet border border-veil bg-cabinet-raised p-5 text-sm leading-relaxed text-vellum/70">
        {ATLAS_ROOM.emptyRegion}
      </p>
    );
  }
  return <RegionTable departements={departements} onOpen={onOpen} />;
}

interface AtlasDepartementLevelProps {
  error: Error | null;
  detail: AtlasDepartementDetail | undefined;
  selectedCommune: string | null;
  selectedCommuneInfo: AtlasCommune | undefined;
  onRetry: () => void;
  onSelect: (code: string) => void;
}

/** Le niveau département : erreur, chargement, vide, puis la table des communes. */
function AtlasDepartementLevel({
  error,
  detail,
  selectedCommune,
  selectedCommuneInfo,
  onRetry,
  onSelect,
}: AtlasDepartementLevelProps) {
  if (error !== null) return <AtlasQueryError error={error} onRetry={onRetry} />;

  if (detail === undefined) {
    return (
      <div aria-busy="true" className="space-y-3">
        <p className="text-sm text-vellum/70">{ATLAS_ROOM.loadingDepartement}</p>
      </div>
    );
  }

  if (detail.communes.length === 0) {
    return (
      <p className="rounded-sheet border border-veil bg-cabinet-raised p-5 text-sm leading-relaxed text-vellum/70">
        {ATLAS_ROOM.emptyDepartement}
      </p>
    );
  }

  return (
    <>
      {selectedCommuneInfo === undefined ? null : (
        <p
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-sheet border border-brass/40 bg-cabinet-raised px-4 py-3 text-sm text-vellum/80"
        >
          <span>
            {ATLAS_ROOM.selectedCommune(selectedCommuneInfo.nom, selectedCommuneInfo.ownedCards)}
          </span>
          <Link
            to="/collection"
            search={{ commune: selectedCommuneInfo.codeInsee }}
            className={`${linkClass} font-mono text-xs uppercase tracking-[0.14em]`}
          >
            {ATLAS_ROOM.cadastreLink}
          </Link>
        </p>
      )}
      <DepartementTable detail={detail} selectedCommune={selectedCommune} onSelect={onSelect} />
    </>
  );
}
