import {
  communePageMeta,
  communeUnavailableMeta,
  isCommunePage,
  RARITY_LABELS,
} from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useSeoHead } from '../components/seo-head';
import { GEO, geoPoints, populationLabel } from '../content/geo';
import { communeQueryOptions, type GeoCommune } from '../lib/geo';
import { currentOrigin, noindexHead, publicHead } from '../lib/seo';

export const Route = createFileRoute('/communes_/$code')({
  component: CommunePage,
});

const HEADING = 'font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60';
const ROW = 'flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3 md:px-6';

function CommuneNeighbours({ neighbours }: { neighbours: readonly GeoCommune[] }) {
  if (neighbours.length === 0) return null;

  return (
    <section className="space-y-3">
      <h2 className={HEADING}>{GEO.communeNeighboursTitle}</h2>
      <ol
        data-geo-communes
        className="divide-y divide-veil rounded-sheet border border-veil bg-cabinet-raised"
      >
        {neighbours.map((commune) => (
          <li key={commune.code} className={ROW}>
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
  );
}

function CommunePage() {
  const { code } = Route.useParams();
  const commune = useQuery(communeQueryOptions(code));
  const data = commune.data ?? null;
  const meta = data === null ? null : communePageMeta(data);
  const unavailable = communeUnavailableMeta();

  // Le titre et la description viennent du helper partagé avec le prérendu
  // serveur (`communePageMeta`) : les deux documents ne divergent jamais.
  useSeoHead(
    meta !== null
      ? publicHead({
          title: meta.title,
          description: meta.description,
          path: `/communes/${code}`,
          origin: currentOrigin(),
        })
      : commune.isError
        ? noindexHead({
            title: unavailable.title,
            description: unavailable.description,
            path: `/communes/${code}`,
            origin: currentOrigin(),
          })
        : null,
  );

  if (commune.isPending) {
    return (
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
        {GEO.loading}
      </p>
    );
  }

  if (commune.isError || data === null) {
    return (
      <section className="space-y-5 rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-8">
        <div>
          <h1 className="font-display text-xl text-vellum">{GEO.communeNotFoundTitle}</h1>
          <p className="mt-2 text-sm text-vellum/65">{GEO.communeNotFoundDescription}</p>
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

  return (
    <section className="space-y-10">
      <header>
        <p className="salon-eyebrow">{GEO.communeEyebrow}</p>
        <h1 className="mt-3 font-display text-4xl tracking-tight text-vellum md:text-5xl">
          {data.nom}
        </h1>
        <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/55">
          {RARITY_LABELS[data.rarity]} · {populationLabel(data.population)} ·{' '}
          {geoPoints(data.score)}
        </p>
        <div className="brass-rule mt-5 w-24" />
      </header>

      <section className="space-y-3">
        <h2 className={HEADING}>{GEO.communeFactsTitle}</h2>
        <dl className="grid gap-3 rounded-sheet border border-veil bg-cabinet-raised p-4 sm:grid-cols-2 md:p-6">
          <div>
            <dt className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
              Code INSEE
            </dt>
            <dd className="mt-1 font-display text-lg text-vellum">{data.code}</dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
              Population
            </dt>
            <dd className="mt-1 font-display text-lg text-vellum">
              {populationLabel(data.population)}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
              Rareté
            </dt>
            <dd className="mt-1 font-display text-lg text-vellum">{RARITY_LABELS[data.rarity]}</dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
              Score
            </dt>
            <dd className="mt-1 font-display text-lg tabular-nums text-brass-pale">
              {geoPoints(data.score)}
            </dd>
          </div>
        </dl>
      </section>

      <section className="space-y-3">
        <h2 className={HEADING}>{GEO.communeTerritoryTitle}</h2>
        <ul className="divide-y divide-veil rounded-sheet border border-veil bg-cabinet-raised">
          <li className={ROW}>
            <Link
              to="/departements/$code"
              params={{ code: data.departement.code }}
              className="font-display text-base text-brass transition-colors duration-150 hover:text-brass-pale"
            >
              {data.departement.nom}
            </Link>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/65">
              {GEO.departementEyebrow}
            </p>
          </li>
          <li className={ROW}>
            <Link
              to="/regions/$code"
              params={{ code: data.region.code }}
              className="font-display text-base text-brass transition-colors duration-150 hover:text-brass-pale"
            >
              {data.region.nom}
            </Link>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/65">
              {GEO.regionEyebrow}
            </p>
          </li>
        </ul>
      </section>

      <CommuneNeighbours neighbours={data.neighbours} />

      <div className="flex flex-wrap gap-4">
        <Link
          to="/departements/$code"
          params={{ code: data.departement.code }}
          className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:text-brass-pale"
        >
          {GEO.backToDepartement}
        </Link>
        <Link
          to="/regions/$code"
          params={{ code: data.region.code }}
          className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:text-brass-pale"
        >
          {GEO.backToRegion}
        </Link>
      </div>
    </section>
  );
}
