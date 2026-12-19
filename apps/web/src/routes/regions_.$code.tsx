import {
  geoStatsSentence,
  isCommunePageRarity,
  RARITY_LABELS,
  regionOgImagePath,
} from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useSeoHead } from '../components/seo-head';
import { communesCount, departmentsCount, GEO, geoPoints, populationLabel } from '../content/geo';
import { regionQueryOptions } from '../lib/geo';
import { currentOrigin, publicHead } from '../lib/seo';

export const Route = createFileRoute('/regions_/$code')({
  component: RegionPage,
});

function RegionPage() {
  const { code } = Route.useParams();
  const region = useQuery(regionQueryOptions(code));
  const data = region.data ?? null;

  // Le titre nomme la région : il ne peut être écrit qu'une fois la réponse là.
  // Le `<head>` servi porte déjà le même titre, résolu côté API.
  useSeoHead(
    data === null
      ? null
      : publicHead({
          title: `${data.nom} — les communes et leur rareté — Hexamap`,
          description: `${data.nom} — les ${data.byRarity.reduce((sum, row) => sum + row.count, 0)} communes classées par rareté, et ses départements.`,
          path: `/regions/${code}`,
          origin: currentOrigin(),
          ogImage: regionOgImagePath(code),
          ogImageAlt: `La région ${data.nom} sur Hexamap`,
        }),
  );

  if (region.isPending) {
    return (
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
        {GEO.loading}
      </p>
    );
  }

  if (region.isError) {
    return (
      <section className="space-y-5 rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-8">
        <div>
          <h1 className="font-display text-xl text-vellum">{GEO.notFoundTitle}</h1>
          <p className="mt-2 text-sm text-vellum/65">{GEO.notFoundDescription}</p>
        </div>
        <Link
          to="/regions"
          className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-brass"
        >
          {GEO.backToRegions}
        </Link>
      </section>
    );
  }

  const total = region.data.byRarity.reduce((sum, row) => sum + row.count, 0);

  return (
    <section className="space-y-10">
      <header>
        <p className="salon-eyebrow">{GEO.regionEyebrow}</p>
        <h1 className="mt-3 font-display text-4xl tracking-tight text-vellum md:text-5xl">
          {region.data.nom}
        </h1>
        <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/55">
          {departmentsCount(region.data.departments.length)} · {communesCount(total)}
        </p>
        <div className="brass-rule mt-5 w-24" />
      </header>

      {region.data.stats ? (
        <section className="space-y-3" data-geo-stats>
          <h2 className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
            {GEO.statsTitle}
          </h2>
          <p className="rounded-sheet border border-veil bg-cabinet-raised px-4 py-3 text-sm text-vellum/75 md:px-6">
            {geoStatsSentence(region.data.stats, total, 'region')}
          </p>
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
          {GEO.departmentsTitle}
        </h2>
        <ol className="divide-y divide-veil rounded-sheet border border-veil bg-cabinet-raised">
          {region.data.departments.map((department) => (
            <li
              key={department.code}
              className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3 md:px-6"
            >
              <Link
                to="/departements/$code"
                params={{ code: department.code }}
                className="font-display text-base text-brass transition-colors duration-150 hover:text-brass-pale"
              >
                {department.nom}
              </Link>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/65">
                {communesCount(department.communes)}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
          {GEO.topTitle}
        </h2>
        <ol
          data-geo-communes
          className="divide-y divide-veil rounded-sheet border border-veil bg-cabinet-raised"
        >
          {region.data.topCommunes.map((commune) => (
            <li
              key={commune.code}
              className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3 md:px-6"
            >
              <div className="min-w-0">
                {isCommunePageRarity(commune.rarity) ? (
                  <Link
                    to="/communes/$code"
                    params={{ code: commune.code }}
                    className="font-display text-base text-brass transition-colors duration-150 hover:text-brass-pale"
                  >
                    {commune.nom}
                  </Link>
                ) : (
                  <p className="font-display text-base text-vellum">{commune.nom}</p>
                )}
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/65">
                  {RARITY_LABELS[commune.rarity]} · {populationLabel(commune.population)}
                </p>
              </div>
              <p className="font-mono text-[12px] tabular-nums text-brass-pale">
                {geoPoints(commune.score)}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <div className="flex flex-wrap gap-4">
        <Link
          to="/regions"
          className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:text-brass-pale"
        >
          {GEO.backToRegions}
        </Link>
        <Link
          to="/atlas"
          search={{ region: code }}
          className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:text-brass-pale"
        >
          {GEO.viewOnMap}
        </Link>
      </div>
    </section>
  );
}
