import type { ReactNode } from 'react';
import { CATEGORY_META } from '../../../lib/category-theme';
import { useMonumentMode } from '../../../lib/monument-mode';
import { MONUMENT_THEME } from '../../../lib/rarity-theme';
import { MonumentSeal } from '../monument-seal';
import { PALMARES_BADGE_COMPACT_SIZE, PalmaresBadge } from '../palmares-badge';
import { type CardBadgeProp, type CardSource, cardShellProps } from './card-shell';
import { MonumentEngraving } from './monument-art';

export interface MonumentCardProps {
  name: string;
  /** Code exact du monument (`monuments.code`), clé de son illustration. */
  refCode?: string | null;
  codeDepartement?: string | null;
  codeRegion?: string | null;
  description?: string | null;
  edition?: string | null;
  owned?: boolean;
  departementName?: string | null;
  regionName?: string | null;
  /** Conservé pour compatibilité d'appel : l'illustration SVG remplace la photo. */
  imageUrl?: string | null;
  credit?: string | null;
  locked?: boolean;
  /** Débloque la version jour ; par défaut, la possession (`owned !== false`) la décide. */
  dayUnlocked?: boolean;
  decorative?: boolean;
  detailed?: boolean;
  className?: string;
  source?: CardSource;
  badge?: CardBadgeProp | null;
}

function MonumentHeader() {
  return (
    <header className="relative z-[3] flex items-start justify-between gap-[3%]">
      <span className="font-mono text-[clamp(11px,2.8cqi,11px)] uppercase tracking-[0.14em] text-brass-pale">
        {CATEGORY_META.MONUMENT.label}
      </span>
    </header>
  );
}

function MonumentBody({
  name,
  location,
  description,
  hidden,
  detailed,
}: {
  name: string;
  location: string;
  description?: string | null;
  hidden: boolean;
  detailed: boolean;
}) {
  const titleClass = detailed
    ? 'line-clamp-4 text-[clamp(18px,8cqi,26px)]'
    : 'line-clamp-2 text-[clamp(12px,7.2cqi,20px)]';
  const descriptionClass = detailed
    ? 'line-clamp-4 text-[clamp(11px,3.2cqi,12px)]'
    : 'line-clamp-2 text-[clamp(11px,2.8cqi,11px)]';

  return (
    <div className="relative z-[3] mt-auto">
      <h3
        className={`font-display font-semibold leading-[1.05] tracking-tight break-words ${titleClass} ${
          hidden ? 'text-vellum/70' : 'text-vellum'
        }`}
      >
        {name}
      </h3>
      {location ? (
        <p className="monument-location mt-[2%] line-clamp-1 font-mono text-[clamp(11px,2.8cqi,11px)] leading-snug break-words">
          {location}
        </p>
      ) : null}
      {description && !hidden ? (
        <p
          className={`monument-description plate-optional mt-[2.5%] leading-snug break-words ${descriptionClass}`}
        >
          {description}
        </p>
      ) : null}
    </div>
  );
}

function MonumentFooter({
  credit,
  hidden,
  badge,
}: {
  credit?: string | null;
  hidden: boolean;
  badge: CardBadgeProp | null;
}) {
  return (
    <footer className="relative z-[3] mt-[3.5%] flex items-end justify-between gap-1.5 border-t border-brass/40 pt-[3%]">
      {credit && !hidden ? (
        <span className="monument-credit plate-optional min-w-0 truncate font-mono text-[clamp(11px,2.4cqi,11px)]">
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
      <MonumentSeal size={20} className={badge === null ? 'ms-auto' : undefined} />
    </footer>
  );
}

function MonumentLayers({ artCode, unlocked }: { artCode: string | null; unlocked: boolean }) {
  return (
    <>
      <MonumentEngraving code={artCode} tone="night" />
      {unlocked ? (
        <>
          <MonumentEngraving code={artCode} tone="day" />
          <span aria-hidden="true" className="monument-veil-day" />
        </>
      ) : null}
    </>
  );
}

function MonumentField({
  artCode,
  detailed,
  unlocked,
  children,
}: {
  artCode: string | null;
  detailed: boolean;
  unlocked: boolean;
  children: ReactNode;
}) {
  const padding = detailed ? 'px-[6.5%] pb-[5.5%] pt-[6%]' : 'px-[4.5%] pb-[3.5%] pt-[4%]';
  return (
    <div
      className={`monument-plate plate-field relative flex h-full flex-1 flex-col overflow-hidden rounded-[1px] bg-cabinet-sunk text-vellum ${padding}`}
    >
      <MonumentLayers artCode={artCode} unlocked={unlocked} />
      {children}
    </div>
  );
}

/**
 * Planche « Monument » du Patrimoine (DESIGN_SYSTEM.md §7.8).
 *
 * « Les planches nocturnes du Patrimoine » : une affiche nocturne pleine page,
 * à l'opposé du carton vélin clair des planches géographiques. Le carton
 * extérieur reste le verdigris fixe (`cardShellProps({ monument: true })`) et
 * l'écusson « M » remplace le sceau de rareté. L'illustration SVG propre au
 * monument (`monument-art`) occupe toute la carte ; un voile dégradé et un
 * filet ornemental (pseudo-éléments CSS) gardent le texte clair lisible.
 *
 * Collection pure : ni rareté, ni score. Un monument non possédé garde sa
 * silhouette (planche voilée/désaturée via `locked`), sans description ni
 * crédit. Toutes les tailles de texte ont un plancher de 10 px.
 */
export function MonumentCard(props: MonumentCardProps) {
  const {
    name,
    refCode,
    codeDepartement,
    codeRegion,
    description,
    owned,
    departementName,
    regionName,
    credit,
    locked = false,
    dayUnlocked,
    decorative = false,
    detailed = false,
    className,
    source,
    badge = null,
  } = props;
  const hidden = owned === false;
  const unlocked = dayUnlocked ?? (owned !== false && !locked);
  const shell = cardShellProps({
    monument: true,
    locked: locked || hidden,
    decorative,
    // Ratio 5/7 fixe (viewBox 200×280) : identique en variante compacte et détaillée.
    ratio: 'card',
    className,
    source,
  });
  const artCode = refCode ?? codeDepartement ?? null;
  const { mode: monumentMode } = useMonumentMode(artCode, unlocked);

  if (decorative) {
    return (
      <article {...shell} data-monument-mode={monumentMode}>
        <div className="monument-plate plate-field relative h-full w-full overflow-hidden rounded-[1px] bg-cabinet-sunk">
          <MonumentLayers artCode={artCode} unlocked={unlocked} />
          <span
            className="absolute inset-x-0 bottom-0 z-[3] h-[3px]"
            style={{ backgroundColor: MONUMENT_THEME.metal }}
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
      data-monument-mode={monumentMode}
      title={credit ?? undefined}
    >
      <MonumentField artCode={artCode} detailed={detailed} unlocked={unlocked}>
        <MonumentHeader />
        <MonumentBody
          name={name}
          location={location}
          description={description}
          hidden={hidden}
          detailed={detailed}
        />
        <MonumentFooter credit={credit} hidden={hidden} badge={badge} />
      </MonumentField>
    </article>
  );
}
