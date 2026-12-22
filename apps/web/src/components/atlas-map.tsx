import type { Ref } from 'react';
import { ATLAS_ROOM } from '../content/atlas';
import {
  entityPaint,
  entityPointerClass,
  type MapEntity,
  type MapFrame,
  type MapOutline,
  mapEntityHandler,
  type OpenDepartement,
  type OpenRegion,
  type OverseasGroup,
} from '../lib/atlas-view';
import { FRANCE_CORSICA_PATH, FRANCE_MAINLAND_PATH } from '../lib/france-outline';
import { mapControlButtonClass } from './atlas-classes';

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
        entities.map((entity) => (
          <MapEntityPath
            key={entity.key}
            entity={entity}
            selected={entity.kind === 'commune' && entity.code === selectedCommune}
            onOpenDepartement={onOpenDepartement}
            onOpenRegion={onOpenRegion}
            onSelectCommune={onSelectCommune}
          />
        ))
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

interface MapEntityPathProps {
  entity: MapEntity;
  selected: boolean;
  onOpenDepartement?: (departement: OpenDepartement) => void;
  onOpenRegion?: (region: OpenRegion) => void;
  onSelectCommune?: (code: string) => void;
}

/** Un tracé cliquable de la carte, peint selon sa possession et sa sélection. */
function MapEntityPath({
  entity,
  selected,
  onOpenDepartement,
  onOpenRegion,
  onSelectCommune,
}: MapEntityPathProps) {
  const paint = entityPaint(entity, selected);
  const handler = mapEntityHandler(entity, onOpenDepartement, onOpenRegion, onSelectCommune);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: le SVG est aria-hidden et purement décoratif ; l'ouverture de l'entité est doublée par le bouton de la table équivalente, seul chemin accessible.
    <path
      d={entity.pathD}
      data-entity-code={entity.code}
      data-entity-kind={entity.kind}
      data-possession={entity.possessed ? 'true' : 'false'}
      data-selected={selected ? 'true' : undefined}
      fillOpacity={paint.fillOpacity}
      strokeWidth={paint.strokeWidth}
      vectorEffect="non-scaling-stroke"
      onClick={handler}
      className={`${paint.fillClass} ${paint.strokeClass} transition-[fill-opacity,stroke] duration-300 motion-reduce:transition-none ${entityPointerClass(handler, entity.kind)}`}
    />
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
  /** Un niveau parent existe : le bouton de retour est proposé avec la carte. */
  hasHistory?: boolean;
  /** Libellé du bouton de retour (« Revenir à la France entière », « Revenir à … »). */
  backLabel?: string;
  onBack?: () => void;
  /** La carte a été déplacée : « Recentrer la carte » revient au cadre du niveau. */
  mapDisplaced?: boolean;
  onRecenter?: () => void;
}

export function AtlasMap({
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
  hasHistory = false,
  backLabel = '',
  onBack,
  mapDisplaced = false,
  onRecenter,
}: AtlasMapProps) {
  const showRecenter = mapDisplaced && onRecenter !== undefined;
  return (
    <figure className="rounded-sheet border border-veil bg-cabinet-sunk p-3 md:p-6">
      {hasHistory || showRecenter ? (
        <div className="mb-3 flex flex-nowrap items-center gap-2">
          {hasHistory && onBack !== undefined ? (
            <button type="button" onClick={onBack} className={mapControlButtonClass}>
              {backLabel}
            </button>
          ) : null}
          {showRecenter ? (
            <button type="button" onClick={onRecenter} className={mapControlButtonClass}>
              {ATLAS_ROOM.recenterMap}
            </button>
          ) : null}
        </div>
      ) : null}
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
    </figure>
  );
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
export function OverseasInsets({ groups, onOpenDepartement, onOpenRegion }: OverseasInsetsProps) {
  return (
    <section className="rounded-sheet border border-veil/60 p-3">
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
