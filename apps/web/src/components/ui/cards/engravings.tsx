import { communeVignette } from '../../../lib/commune-vignette';

interface EngravingProps {
  className?: string;
}

const BASE = 'plate-art pointer-events-none absolute inset-0 h-full w-full text-ink';

/**
 * Les quatre gravures des planches (DESIGN_SYSTEM.md §7.2).
 *
 * Elles vivent dans un seul module parce que la planche compacte et le Cartel
 * rendent **la même** gravure : deux dessins divergeraient à la première
 * retouche. Les internes d'un `<svg>` sont hors budget DOM (§7.5) : c'est là
 * que se joue la matière. Aucun aléatoire au rendu, aucun appel réseau.
 */

const CONTOURS: Array<[number, number]> = [
  [7, 5],
  [11, 8],
  [15, 11],
  [19, 14],
  [23, 17],
  [27, 20],
  [31, 23],
  [35, 26],
];

const COMPASS_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
const COMPASS_TICKS = [0, 15, 30, 60, 75, 105, 120, 150, 165, 195, 210, 240, 255, 285, 300, 330];

/** Marges d'imprimeur du Spécimen. Typé : une destructuration de tuple non typé rendrait `x | undefined`. */
const PRINTER_MARKS: Array<[number, number]> = [
  [6, 34],
  [94, 58],
  [6, 92],
  [94, 122],
];

/** Plots du tracé de la voie, même raison de typage. */
const ROAD_PLOTS: Array<[number, number]> = [
  [18, 123],
  [33, 112],
  [49, 105],
  [66, 100],
  [82, 91],
];

/** Les trois villes de la planche topographique, typées pour la même raison. */
const REGION_CITIES: Array<[number, number]> = [
  [22, 46],
  [58, 38],
  [68, 78],
];

function around(cx: number, cy: number, radius: number, angle: number) {
  const radians = (angle * Math.PI) / 180;
  return {
    x: cx + radius * Math.sin(radians),
    y: cy - radius * Math.cos(radians),
  };
}

/**
 * La gravure de la planche Monument (DESIGN_SYSTEM.md §7.8) : un fronton sur
 * colonnes, posé sur une ligne de sol, dans la même encre que les quatre
 * gravures géographiques. Purement décorative, aucun aléatoire, aucun réseau.
 */
export function MonumentEngraving({ className = '' }: EngravingProps) {
  return (
    <svg
      aria-hidden="true"
      className={`${BASE} ${className}`}
      viewBox="0 0 100 140"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      opacity="0.42"
    >
      <path
        d="M0 118H100M0 126H100M0 134H100"
        stroke="currentColor"
        strokeWidth="0.35"
        strokeOpacity="0.3"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M22 116V58l28-22 28 22v58M18 116h64M14 58h72M22 58l28 22 28-22M50 36v80"
        stroke="currentColor"
        strokeWidth="0.8"
        strokeOpacity="0.7"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M32 74v42M42 66v50M58 66v50M68 74v42M22 66h56M26 92h48M26 102h48"
        stroke="currentColor"
        strokeWidth="0.5"
        strokeOpacity="0.55"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M50 14l4 8 8 2-6 6 2 8-8-4-8 4 2-8-6-6 8-2z"
        stroke="currentColor"
        strokeWidth="0.5"
        strokeOpacity="0.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function RegionEngraving({ className = '' }: EngravingProps) {
  return (
    <svg
      aria-hidden="true"
      className={`${BASE} ${className}`}
      viewBox="0 0 100 140"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      opacity="0.42"
    >
      <defs>
        <pattern id="region-sea" width="6" height="5" patternUnits="userSpaceOnUse">
          <path
            d="M0 2.5 Q1.5 1 3 2.5 T6 2.5"
            stroke="currentColor"
            strokeWidth="0.45"
            strokeOpacity="0.6"
          />
        </pattern>
        <pattern
          id="region-hatch"
          width="3.6"
          height="3.6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <path d="M0 0 V3.6" stroke="currentColor" strokeWidth="0.4" strokeOpacity="0.45" />
        </pattern>
      </defs>

      {/* Graticule : dix méridiens et sept parallèles. */}
      <path
        d="M0 18H100M0 36H100M0 54H100M0 72H100M0 90H100M0 108H100M0 124H100M14 0V140M28 0V140M42 0V140M56 0V140M70 0V140M84 0V140"
        stroke="currentColor"
        strokeWidth="0.3"
        strokeOpacity="0.32"
        vectorEffect="non-scaling-stroke"
      />

      {/* Courbes de niveau, décalées autour d'un sommet. */}
      {CONTOURS.map(([rx, ry], index) => (
        <ellipse
          key={`contour-${rx}`}
          cx={42 - index * 0.4}
          cy={64 + index * 0.5}
          rx={rx}
          ry={ry}
          transform={`rotate(${-8 + index * 0.6} 42 64)`}
          stroke="currentColor"
          strokeWidth={0.55 - index * 0.02}
          strokeOpacity={0.62 - index * 0.05}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <path d="M38 65 l4 -6 4 6 z" fill="currentColor" fillOpacity="0.45" />

      {/* La côte et sa hachure marine. */}
      <path
        d="M-4 112 C 14 104, 30 118, 48 112 S 78 100, 104 110 L104 144 L-4 144 Z"
        fill="url(#region-sea)"
        fillOpacity="0.75"
      />
      <path
        d="M-4 112 C 14 104, 30 118, 48 112 S 78 100, 104 110"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeOpacity="0.8"
        vectorEffect="non-scaling-stroke"
      />
      {[8, 18, 28, 38, 48, 58, 68, 78, 88, 97].map((x, index) => (
        <path
          key={`coast-${x}`}
          d={`M${x} ${116 + Math.sin(index) * 1.5} l2 -4`}
          stroke="currentColor"
          strokeWidth="0.4"
          strokeOpacity="0.5"
        />
      ))}

      {/* Trois villes : un point, son faubourg, sa couronne. */}
      {REGION_CITIES.map(([cx, cy]) => (
        <g key={`city-${cx}-${cy}`}>
          <circle cx={cx} cy={cy} r="1.3" fill="currentColor" fillOpacity="0.85" />
          <circle
            cx={cx}
            cy={cy}
            r="3"
            stroke="currentColor"
            strokeWidth="0.4"
            strokeOpacity="0.6"
          />
          <circle
            cx={cx}
            cy={cy}
            r="4.6"
            stroke="currentColor"
            strokeWidth="0.3"
            strokeOpacity="0.35"
            strokeDasharray="1 2"
          />
        </g>
      ))}

      {/* Rose des vents à huit branches, cercles et graduation. */}
      <g stroke="currentColor" strokeWidth="0.4" strokeOpacity="0.7">
        <circle cx="78" cy="100" r="14" />
        <circle cx="78" cy="100" r="9" />
        <circle cx="78" cy="100" r="3.2" />
        {COMPASS_TICKS.map((angle) => {
          const outer = around(78, 100, 14, angle);
          const inner = around(78, 100, 12, angle);
          return (
            <path
              key={`tick-${angle}`}
              d={`M${inner.x.toFixed(2)} ${inner.y.toFixed(2)} L${outer.x.toFixed(
                2,
              )} ${outer.y.toFixed(2)}`}
              strokeWidth="0.3"
            />
          );
        })}
        {COMPASS_ANGLES.map((angle) => {
          const radius = angle % 90 === 0 ? 12 : 8;
          const tip = around(78, 100, radius, angle);
          const left = around(78, 100, 2, angle - 90);
          const right = around(78, 100, 2, angle + 90);
          return (
            <path
              key={`point-${angle}`}
              d={`M78 100 L${left.x.toFixed(2)} ${left.y.toFixed(2)} L${tip.x.toFixed(
                2,
              )} ${tip.y.toFixed(2)} L${right.x.toFixed(2)} ${right.y.toFixed(2)} Z`}
              fill="currentColor"
              fillOpacity={angle % 90 === 0 ? 0.4 : 0.18}
              strokeWidth="0.25"
            />
          );
        })}
      </g>

      {/* Échelle graduée, en bas à gauche. */}
      <g stroke="currentColor" strokeWidth="0.4" strokeOpacity="0.7">
        {[0, 1, 2, 3].map((index) => (
          <rect
            key={`scale-${index}`}
            x={7 + index * 7}
            y="131"
            width="7"
            height="3"
            fill="currentColor"
            fillOpacity={index % 2 === 0 ? 0.32 : 0.08}
          />
        ))}
        {[7, 14, 21, 28, 35].map((x) => (
          <path key={`scale-tick-${x}`} d={`M${x} 131 V128`} />
        ))}
      </g>

      {/* Cartouche de coordonnées. */}
      <g stroke="currentColor" strokeWidth="0.4" strokeOpacity="0.55">
        <rect x="7" y="96" width="27" height="16" fill="currentColor" fillOpacity="0.05" />
        <path d="M7 102 H22 M7 106 H18 M24 96 V112" />
        <path d="M27 104 l3 -2 v4 z" fill="currentColor" fillOpacity="0.35" stroke="none" />
      </g>

      {/* Hachure du relief au nord-est, pour la matière. */}
      <path d="M62 8 h30 v20 h-30 z" fill="url(#region-hatch)" fillOpacity="0.5" stroke="none" />
    </svg>
  );
}

export function DepartementEngraving({ className = '' }: EngravingProps) {
  return (
    <svg
      aria-hidden="true"
      className={`${BASE} ${className}`}
      viewBox="0 0 100 140"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      opacity="0.42"
    >
      <defs>
        <pattern
          id="dept-hatch"
          width="3.4"
          height="3.4"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <path d="M0 0 V3.4" stroke="currentColor" strokeWidth="0.4" strokeOpacity="0.5" />
        </pattern>
        <pattern
          id="dept-hatch-alt"
          width="3.4"
          height="3.4"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-45)"
        >
          <path d="M0 0 V3.4" stroke="currentColor" strokeWidth="0.35" strokeOpacity="0.4" />
        </pattern>
      </defs>

      {/* Couronne à trois pointes. */}
      <g stroke="currentColor" strokeWidth="0.5" strokeOpacity="0.7">
        <path
          d="M38 22 L42 12 L46 18 L50 8 L54 18 L58 12 L62 22 Z"
          fill="currentColor"
          fillOpacity="0.16"
        />
        <path d="M38 22 H62" />
        <circle cx="42" cy="11" r="1" fill="currentColor" fillOpacity="0.5" />
        <circle cx="50" cy="7" r="1.1" fill="currentColor" fillOpacity="0.5" />
        <circle cx="58" cy="11" r="1" fill="currentColor" fillOpacity="0.5" />
      </g>

      {/* L'écu : champ hachuré, chef, chevron, filet intérieur. */}
      <path
        d="M50 24 L86 36 V71 C86 89 69 99 50 108 C31 99 14 89 14 71 V36 Z"
        fill="url(#dept-hatch)"
        fillOpacity="0.55"
        stroke="currentColor"
        strokeWidth="0.8"
        strokeOpacity="0.75"
      />
      <path
        d="M14 36 L86 36 V44 L50 57 L14 44 Z"
        fill="url(#dept-hatch-alt)"
        fillOpacity="0.45"
        stroke="currentColor"
        strokeWidth="0.5"
        strokeOpacity="0.55"
      />
      <path
        d="M18 66 L50 46 L82 66 L82 76 L50 56 L18 76 Z"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="0.45"
        strokeOpacity="0.5"
      />
      <path
        d="M50 30 L80 40 V70 C80 85 66 93 50 101 C34 93 20 85 20 70 V40 Z"
        stroke="currentColor"
        strokeWidth="0.35"
        strokeOpacity="0.5"
        strokeDasharray="1 1.4"
      />
      <path
        d="M50 33 L50 100 M30 62 L70 62"
        stroke="currentColor"
        strokeWidth="0.25"
        strokeOpacity="0.35"
      />

      {/* Lambrequins : volutes symétriques. */}
      <g stroke="currentColor" strokeWidth="0.55" strokeOpacity="0.65">
        <path d="M14 38 C 4 42, 4 54, 12 57 C 5 60, 7 71, 16 72" />
        <path d="M14 46 C 8 48, 8 54, 13 56" />
        <path d="M86 38 C 96 42, 96 54, 88 57 C 95 60, 93 71, 84 72" />
        <path d="M86 46 C 92 48, 92 54, 87 56" />
      </g>

      {/* Banderole de devise, avec ses plis. */}
      <g stroke="currentColor" strokeWidth="0.5" strokeOpacity="0.6">
        <path d="M22 112 H78 L74 119 H26 Z" fill="currentColor" fillOpacity="0.08" />
        <path
          d="M22 112 L16 108 V116 Z M78 112 L84 108 V116 Z"
          fill="currentColor"
          fillOpacity="0.2"
        />
        <path d="M30 115.5 H70" strokeDasharray="2 1.5" />
      </g>

      {/* Deux tenants simplifiés, colonnes fleuronnées. */}
      <g stroke="currentColor" strokeWidth="0.45" strokeOpacity="0.5">
        <path d="M8 88 V120 M4 94 H12 M4 114 H12" />
        <path d="M92 88 V120 M88 94 H96 M88 114 H96" />
        <path d="M8 86 l-2 -3 l2 -3 l2 3 z" fill="currentColor" fillOpacity="0.3" />
        <path d="M92 86 l-2 -3 l2 -3 l2 3 z" fill="currentColor" fillOpacity="0.3" />
      </g>
    </svg>
  );
}

export function CommuneEngraving({
  refCode,
  className = '',
}: EngravingProps & { refCode: string }) {
  const vignette = communeVignette(refCode);
  const { orb, buildings, trees, river, riverBank, fields, birds, steeple } = vignette;

  return (
    <svg
      aria-hidden="true"
      className={`${BASE} ${className}`}
      viewBox="0 0 100 66"
      preserveAspectRatio="xMidYMax slice"
      fill="none"
    >
      <defs>
        <pattern
          id="commune-sky"
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <path d="M0 0 V5" stroke="currentColor" strokeWidth="0.35" strokeOpacity="0.35" />
        </pattern>
      </defs>

      {/* Ciel hachuré, soleil rayonnant, deux oiseaux. */}
      <rect width="100" height="44" fill="url(#commune-sky)" fillOpacity="0.5" />
      <g stroke="currentColor" strokeWidth="0.45" strokeOpacity="0.6">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => {
          const inner = around(orb.cx, orb.cy, orb.r + 2.2, angle);
          const outer = around(orb.cx, orb.cy, orb.r + 5.4, angle);
          return (
            <path
              key={`ray-${angle}`}
              d={`M${inner.x.toFixed(2)} ${inner.y.toFixed(2)} L${outer.x.toFixed(
                2,
              )} ${outer.y.toFixed(2)}`}
            />
          );
        })}
        <circle cx={orb.cx} cy={orb.cy} r={orb.r} fill="currentColor" fillOpacity="0.32" />
        <circle cx={orb.cx} cy={orb.cy} r={orb.r * 0.55} fill="currentColor" fillOpacity="0.28" />
      </g>
      {birds.map((bird) => (
        <path
          key={bird}
          d={bird}
          stroke="currentColor"
          strokeWidth="0.5"
          strokeOpacity="0.55"
          fill="none"
        />
      ))}

      {/* Trois plans de collines. */}
      <path
        d={vignette.ridges}
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="0.5"
        strokeOpacity="0.55"
      />
      <path
        d={vignette.hills}
        fill="currentColor"
        fillOpacity="0.1"
        stroke="currentColor"
        strokeWidth="0.4"
        strokeOpacity="0.4"
      />

      {/* Le village : neuf à douze bâtiments, toits, cheminées, fenêtres. */}
      {buildings.map((building) => {
        const base = 54;
        const left = building.x;
        const right = building.x + building.w;
        const top = base - building.h;
        const roofTop = top - building.roof;
        const house = building.roof
          ? `M${left.toFixed(1)} ${base} L${left.toFixed(1)} ${top.toFixed(
              1,
            )} L${(left + building.w / 2).toFixed(1)} ${roofTop.toFixed(1)} L${right.toFixed(
              1,
            )} ${top.toFixed(1)} L${right.toFixed(1)} ${base} Z`
          : `M${left.toFixed(1)} ${base} L${left.toFixed(1)} ${top.toFixed(
              1,
            )} L${right.toFixed(1)} ${top.toFixed(1)} L${right.toFixed(1)} ${base} Z`;
        return (
          <g key={`house-${left.toFixed(1)}-${top.toFixed(1)}`}>
            <path
              d={house}
              fill="currentColor"
              fillOpacity={building.h > 9 ? 0.42 : 0.32}
              stroke="currentColor"
              strokeWidth="0.5"
              strokeOpacity="0.8"
            />
            {building.chimney ? (
              <rect
                x={left + building.w * 0.62}
                y={roofTop + 0.4}
                width="1.2"
                height={Math.max(1.6, building.roof * 0.7)}
                fill="currentColor"
                fillOpacity="0.55"
              />
            ) : null}
            {Array.from(
              { length: building.windows },
              (_, window) => left + 1 + window * (building.w / (building.windows + 0.4)),
            ).map((windowX) => (
              <rect
                key={`window-${windowX.toFixed(2)}`}
                x={windowX}
                y={top + building.h * 0.32}
                width={building.w * 0.16}
                height={building.w * 0.2}
                fill="currentColor"
                fillOpacity="0.22"
                stroke="currentColor"
                strokeWidth="0.25"
                strokeOpacity="0.45"
              />
            ))}
          </g>
        );
      })}

      {/* Le clocher, sa flèche et sa croix. */}
      <g stroke="currentColor" strokeWidth="0.55" strokeOpacity="0.85">
        <rect
          x={steeple.x}
          y={54 - steeple.height}
          width={steeple.width}
          height={steeple.height}
          fill="currentColor"
          fillOpacity="0.3"
        />
        <path
          d={`M${steeple.x - 0.8} ${54 - steeple.height} L${steeple.x + steeple.width / 2} ${
            54 - steeple.height - steeple.width * 1.7
          } L${steeple.x + steeple.width + 0.8} ${54 - steeple.height} Z`}
          fill="currentColor"
          fillOpacity="0.5"
        />
        <path
          d={`M${steeple.x + steeple.width / 2} ${
            54 - steeple.height - steeple.width * 1.7
          } v-4 M${steeple.x + steeple.width / 2 - 1.1} ${
            54 - steeple.height - steeple.width * 1.7 - 2.4
          } h2.2`}
          strokeWidth="0.6"
        />
        <path
          d={`M${steeple.x + steeple.width / 2} ${54 - steeple.height + 2} v3`}
          strokeWidth="0.45"
          strokeOpacity="0.6"
        />
      </g>

      {/* Trois arbres. */}
      {trees.map((tree) => (
        <g key={`tree-${tree.x}-${tree.r}`} stroke="currentColor" strokeWidth="0.45">
          <path d={`M${tree.x} ${54} v${-tree.r * 1.4}`} strokeOpacity="0.6" />
          <circle
            cx={tree.x}
            cy={54 - tree.r * 1.7}
            r={tree.r}
            fill="currentColor"
            fillOpacity="0.18"
            strokeOpacity="0.55"
          />
          <path
            d={`M${tree.x} ${54 - tree.r * 1.7} l${-tree.r * 0.6} ${-tree.r * 0.3} M${tree.x} ${
              54 - tree.r * 1.7
            } l${tree.r * 0.6} ${-tree.r * 0.35}`}
            strokeOpacity="0.4"
          />
        </g>
      ))}

      {/* Les champs labourés du premier plan, sous la rivière. */}
      {fields.map((field) => (
        <path key={field} d={field} stroke="currentColor" strokeWidth="0.35" strokeOpacity="0.38" />
      ))}

      {/* La rivière et ses deux rives. */}
      <path d={river} stroke="currentColor" strokeWidth="0.55" strokeOpacity="0.55" fill="none" />
      <path d={riverBank} stroke="currentColor" strokeWidth="0.4" strokeOpacity="0.4" fill="none" />
      {[14, 34, 54, 74, 90].map((x) => (
        <path
          key={`ripple-${x}`}
          d={`M${x} 61 q2 -1 4 0`}
          stroke="currentColor"
          strokeWidth="0.35"
          strokeOpacity="0.35"
        />
      ))}

      {/* Ligne de sol. */}
      <path d="M0 54 H100" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.6" />
    </svg>
  );
}

export function RueEngraving({ className = '' }: EngravingProps) {
  return (
    <svg
      aria-hidden="true"
      className={`${BASE} ${className}`}
      viewBox="0 0 100 140"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      opacity="0.42"
    >
      <defs>
        <pattern
          id="rue-hatch"
          width="3.2"
          height="3.2"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <path d="M0 0 V3.2" stroke="currentColor" strokeWidth="0.35" strokeOpacity="0.4" />
        </pattern>
      </defs>

      {/* Double filet de tête et son fleuron. */}
      <g stroke="currentColor" strokeWidth="0.6" strokeOpacity="0.7">
        <path d="M7 11 H93" />
        <path d="M7 14 H93" strokeWidth="0.35" />
      </g>
      <path
        d="M50 9.4 l2.6 2.6 -2.6 2.6 -2.6 -2.6 z"
        fill="currentColor"
        fillOpacity="0.5"
        stroke="currentColor"
        strokeWidth="0.3"
      />
      <circle cx="50" cy="12" r="4.2" stroke="currentColor" strokeWidth="0.3" strokeOpacity="0.5" />

      {/* Coin corné. */}
      <path d="M86 0 L100 0 L100 15 Z" fill="currentColor" fillOpacity="0.12" />
      <path d="M86 0 L100 15" stroke="currentColor" strokeWidth="0.5" strokeOpacity="0.6" />
      <path d="M88 1.6 L98.6 12.2" stroke="currentColor" strokeWidth="0.3" strokeOpacity="0.35" />

      {/* Marques d'imprimeur en marge. */}
      {PRINTER_MARKS.map(([x, y]) => (
        <g key={`mark-${x}-${y}`} stroke="currentColor" strokeWidth="0.4" strokeOpacity="0.55">
          <path d={`M${x - 3} ${y} H${x + 3} M${x} ${y - 3} V${y + 3}`} />
        </g>
      ))}

      {/* Numéro de série : six barres graduées. */}
      <g stroke="currentColor" strokeWidth="0.5" strokeOpacity="0.55">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <path
            key={`serial-bar-${index}`}
            d={`M${8 + index * 3.4} 20 v${index % 2 === 0 ? 4 : 2.4}`}
          />
        ))}
      </g>

      {/* Tampon circulaire de la maison. */}
      <g stroke="currentColor" strokeWidth="0.5" strokeOpacity="0.6">
        <circle cx="73" cy="42" r="15" />
        <circle cx="73" cy="42" r="11.6" strokeDasharray="1 1.6" />
        <circle cx="73" cy="42" r="4.4" />
        {COMPASS_TICKS.map((angle) => {
          const outer = around(73, 42, 15, angle);
          const inner = around(73, 42, 13.4, angle);
          return (
            <path
              key={`stamp-${angle}`}
              d={`M${inner.x.toFixed(2)} ${inner.y.toFixed(2)} L${outer.x.toFixed(
                2,
              )} ${outer.y.toFixed(2)}`}
              strokeWidth="0.35"
            />
          );
        })}
        <path d="M73 38.4 l2.4 3.2 -2.4 3.2 -2.4 -3.2 z" fill="currentColor" fillOpacity="0.35" />
      </g>

      {/* Le tracé pointillé de la voie et ses plots. */}
      <path
        d="M6 126 C 26 118, 38 106, 52 104 S 82 94, 96 78"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeOpacity="0.7"
        strokeDasharray="1 3"
        strokeLinecap="round"
      />
      {ROAD_PLOTS.map(([x, y]) => (
        <rect
          key={`plot-${x}-${y}`}
          x={x - 1}
          y={y - 1}
          width="2"
          height="2"
          fill="currentColor"
          fillOpacity="0.6"
          stroke="currentColor"
          strokeWidth="0.25"
        />
      ))}

      {/* Parcellaire de la voie : deux îlots hachurés. */}
      <path
        d="M14 96 h18 v12 h-18 z"
        fill="url(#rue-hatch)"
        fillOpacity="0.5"
        stroke="currentColor"
        strokeWidth="0.3"
        strokeOpacity="0.4"
      />
      <path
        d="M62 112 h20 v10 h-20 z"
        fill="url(#rue-hatch)"
        fillOpacity="0.35"
        stroke="currentColor"
        strokeWidth="0.3"
        strokeOpacity="0.35"
      />

      {/* Signature à la plume. */}
      <g stroke="currentColor" strokeLinecap="round">
        <path
          d="M24 76 C 32 70, 38 80, 46 74 S 60 68, 68 75 C 72 78, 70 82, 66 81"
          strokeWidth="1"
          strokeOpacity="0.65"
        />
        <path
          d="M27 78 C 34 74, 40 82, 48 77 S 60 73, 66 79"
          strokeWidth="0.4"
          strokeOpacity="0.4"
        />
        <path d="M66 81 l5 -1.4 M66 81 l4 2.2" strokeWidth="0.5" strokeOpacity="0.5" />
      </g>

      {/* Imprimeur : bande de losanges au pied. */}
      <g stroke="currentColor" strokeWidth="0.4" strokeOpacity="0.45">
        {[0, 1, 2, 3, 4, 5, 6].map((index) => (
          <path
            key={`imprint-${index}`}
            d={`M${12 + index * 11} 134 l2 -2 2 2 -2 2 z`}
            fill="currentColor"
            fillOpacity="0.18"
          />
        ))}
      </g>
    </svg>
  );
}
