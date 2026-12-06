import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { outlineButtonClass } from '../components/ui/button-classes';
import { communesCount, departmentsCount, GEO } from '../content/geo';
import { regionsQueryOptions } from '../lib/geo';

export const Route = createFileRoute('/regions')({
  component: RegionsPage,
});

/**
 * L'index des régions : dix-huit lignes, un lien chacune. C'est la page qui
 * donne au sitemap ses enfants — sans elle, les 119 pages géographiques
 * seraient orphelines.
 */
function RegionsPage() {
  const regions = useQuery(regionsQueryOptions());

  return (
    <section className="space-y-10">
      <header>
        <p className="salon-eyebrow">{GEO.eyebrow}</p>
        <h1 className="mt-3 font-display text-4xl tracking-tight text-vellum md:text-5xl">
          {GEO.regionsTitle}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-vellum/70">
          {GEO.regionsSubtitle}
        </p>
        <div className="brass-rule mt-5 w-24" />
      </header>

      {regions.isPending ? (
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
          {GEO.loading}
        </p>
      ) : regions.isError ? (
        <section className="space-y-5 rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-8">
          <p role="alert" className="font-display text-lg text-vellum">
            {(regions.error as Error).message}
          </p>
          <button
            type="button"
            onClick={() => void regions.refetch()}
            className={outlineButtonClass}
          >
            {GEO.retry}
          </button>
        </section>
      ) : (
        <ol className="divide-y divide-veil rounded-sheet border border-veil bg-cabinet-raised">
          {regions.data.map((region) => (
            <li
              key={region.code}
              className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-4 md:px-6"
            >
              <Link
                to="/regions/$code"
                params={{ code: region.code }}
                className="font-display text-lg text-brass transition-colors duration-150 hover:text-brass-pale"
              >
                {region.nom}
              </Link>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/50">
                {departmentsCount(region.departments)} · {communesCount(region.communes)}
              </p>
            </li>
          ))}
        </ol>
      )}

      <p className="text-sm leading-relaxed text-vellum/60">{GEO.play}</p>
    </section>
  );
}
