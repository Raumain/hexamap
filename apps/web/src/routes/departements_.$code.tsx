import {
  departementOgImagePath,
  geoStatsSentence,
  isCommunePage,
  RARITY_LABELS,
} from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useSeoHead } from '../components/seo-head';
import { communesCount, GEO, geoPoints, populationLabel } from '../content/geo';
import { departementQueryOptions } from '../lib/geo';
import { currentOrigin, publicHead } from '../lib/seo';

export const Route = createFileRoute('/departements_/$code')({
  component: DepartementPage,
});

function DepartementPage() {
  const { code } = Route.useParams();
  const departement = useQuery(departementQueryOptions(code));
  const data = departement.data ?? null;

  useSeoHead(
    data === null
      ? null
      : publicHead({
          title: `${data.nom} — les communes du département et leur rareté — Hexamap`,
          description: `${data.nom} — les ${data.byRarity.reduce((sum, row) => sum + row.count, 0)} communes du département classées par rareté, et ses départements voisins.`,
          path: `/departements/${code}`,
          origin: currentOrigin(),
          ogImage: departementOgImagePath(code),
          ogImageAlt: `Le département ${data.nom} sur Hexamap`,
        }),
  );

  if (departement.isPending) {
    return (
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
        {GEO.loading}
      </p>
    );
  }

  if (departement.isError) {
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

  const total = departement.data.byRarity.reduce((sum, row) => sum + row.count, 0);

  return (
    <section className="space-y-10">
      <header>
        <p className="salon-eyebrow">{GEO.departementEyebrow}</p>
        <h1 className="mt-3 font-display text-4xl tracking-tight text-vellum md:text-5xl">
          {departement.data.nom}
        </h1>
        <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/55">
          {communesCount(total)} · {GEO.regionEyebrow.toLowerCase()} {departement.data.region.nom}
        </p>
        <div className="brass-rule mt-5 w-24" />
      </header>

      {departement.data.stats ? (
        <section className="space-y-3" data-geo-stats>
          <h2 className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
            {GEO.statsTitle}
          </h2>
          <p className="rounded-sheet border border-veil bg-cabinet-raised px-4 py-3 text-sm text-vellum/75 md:px-6">
            {geoStatsSentence(departement.data.stats, total, 'departement')}
          </p>
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
          {GEO.topTitle}
        </h2>
        <ol
          data-geo-communes
          className="divide-y divide-veil rounded-sheet border border-veil bg-cabinet-raised"
        >
          {departement.data.topCommunes.map((commune) => (
            <li
              key={commune.code}
              className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3 md:px-6"
            >
              <div className="min-w-0">
                {isCommunePage(commune.code, commune.rarity) ? (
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

      {departement.data.neighbours.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
            {GEO.neighboursTitle}
          </h2>
          <ul className="flex flex-wrap gap-x-4 gap-y-2">
            {departement.data.neighbours.map((neighbour) => (
              <li key={neighbour.code}>
                <Link
                  to="/departements/$code"
                  params={{ code: neighbour.code }}
                  className="inline-flex min-h-11 items-center font-display text-base text-brass transition-colors duration-150 hover:text-brass-pale"
                >
                  {neighbour.nom}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-wrap gap-4">
        <Link
          to="/regions/$code"
          params={{ code: departement.data.region.code }}
          className="inline-flex font-mono text-xs uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:text-brass-pale"
        >
          {GEO.backToRegion}
        </Link>
        <Link
          to="/atlas"
          search={{ departement: code }}
          className="inline-flex font-mono text-xs uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:text-brass-pale"
        >
          {GEO.viewOnMap}
        </Link>
        <Link
          to="/regions"
          className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-vellum/60 transition-colors duration-150 hover:text-brass"
        >
          {GEO.backToRegions}
        </Link>
      </div>
    </section>
  );
}
