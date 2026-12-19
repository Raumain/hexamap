import type { DisplayCategory, Rarity } from '@hexamap/shared';
import { lazy, memo, Suspense } from 'react';
import { type CardBadgeProp, type CardSource, cardShellProps } from './cards/card-shell';
import { CommuneCard } from './cards/commune-card';
import { DepartementCard } from './cards/departement-card';
import { DetailedPlate } from './cards/detailed-plate';
import { RegionCard } from './cards/region-card';
import { RueCard } from './cards/rue-card';
import { LazyErrorBoundary } from './lazy-error-boundary';

/**
 * La planche Monument (et ses illustrations) vit dans un chunk à part : aucune
 * route géographique ne le télécharge tant qu'une carte monument n'est rendue.
 */
const MonumentCard = lazy(() =>
  import('./cards/monument-card').then((module) => ({ default: module.MonumentCard })),
);

/**
 * Repli dimensionné comme la planche réelle (même carton, même ratio ou même
 * hauteur minimale) : le chargement du chunk ou son échec réseau ne produit ni
 * flash blanc ni saut de mise en page.
 */
function MonumentCardFallback({
  locked,
  decorative,
  detailed,
  className,
  source,
  state,
}: {
  locked: boolean;
  decorative: boolean;
  detailed: boolean;
  className?: string;
  source?: CardSource;
  state: 'loading' | 'error';
}) {
  const shell = cardShellProps({
    monument: true,
    locked,
    decorative,
    ratio: detailed ? 'plate' : 'card',
    className,
    source,
  });
  return (
    <article
      {...shell}
      aria-busy={state === 'loading' ? true : undefined}
      data-monument-card-state={state}
    >
      <div className="monument-plate plate-field relative h-full w-full overflow-hidden rounded-[1px] bg-cabinet-sunk">
        {state === 'error' ? (
          <span className="sr-only">Illustration du monument indisponible.</span>
        ) : null}
      </div>
    </article>
  );
}

export interface CardProps {
  type: DisplayCategory;
  /** Nul pour un monument : une collection pure n'a ni rareté ni score. */
  rarity?: Rarity | null;
  name: string;
  score?: number | null;
  refCode?: string | null;
  codeDepartement?: string | null;
  codeRegion?: string | null;
  population?: number | null;
  occurrenceCount?: number | null;
  departementName?: string | null;
  regionName?: string | null;
  description?: string | null;
  edition?: string | null;
  owned?: boolean;
  imageUrl?: string | null;
  imageCredit?: string | null;
  blasonUrl?: string | null;
  blasonCredit?: string | null;
  variant?: 'compact' | 'detailed';
  locked?: boolean;
  /** Débloque la version jour d'un monument ; par défaut la possession la décide. */
  dayUnlocked?: boolean;
  decorative?: boolean;
  className?: string;
  source?: CardSource;
  badge?: CardBadgeProp | null;
}

function CardBase({
  type,
  rarity,
  name,
  score,
  refCode = null,
  codeDepartement = null,
  codeRegion = null,
  population = null,
  occurrenceCount = null,
  departementName = null,
  regionName = null,
  description = null,
  edition = null,
  owned,
  imageUrl = null,
  imageCredit = null,
  blasonUrl = null,
  blasonCredit = null,
  variant = 'compact',
  locked = false,
  dayUnlocked,
  decorative = false,
  className,
  source,
  badge = null,
}: CardProps) {
  // Le Monument a sa propre planche nocturne, compacte comme détaillée : il ne
  // passe jamais par le Cartel vélin (`DetailedPlate`). Le code exact du
  // monument (`refCode`) choisit son illustration SVG.
  if (type === 'MONUMENT') {
    const detailed = variant === 'detailed';
    const fallbackProps = { locked, decorative, detailed, className, source };
    return (
      <LazyErrorBoundary
        key={`${refCode ?? name}:${variant}`}
        fallback={<MonumentCardFallback {...fallbackProps} state="error" />}
      >
        <Suspense fallback={<MonumentCardFallback {...fallbackProps} state="loading" />}>
          <MonumentCard
            name={name}
            refCode={refCode}
            codeDepartement={codeDepartement}
            codeRegion={codeRegion}
            description={description}
            edition={edition}
            owned={owned}
            departementName={departementName}
            regionName={regionName}
            imageUrl={imageUrl}
            credit={imageCredit}
            locked={locked}
            dayUnlocked={dayUnlocked}
            decorative={decorative}
            detailed={detailed}
            className={className}
            source={source}
            badge={badge}
          />
        </Suspense>
      </LazyErrorBoundary>
    );
  }

  // Le Cartel rend une composition distincte, jamais une planche agrandie.
  // Il porte le sceau du badge le plus prestigieux sur la planche ; la feuille
  // du Cartel liste, elle, tout le palmarès de la carte.
  if (variant === 'detailed') {
    return (
      <DetailedPlate
        category={type}
        rarity={rarity ?? null}
        name={name}
        score={score ?? null}
        refCode={refCode}
        population={population}
        occurrenceCount={occurrenceCount}
        departementName={departementName}
        regionName={regionName}
        description={description}
        imageCredit={imageCredit}
        blasonUrl={blasonUrl}
        blasonCredit={blasonCredit}
        locked={locked}
        className={className}
        source={source}
        badge={badge}
      />
    );
  }

  // Les quatre catégories de jeu portent toujours une rareté et un score.
  // Une ligne corrompue n'affiche pas une planche jouable avec des valeurs inventées.
  if (rarity === null || rarity === undefined || score === null || score === undefined) {
    return null;
  }

  const plateType: Exclude<DisplayCategory, 'MONUMENT'> = type;

  const shared = {
    rarity,
    name,
    score,
    refCode: refCode ?? '—',
    blasonCredit,
    locked,
    decorative,
    className,
    source,
    badge,
  };

  if (plateType === 'REGION') return <RegionCard {...shared} blasonUrl={blasonUrl} />;
  if (plateType === 'DEPARTEMENT') return <DepartementCard {...shared} blasonUrl={blasonUrl} />;
  if (plateType === 'COMMUNE')
    return <CommuneCard {...shared} blasonUrl={blasonUrl} population={population} />;

  return <RueCard {...shared} occurrenceCount={occurrenceCount} />;
}

export const Card = memo(CardBase);
