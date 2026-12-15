import type { DisplayCategory, Rarity } from '@hexamap/shared';
import { CATEGORY_META } from '../../../lib/category-theme';
import { RARITY_THEME } from '../../../lib/rarity-theme';
import { PalmaresBadge } from '../palmares-badge';
import { RaritySeal } from '../rarity-seal';
import {
  type CardBadgeProp,
  type CardSource,
  cardShellProps,
  formatNumber,
  formatPopulation,
} from './card-shell';
import { CraftSeal } from './craft-seal';
import {
  CommuneEngraving,
  DepartementEngraving,
  MonumentEngraving,
  RegionEngraving,
  RueEngraving,
} from './engravings';

const SHIELD = 'polygon(50% 0%, 94% 22%, 94% 72%, 50% 100%, 6% 72%, 6% 22%)';

/** La gravure de fond, choisie par la catégorie de la planche. */
function GravureDeCategorie({ category, label }: { category: DisplayCategory; label: string }) {
  if (category === 'MONUMENT') return <MonumentEngraving className="opacity-30" />;
  if (category === 'REGION') return <RegionEngraving className="opacity-30" />;
  if (category === 'DEPARTEMENT') return <DepartementEngraving className="opacity-25" />;
  if (category === 'COMMUNE') return <CommuneEngraving refCode={label} />;
  return <RueEngraving className="opacity-30" />;
}

/** Le repère de population d'un département, puis sa région. */
function lignesDepartement(population: number | null, regionName: string | null): string[] {
  const lignes: string[] = [];
  if (population !== null && population !== undefined) {
    lignes.push(`${formatPopulation(population)} hab.`);
  }
  if (regionName) lignes.push(regionName);
  return lignes;
}

/** La population d'une commune — ou son code INSEE à défaut — puis ses parents. */
function lignesCommune({
  population,
  label,
  departementName,
  regionName,
}: {
  population: number | null;
  label: string;
  departementName: string | null;
  regionName: string | null;
}): string[] {
  const lignes = [
    population === null || population === undefined
      ? `INSEE ${label}`
      : `${formatPopulation(population)} hab.`,
  ];
  const parents = [departementName, regionName].filter(Boolean).join(' · ');
  if (parents) lignes.push(parents);
  return lignes;
}

/** Le nombre d'occurrences d'une rue. */
function lignesRue(occurrenceCount: number | null): string[] {
  const lignes: string[] = [];
  if (occurrenceCount !== null && occurrenceCount !== undefined) {
    lignes.push(`Occurrences : ${formatNumber(occurrenceCount)}`);
  }
  return lignes;
}

/** Les lignes de lecture du cartouche, selon la catégorie de la planche. */
function lignesDeDonnees({
  category,
  population,
  label,
  regionName,
  departementName,
  occurrenceCount,
  codeDepartement,
  codeRegion,
}: {
  category: DisplayCategory;
  population: number | null;
  label: string;
  regionName: string | null;
  departementName: string | null;
  occurrenceCount: number | null;
  codeDepartement: string | null;
  codeRegion: string | null;
}): string[] {
  if (category === 'MONUMENT') {
    const lieu = [departementName ?? codeDepartement, regionName ?? codeRegion]
      .filter(Boolean)
      .join(' · ');
    return [lieu].filter((line): line is string => Boolean(line));
  }
  if (category === 'DEPARTEMENT') return lignesDepartement(population, regionName);
  if (category === 'COMMUNE') {
    return lignesCommune({ population, label, departementName, regionName });
  }
  if (category === 'RUE') return lignesRue(occurrenceCount);
  return [];
}

/**
 * Le sceau du cartouche : un bouclier pour un département, un rond sinon.
 *
 * Une rue n'en a aucun : le composant rend alors `null`, encadrement compris.
 */
function SceauDePlanche({
  category,
  label,
  blasonUrl,
  blasonCredit,
}: {
  category: DisplayCategory;
  label: string;
  blasonUrl: string | null;
  blasonCredit: string | null;
}) {
  if (category === 'RUE') return null;

  const sceau =
    category === 'DEPARTEMENT' ? (
      <div
        className="flex aspect-[5/6] w-full items-center justify-center border border-ink/60 bg-vellum p-[8%]"
        style={{ clipPath: SHIELD }}
      >
        {blasonUrl ? (
          <img
            src={blasonUrl}
            alt=""
            title={blasonCredit ?? undefined}
            className="h-full w-full object-contain"
          />
        ) : (
          <span className="font-display text-[clamp(14px,10cqi,24px)] font-semibold leading-none tabular-nums text-ink">
            {label}
          </span>
        )}
      </div>
    ) : (
      <div className="flex aspect-square w-full items-center justify-center rounded-full border border-brass/50 bg-vellum p-[9%]">
        {blasonUrl ? (
          <img
            src={blasonUrl}
            alt=""
            title={blasonCredit ?? undefined}
            className="h-full w-full object-contain"
          />
        ) : (
          <span className="font-mono text-[clamp(10px,3cqi,12px)] tabular-nums tracking-[0.1em] text-ink-faint">
            {label}
          </span>
        )}
      </div>
    );

  return (
    <div className="flex w-[clamp(64px,30cqi,152px)] shrink-0 items-start justify-center">
      {sceau}
    </div>
  );
}

export interface DetailedPlateProps {
  category: DisplayCategory;
  rarity: Rarity;
  name: string;
  score: number;
  refCode?: string | null;
  codeDepartement?: string | null;
  codeRegion?: string | null;
  population?: number | null;
  occurrenceCount?: number | null;
  departementName?: string | null;
  regionName?: string | null;
  description?: string | null;
  edition?: string | null;
  imageUrl?: string | null;
  imageCredit?: string | null;
  blasonUrl?: string | null;
  blasonCredit?: string | null;
  locked?: boolean;
  className?: string;
  source?: CardSource;
  /** Le badge de concours le plus prestigieux, rendu dans le pied (un seul nœud). */
  badge?: CardBadgeProp | null;
}

/**
 * La planche de musée — la composition du Cartel (DESIGN_SYSTEM.md §7.1, §8.6).
 *
 * Quatre zones empilées, sans recouvrement : en-tête, bande de gravure réservée,
 * cartouche (sceau + lecture), pied. Le blason et la gravure ne partagent jamais
 * une surface, et aucun mode de fusion n'est employé : un contour transparent
 * se confondrait autrement avec la gravure.
 *
 * Les ornements (anneau guilloché, fleurons d'angle, double filet du titre)
 * vivent en pseudo-éléments de `styles.css` : le Cartel reste sous son budget de
 * 26 nœuds non-SVG, et sa gravure est la même que celle des planches compactes
 * (`engravings.tsx`), à une opacité près.
 *
 * Le rembourrage est plus large que celui d'une planche compacte : les fleurons
 * sont à 7 px du bord, et l'en-tête comme le pied doivent rester à distance de
 * ces ornements à toutes les tailles.
 */
export function DetailedPlate({
  category,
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
  imageUrl = null,
  imageCredit = null,
  blasonUrl = null,
  blasonCredit = null,
  locked = false,
  className,
  source,
  badge = null,
}: DetailedPlateProps) {
  const label = refCode ?? '—';
  const theme = RARITY_THEME[rarity];
  const meta = CATEGORY_META[category];
  const shell = cardShellProps({ rarity, locked, className, ratio: 'plate', source });
  const sealLabel = category === 'MONUMENT' ? (codeDepartement ?? label) : label;
  const credit = blasonCredit ?? imageCredit;

  const dataLines = lignesDeDonnees({
    category,
    population,
    label,
    regionName,
    departementName,
    occurrenceCount,
    codeDepartement,
    codeRegion,
  });

  return (
    <article {...shell} title={credit ?? undefined}>
      <div className="cartel-plate plate-field relative flex h-full flex-col overflow-hidden rounded-[1px] bg-vellum px-[6.5%] pb-[5%] pt-[5.5%] text-ink">
        <div className="flex items-start justify-between gap-[3%]">
          <span className="font-mono text-[clamp(10px,2.4cqi,11px)] uppercase tracking-[0.16em] text-ink-faint">
            {meta.label}
          </span>
          <span className="font-mono text-[clamp(10px,2.4cqi,11px)] tabular-nums tracking-[0.1em] text-ink-soft">
            {label}
          </span>
        </div>

        <div className="cartel-frame relative mt-[4.5%] h-[clamp(120px,46cqi,230px)] w-full overflow-hidden rounded-[1px] border border-ink/15 bg-vellum-2/50">
          {category === 'MONUMENT' && imageUrl ? (
            <img
              src={imageUrl}
              alt=""
              title={imageCredit ?? undefined}
              className="h-full w-full object-cover"
            />
          ) : (
            <GravureDeCategorie category={category} label={label} />
          )}
        </div>

        <div className="mt-[6%] flex items-start gap-[4%]">
          <SceauDePlanche
            category={category}
            label={sealLabel}
            blasonUrl={blasonUrl}
            blasonCredit={blasonCredit}
          />

          <div className="cartel-title min-w-0 flex-1">
            <h3 className="font-display text-[clamp(20px,7.6cqi,34px)] font-semibold leading-[1.02] tracking-tight text-ink break-words line-clamp-3">
              {name}
            </h3>
            <div className="cartel-rule" />
            {dataLines.map((line) => (
              <p
                key={line}
                className="mt-[3%] font-mono text-[clamp(10px,3.1cqi,12px)] tabular-nums text-ink-soft break-words"
              >
                {line}
              </p>
            ))}
            {category === 'MONUMENT' && description ? (
              <p className="mt-[3%] line-clamp-3 text-[clamp(10px,3cqi,12px)] leading-snug text-ink-soft break-words">
                {description}
              </p>
            ) : null}
          </div>
        </div>

        {category === 'MONUMENT' && imageCredit ? (
          <p className="mt-[3%] line-clamp-2 font-mono text-[clamp(10px,2.4cqi,11px)] text-ink-faint break-words">
            {imageCredit}
          </p>
        ) : null}

        <footer className="mt-auto flex items-end justify-between border-t border-ink/20 pt-[3%]">
          <span className="font-display text-[clamp(18px,6.4cqi,30px)] font-semibold leading-none tabular-nums text-ink">
            {formatNumber(score)}
            <span className="ml-1 font-sans text-[clamp(10px,2.4cqi,11px)] uppercase tracking-[0.1em] text-ink-soft">
              pts
            </span>
          </span>
          <span className="flex items-center gap-[6%]">
            {source === 'CRAFT' ? <CraftSeal /> : null}
            {badge !== null ? (
              <PalmaresBadge
                metal={badge.key}
                periodKind={badge.periodKind}
                periodLabel={badge.periodLabel}
                size={22}
              />
            ) : null}
            <RaritySeal rarity={rarity} size={category === 'MONUMENT' ? 20 : undefined} />
            <span className="font-mono text-[clamp(10px,2.4cqi,11px)] uppercase tracking-[0.1em] text-ink-soft">
              {theme.label}
            </span>
          </span>
        </footer>
      </div>
    </article>
  );
}
