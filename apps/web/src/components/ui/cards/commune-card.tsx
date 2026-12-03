import type { Rarity } from '@hexamap/shared';
import { CATEGORY_META } from '../../../lib/category-theme';
import { communeVignette } from '../../../lib/commune-vignette';
import { RARITY_THEME } from '../../../lib/rarity-theme';
import { PALMARES_BADGE_COMPACT_SIZE, PalmaresBadge } from '../palmares-badge';
import { RaritySeal } from '../rarity-seal';
import { CardBlason } from './card-blason';
import {
  type CardBadgeProp,
  type CardSource,
  cardShellProps,
  formatNumber,
  formatPopulation,
} from './card-shell';
import { CraftSeal } from './craft-seal';

export interface CommuneCardProps {
  rarity: Rarity;
  name: string;
  score: number;
  refCode: string;
  population: number | null;
  blasonUrl: string | null;
  blasonCredit: string | null;
  locked: boolean;
  decorative: boolean;
  className?: string;
  source?: CardSource;
  badge: CardBadgeProp | null;
}

/** Planche « Commune » — la vue, générée depuis le code INSEE (DESIGN_SYSTEM.md §7.2). */
export function CommuneCard({
  rarity,
  name,
  score,
  refCode,
  population,
  blasonUrl,
  blasonCredit,
  locked,
  decorative,
  className,
  source,
  badge,
}: CommuneCardProps) {
  const theme = RARITY_THEME[rarity];
  const shell = cardShellProps({ rarity, locked, decorative, className, source });
  const vignette = communeVignette(refCode);

  const view = (
    <svg
      aria-hidden="true"
      className="absolute inset-0 h-full w-full text-ink"
      viewBox="0 0 100 66"
      preserveAspectRatio="xMidYMax slice"
      fill="none"
    >
      <path
        d={vignette.ridges}
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="0.6"
        strokeOpacity="0.6"
      />
      <path
        d={vignette.roofline}
        fill="currentColor"
        fillOpacity="0.38"
        stroke="currentColor"
        strokeWidth="0.55"
        strokeOpacity="0.85"
      />
      <path
        d={`M${vignette.steeple.x} 54 L${vignette.steeple.x} ${54 - vignette.steeple.height} L${
          vignette.steeple.x + vignette.steeple.width / 2
        } ${54 - vignette.steeple.height - vignette.steeple.width * 1.6} L${
          vignette.steeple.x + vignette.steeple.width
        } ${54 - vignette.steeple.height} L${vignette.steeple.x + vignette.steeple.width} 54 Z`}
        fill="currentColor"
        fillOpacity="0.45"
        stroke="currentColor"
        strokeWidth="0.6"
        strokeOpacity="0.9"
      />
      <circle
        cx={vignette.orb.cx}
        cy={vignette.orb.cy}
        r={vignette.orb.r}
        stroke="currentColor"
        strokeWidth="0.5"
        strokeOpacity="0.55"
      />
    </svg>
  );

  // Variante decorative : aucune marque de concours — miniature aria-hidden, sans pied.
  if (decorative) {
    return (
      <article {...shell}>
        <div className="relative h-full w-full overflow-hidden rounded-[1px] bg-vellum">
          {view}
          {source === 'CRAFT' ? (
            <CraftSeal
              size={13}
              className="absolute"
              style={{ insetBlockEnd: '6%', insetInlineEnd: '6%' }}
            />
          ) : null}
          <span
            className="absolute inset-x-0 bottom-0 h-[3px]"
            style={{ backgroundColor: theme.metal }}
          />
        </div>
      </article>
    );
  }

  return (
    <article {...shell} title={blasonCredit ?? undefined}>
      <div className="relative flex h-full flex-col overflow-hidden rounded-[1px] bg-vellum px-[4.5%] pb-[3.5%] pt-[3.5%] text-ink">
        <header className="relative flex items-start justify-between gap-[3%]">
          <span className="plate-optional font-mono text-[clamp(7px,3.1cqi,9px)] uppercase tracking-[0.16em] text-ink-faint">
            {CATEGORY_META.COMMUNE.label}
          </span>
          <CardBlason url={blasonUrl} credit={blasonCredit} />
        </header>

        <div className="plate-band relative my-[4%] overflow-hidden border-y border-ink/15 bg-vellum-2/40">
          {view}
        </div>

        <div className="relative">
          <h3 className="font-display text-[clamp(10px,6.8cqi,17px)] font-semibold leading-[1.05] tracking-tight text-ink break-words line-clamp-2">
            {name}
          </h3>
          <p className="plate-optional mt-[2.5%] font-mono text-[clamp(7px,3.1cqi,9px)] tabular-nums tracking-[0.06em] text-ink-soft truncate">
            {population === null || population === undefined
              ? `INSEE ${refCode}`
              : `${formatPopulation(population)} hab.`}
          </p>
        </div>

        <footer className="relative mt-auto flex items-end justify-between gap-1.5 border-t border-ink/20 pt-[3%]">
          <span className="font-display text-[clamp(10px,5.6cqi,15px)] font-semibold leading-none tabular-nums text-ink">
            {formatNumber(score)}
            <span className="plate-optional ml-0.5 font-sans text-[clamp(7px,2.6cqi,8px)] uppercase tracking-[0.1em] text-ink-soft">
              pts
            </span>
          </span>
          {source === 'CRAFT' ? <CraftSeal className="ms-auto" /> : null}
          {badge !== null ? (
            <PalmaresBadge
              metal={badge.key}
              periodKind={badge.periodKind}
              periodLabel={badge.periodLabel}
              size={PALMARES_BADGE_COMPACT_SIZE}
              className="ms-auto"
            />
          ) : null}
          <RaritySeal rarity={rarity} />
        </footer>
      </div>
    </article>
  );
}
