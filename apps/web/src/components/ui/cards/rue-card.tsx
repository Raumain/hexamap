import type { Rarity } from '@hexamap/shared';
import { CATEGORY_META } from '../../../lib/category-theme';
import { RARITY_THEME } from '../../../lib/rarity-theme';
import { PALMARES_BADGE_COMPACT_SIZE, PalmaresBadge } from '../palmares-badge';
import { RaritySeal } from '../rarity-seal';
import { type CardBadgeProp, type CardSource, cardShellProps, formatNumber } from './card-shell';
import { CraftSeal } from './craft-seal';
import { RueEngraving } from './engravings';

export interface RueCardProps {
  rarity: Rarity;
  name: string;
  score: number;
  refCode: string;
  occurrenceCount: number | null;
  locked: boolean;
  decorative: boolean;
  className?: string;
  source?: CardSource;
  badge: CardBadgeProp | null;
}

/** Planche « Rue » — le spécimen typographique (DESIGN_SYSTEM.md §7.2). */
export function RueCard({
  rarity,
  name,
  score,
  occurrenceCount,
  locked,
  decorative,
  className,
  source,
  badge,
}: RueCardProps) {
  const theme = RARITY_THEME[rarity];
  const shell = cardShellProps({ rarity, locked, decorative, className, source });

  // Variante decorative : aucune marque de concours — miniature aria-hidden, sans pied.
  if (decorative) {
    return (
      <article {...shell}>
        <div className="plate-field relative h-full w-full overflow-hidden rounded-[1px] bg-vellum">
          <RueEngraving />
          <span className="absolute left-[6%] top-[5%] whitespace-nowrap font-display text-[11px] italic leading-none text-ink/70">
            rue
          </span>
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
    <article {...shell}>
      <div className="plate-field relative flex h-full flex-col overflow-hidden rounded-[1px] bg-vellum px-[4.5%] pb-[3.5%] pt-[3.5%] text-ink">
        <RueEngraving />

        <header className="relative">
          <span className="plate-optional font-mono text-[clamp(11px,3.1cqi,11px)] uppercase tracking-[0.16em] text-ink-faint">
            {CATEGORY_META.RUE.label}
          </span>
        </header>

        <div className="name-block relative my-auto py-[4%]">
          <p className="font-display text-[clamp(11px,8.6cqi,21px)] font-semibold italic leading-[1.02] tracking-tight text-ink break-words line-clamp-3">
            {name}
          </p>
        </div>

        <div className="plate-optional relative">
          <span className="font-mono text-[clamp(11px,2.9cqi,11px)] uppercase tracking-[0.14em] text-ink-faint">
            Occurrences
          </span>
          <div className="mt-[1%] font-display text-[clamp(11px,5.6cqi,15px)] font-semibold leading-none tabular-nums text-ink">
            {formatNumber(occurrenceCount)}
            {occurrenceCount === null || occurrenceCount === undefined ? null : (
              <span className="ml-1 font-sans text-[clamp(11px,2.6cqi,11px)] uppercase tracking-[0.1em] text-ink-soft">
                rép.
              </span>
            )}
          </div>
        </div>

        <footer className="relative mt-[3.5%] flex items-center justify-between gap-1.5 border-t border-ink/20 pt-[3%]">
          <span className="font-display font-semibold leading-none tabular-nums text-[clamp(11px,5.6cqi,15px)]">
            {formatNumber(score)}
            <span className="plate-optional ml-1 font-sans text-[clamp(11px,2.6cqi,11px)] uppercase tracking-[0.1em] text-ink-soft">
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
