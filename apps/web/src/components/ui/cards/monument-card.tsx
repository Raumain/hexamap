import type { Rarity } from '@hexamap/shared';
import { CATEGORY_META } from '../../../lib/category-theme';
import { RARITY_THEME } from '../../../lib/rarity-theme';
import { PALMARES_BADGE_COMPACT_SIZE, PalmaresBadge } from '../palmares-badge';
import { RaritySeal } from '../rarity-seal';
import { type CardBadgeProp, type CardSource, cardShellProps, formatNumber } from './card-shell';
import { MonumentEngraving } from './engravings';

export interface MonumentCardProps {
  rarity: Rarity;
  name: string;
  score: number;
  codeDepartement?: string | null;
  codeRegion?: string | null;
  description?: string | null;
  edition?: string | null;
  owned?: boolean;
  departementName?: string | null;
  regionName?: string | null;
  imageUrl?: string | null;
  credit?: string | null;
  locked?: boolean;
  decorative?: boolean;
  className?: string;
  source?: CardSource;
  badge?: CardBadgeProp | null;
}

function MonumentArt({ imageUrl, credit }: { imageUrl?: string | null; credit?: string | null }) {
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt=""
        title={credit ?? undefined}
        className="plate-art pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
      />
    );
  }
  return <MonumentEngraving />;
}

function MonumentHeader() {
  return (
    <header className="relative flex items-start justify-between gap-[3%]">
      <span className="font-mono text-[clamp(10px,2.8cqi,11px)] uppercase tracking-[0.12em] text-ink-faint">
        {CATEGORY_META.MONUMENT.label}
      </span>
    </header>
  );
}

function MonumentFooter({
  rarity,
  score,
  credit,
  hidden,
  badge,
}: {
  rarity: Rarity;
  score: number;
  credit?: string | null;
  hidden: boolean;
  badge: CardBadgeProp | null;
}) {
  return (
    <footer className="relative mt-[3.5%] flex items-end justify-between gap-1.5 border-t border-ink/20 pt-[3%]">
      <span className="font-display text-[clamp(11px,5.6cqi,15px)] font-semibold leading-none tabular-nums text-ink">
        {formatNumber(score)}
        <span className="ml-0.5 font-sans text-[clamp(10px,2.6cqi,10px)] uppercase tracking-[0.1em] text-ink-soft">
          pts
        </span>
      </span>
      {credit && !hidden ? (
        <span className="plate-optional min-w-0 truncate font-mono text-[clamp(10px,2.4cqi,10px)] text-ink-faint">
          {credit}
        </span>
      ) : null}
      {badge !== null ? (
        <PalmaresBadge
          metal={badge.key}
          periodKind={badge.periodKind}
          periodLabel={badge.periodLabel}
          size={PALMARES_BADGE_COMPACT_SIZE}
          className="ms-auto"
        />
      ) : null}
      <RaritySeal rarity={rarity} size={20} />
    </footer>
  );
}

/**
 * Planche « Monument » du Patrimoine (DESIGN_SYSTEM.md §7.8).
 *
 * Même carton de métal que les quatre planches géographiques, avec une
 * gravure de fronton propre. Un monument non possédé garde sa place dans la
 * grille mais s'affiche en silhouette : planche voilée, sans description ni
 * crédit. Toutes les tailles de texte ont un plancher de 10 px.
 */
export function MonumentCard(props: MonumentCardProps) {
  const {
    rarity,
    name,
    score,
    codeDepartement,
    codeRegion,
    description,
    owned,
    departementName,
    regionName,
    imageUrl,
    credit,
    locked = false,
    decorative = false,
    className,
    source,
    badge = null,
  } = props;
  const theme = RARITY_THEME[rarity];
  const hidden = owned === false;
  const shell = cardShellProps({
    rarity,
    locked: locked || hidden,
    decorative,
    className,
    source,
  });

  if (decorative) {
    return (
      <article {...shell}>
        <div className="plate-field relative h-full w-full overflow-hidden rounded-[1px] bg-vellum">
          <MonumentArt imageUrl={imageUrl} credit={credit} />
          <span
            className="absolute inset-x-0 bottom-0 h-[3px]"
            style={{ backgroundColor: theme.metal }}
          />
        </div>
      </article>
    );
  }

  const location = [departementName ?? codeDepartement, regionName ?? codeRegion]
    .filter((part): part is string => Boolean(part))
    .join(' · ');

  return (
    <article
      {...shell}
      data-owned={owned === undefined ? undefined : owned ? 'true' : 'false'}
      title={credit ?? undefined}
    >
      <div className="plate-field relative flex h-full flex-col overflow-hidden rounded-[1px] bg-vellum px-[4.5%] pb-[3.5%] pt-[3.5%] text-ink">
        <MonumentArt imageUrl={imageUrl} credit={credit} />
        <MonumentHeader />

        <div className="relative mt-auto">
          <h3
            className={`font-display text-[clamp(12px,7.2cqi,20px)] font-semibold leading-[1.05] tracking-tight break-words line-clamp-2 ${
              hidden ? 'text-ink-soft' : 'text-ink'
            }`}
          >
            {name}
          </h3>
          {location ? (
            <p className="mt-[2%] line-clamp-1 font-mono text-[clamp(10px,2.8cqi,11px)] leading-snug text-ink-soft break-words">
              {location}
            </p>
          ) : null}
          {description && !hidden ? (
            <p className="plate-optional mt-[2%] line-clamp-2 text-[clamp(10px,2.8cqi,11px)] leading-snug text-ink-soft break-words">
              {description}
            </p>
          ) : null}
        </div>

        <MonumentFooter
          rarity={rarity}
          score={score}
          credit={credit}
          hidden={hidden}
          badge={badge}
        />
      </div>
    </article>
  );
}
