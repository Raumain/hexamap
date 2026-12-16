import { RARITY_LABELS } from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useSeoHead } from '../components/seo-head';
import { geoPoints } from '../content/geo';
import {
  COMMUNE_PAGE,
  communePopulationLabel,
  communeSeoDescription,
  communeSeoTitle,
} from '../content/seo';
import { DEFAULT_DICTIONNAIRE_SEARCH } from '../lib/dictionary';
import { communeQueryOptions } from '../lib/geo';
import { currentOrigin, publicHead } from '../lib/seo';

export const Route = createFileRoute('/communes_/$code')({
  component: CommunePage,
});

const LINK_CLASS =
  'inline-flex min-h-11 items-center font-mono text-[10px] uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:text-brass-pale';

const FACT_LABEL_CLASS = 'font-mono text-[10px] uppercase tracking-[0.2em] text-brass-deep';
const FACT_VALUE_CLASS = 'mt-1 break-words font-mono text-[13px] tabular-nums text-vellum';

function CommunePage() {
  const { code } = Route.useParams();
  const commune = useQuery(communeQueryOptions(code));
  const data = commune.data ?? null;

  // Le titre nomme la commune, son département et sa région : il ne peut être
  // écrit qu'une fois la réponse là, avec exactement le format du serveur.
  useSeoHead(
    data === null
      ? null
      : publicHead({
          title: communeSeoTitle(data.nom, data.nomDepartement),
          description: communeSeoDescription({
            nom: data.nom,
            population: data.population,
            nomDepartement: data.nomDepartement,
            nomRegion: data.nomRegion,
          }),
          path: `/communes/${code}`,
          origin: currentOrigin(),
        }),
  );

  if (commune.isPending) {
    return (
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
        {COMMUNE_PAGE.loading}
      </p>
    );
  }

  if (commune.isError) {
    return (
      <section className="space-y-5 rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-8">
        <div>
          <h1 className="break-words font-display text-xl text-vellum">
            {COMMUNE_PAGE.notFoundTitle}
          </h1>
          <p className="mt-2 text-sm text-vellum/65">{COMMUNE_PAGE.notFoundDescription}</p>
        </div>
        <nav aria-label={COMMUNE_PAGE.linksAriaLabel}>
          <ul className="flex flex-wrap gap-x-4">
            <li>
              <Link to="/regions" className={LINK_CLASS}>
                {COMMUNE_PAGE.backToRegions}
              </Link>
            </li>
            <li>
              <Link to="/atlas" search={{}} className={LINK_CLASS}>
                {COMMUNE_PAGE.atlasLink}
              </Link>
            </li>
          </ul>
        </nav>
      </section>
    );
  }

  const { chronique } = commune.data;
  const source = chronique?.sourceTitre ?? COMMUNE_PAGE.sourceFallback;

  return (
    <section className="space-y-10">
      <nav aria-label={COMMUNE_PAGE.breadcrumbAriaLabel}>
        <ol className="flex flex-wrap items-center gap-x-4 font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/60">
          <li>
            <Link to="/regions" className={LINK_CLASS}>
              {COMMUNE_PAGE.backToRegions}
            </Link>
          </li>
          <li aria-hidden="true" className="text-vellum/30">
            ·
          </li>
          <li>
            <Link
              to="/regions/$code"
              params={{ code: commune.data.codeRegion }}
              className={LINK_CLASS}
            >
              {COMMUNE_PAGE.regionCrumb(commune.data.nomRegion)}
            </Link>
          </li>
          <li aria-hidden="true" className="text-vellum/30">
            ·
          </li>
          <li>
            <Link
              to="/departements/$code"
              params={{ code: commune.data.codeDepartement }}
              className={LINK_CLASS}
            >
              {commune.data.nomDepartement}
            </Link>
          </li>
        </ol>
      </nav>

      <header>
        <p className="salon-eyebrow">{COMMUNE_PAGE.eyebrow}</p>
        <h1 className="mt-3 break-words font-display text-4xl tracking-tight text-vellum md:text-5xl">
          {commune.data.nom}
        </h1>
        <p className="mt-3 break-words font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/55">
          {COMMUNE_PAGE.departmentLabel.toLowerCase()} {commune.data.nomDepartement} (
          {commune.data.codeDepartement}) · {COMMUNE_PAGE.regionLabel.toLowerCase()}{' '}
          {commune.data.nomRegion}
        </p>
        <div className="brass-rule mt-5 w-24" />
      </header>

      <section
        aria-labelledby="commune-facts"
        className="rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-8"
      >
        <h2 id="commune-facts" className={FACT_LABEL_CLASS}>
          {COMMUNE_PAGE.factsTitle}
        </h2>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
          <div className="min-w-0">
            <dt className={FACT_LABEL_CLASS}>{COMMUNE_PAGE.populationLabel}</dt>
            <dd className={FACT_VALUE_CLASS}>{communePopulationLabel(commune.data.population)}</dd>
          </div>
          <div className="min-w-0">
            <dt className={FACT_LABEL_CLASS}>{COMMUNE_PAGE.rarityLabel}</dt>
            <dd className={FACT_VALUE_CLASS}>{RARITY_LABELS[commune.data.rarity]}</dd>
          </div>
          <div className="min-w-0">
            <dt className={FACT_LABEL_CLASS}>{COMMUNE_PAGE.inseeLabel}</dt>
            <dd className={FACT_VALUE_CLASS}>{commune.data.code}</dd>
          </div>
          <div className="min-w-0">
            <dt className={FACT_LABEL_CLASS}>{COMMUNE_PAGE.departmentLabel}</dt>
            <dd className={FACT_VALUE_CLASS}>{commune.data.nomDepartement}</dd>
          </div>
          <div className="min-w-0">
            <dt className={FACT_LABEL_CLASS}>{COMMUNE_PAGE.regionLabel}</dt>
            <dd className={FACT_VALUE_CLASS}>{commune.data.nomRegion}</dd>
          </div>
          <div className="min-w-0">
            <dt className={FACT_LABEL_CLASS}>{COMMUNE_PAGE.scoreLabel}</dt>
            <dd className={FACT_VALUE_CLASS}>{geoPoints(commune.data.score)}</dd>
          </div>
        </dl>
      </section>

      {chronique ? (
        <section
          aria-labelledby="commune-chronique"
          className="rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-8"
        >
          <h2 id="commune-chronique" className="font-display text-xl text-vellum">
            {COMMUNE_PAGE.chroniqueTitle}
          </h2>
          <p className="mt-4 break-words text-[13px] leading-relaxed text-vellum/60">
            {chronique.resume}
          </p>
          {chronique.faits.length > 0 ? (
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
              {chronique.faits.map((fait) => (
                <div key={fait.label} className="min-w-0">
                  <dt className={FACT_LABEL_CLASS}>{fait.label}</dt>
                  <dd className={FACT_VALUE_CLASS}>{fait.valeur}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <p className="mt-5 break-words text-[11px] leading-relaxed text-vellum/60">
            <a
              href={chronique.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={COMMUNE_PAGE.sourceLinkLabel}
              className="inline-flex min-h-11 items-center text-brass underline underline-offset-2 transition-colors duration-150 hover:text-brass-pale"
            >
              {COMMUNE_PAGE.sourceCredit(source, chronique.licence)}
            </a>
          </p>
        </section>
      ) : null}

      <nav aria-label={COMMUNE_PAGE.linksAriaLabel} className="space-y-3">
        <h2 className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
          {COMMUNE_PAGE.linksTitle}
        </h2>
        <ul className="flex flex-wrap gap-x-6 gap-y-1">
          <li>
            <Link
              to="/departements/$code"
              params={{ code: commune.data.codeDepartement }}
              className={LINK_CLASS}
            >
              {COMMUNE_PAGE.departmentLink(commune.data.nomDepartement)}
            </Link>
          </li>
          <li>
            <Link
              to="/regions/$code"
              params={{ code: commune.data.codeRegion }}
              className={LINK_CLASS}
            >
              {COMMUNE_PAGE.regionLink(commune.data.nomRegion)}
            </Link>
          </li>
          <li>
            <Link to="/dictionnaire" search={DEFAULT_DICTIONNAIRE_SEARCH} className={LINK_CLASS}>
              {COMMUNE_PAGE.dictionaryLink}
            </Link>
          </li>
          <li>
            <Link
              to="/atlas"
              search={{ departement: commune.data.codeDepartement }}
              className={LINK_CLASS}
            >
              {COMMUNE_PAGE.atlasLink}
            </Link>
          </li>
          <li>
            <Link to="/" className={LINK_CLASS}>
              {COMMUNE_PAGE.homeLink}
            </Link>
          </li>
        </ul>
      </nav>
    </section>
  );
}
