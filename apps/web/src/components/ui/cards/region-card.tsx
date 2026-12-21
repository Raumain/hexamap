import type { Rarity } from '@hexamap/shared';
import { CATEGORY_META } from '../../../lib/category-theme';
import { RARITY_THEME } from '../../../lib/rarity-theme';
import { PALMARES_BADGE_COMPACT_SIZE, PalmaresBadge } from '../palmares-badge';
import { RaritySeal } from '../rarity-seal';
import { CardBlason } from './card-blason';
import { type CardBadgeProp, type CardSource, cardShellProps, formatNumber } from './card-shell';
import { CraftSeal } from './craft-seal';
import { RegionEngraving } from './engravings';

export interface RegionCardProps {
  rarity: Rarity;
  name: string;
  score: number;
  refCode: string;
  blasonUrl: string | null;
  blasonCredit: string | null;
  locked: boolean;
  decorative: boolean;
  className?: string;
  source?: CardSource;
  badge: CardBadgeProp | null;
}

/** Planche « Région » — la planche topographique (DESIGN_SYSTEM.md §7.2). */
export function RegionCard({
  rarity,
  name,
  score,
  refCode,
  blasonUrl,
  blasonCredit,
  locked,
  decorative,
  className,
  source,
  badge,
}: RegionCardProps) {
  const theme = RARITY_THEME[rarity];
  const shell = cardShellProps({ rarity, locked, decorative, className, source });

  // Variante decorative : aucune marque de concours — miniature aria-hidden, sans pied.
  if (decorative) {
    return (
      <article {...shell}>
        <div className="plate-field relative h-full w-full overflow-hidden rounded-[1px] bg-vellum">
          <RegionEngraving />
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
      <div className="plate-field relative flex h-full flex-col overflow-hidden rounded-[1px] bg-vellum px-[4.5%] pb-[3.5%] pt-[3.5%] text-ink">
        <RegionEngraving />

        <header className="relative flex items-start justify-between gap-[3%]">
          <span className="plate-optional font-mono text-[clamp(11px,3.1cqi,11px)] uppercase tracking-[0.16em] text-ink-faint">
            {CATEGORY_META.REGION.label}
          </span>
          <CardBlason
            url={blasonUrl}
            credit={blasonCredit}
            fallback={
              <span className="plate-optional font-mono text-[clamp(11px,3cqi,11px)] tabular-nums tracking-[0.1em] text-ink-faint">
                {refCode}
              </span>
            }
          />
        </header>

        <div className="relative mt-auto">
          <h3 className="font-display text-[clamp(11px,7.4cqi,20px)] font-semibold leading-[1.05] tracking-tight text-ink break-words line-clamp-2">
            {name}
          </h3>
          <div className="mt-[3%] h-px w-[30%] bg-ink/30" />
        </div>

        <footer className="relative mt-[3.5%] flex items-end justify-between gap-1.5 border-t border-ink/20 pt-[3%]">
          <span className="font-display text-[clamp(11px,5.6cqi,15px)] font-semibold leading-none tabular-nums text-ink">
            {formatNumber(score)}
            <span className="plate-optional ml-0.5 font-sans text-[clamp(11px,2.6cqi,11px)] uppercase tracking-[0.1em] text-ink-soft">
              pts
            </span>
          </span>
          <span className="plate-optional font-mono text-[clamp(11px,3cqi,11px)] tabular-nums tracking-[0.08em] text-ink-soft">
            {refCode}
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
