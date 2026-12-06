import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { outlineButtonClass } from '../components/ui/button-classes';
import {
  PALMARES_ARCHIVES,
  palmaresArchiveWeekLabel,
  palmaresSettledLabel,
} from '../content/palmares';
import { archiveWeeksQueryOptions } from '../lib/palmares-archive';

export const Route = createFileRoute('/archives/palmares')({
  component: ArchivesPage,
});

/**
 * L'index des archives : une ligne par semaine **close**, dans l'ordre du
 * serveur. Aucune session, aucune donnée de joueur — une page publique qui
 * donne ses liens à un moteur.
 */
function ArchivesPage() {
  const weeks = useQuery(archiveWeeksQueryOptions());

  return (
    <section className="space-y-10">
      <header>
        <p className="salon-eyebrow">{PALMARES_ARCHIVES.eyebrow}</p>
        <h1 className="mt-3 font-display text-4xl tracking-tight text-vellum md:text-5xl">
          {PALMARES_ARCHIVES.title}
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-vellum/70">
          {PALMARES_ARCHIVES.subtitle}
        </p>
        <div className="brass-rule mt-5 w-24" />
      </header>

      <div className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
            {PALMARES_ARCHIVES.listTitle}
          </h2>
          <Link
            to="/palmares"
            search={{ period: 'week' }}
            className="font-mono text-[10px] uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:text-brass-pale"
          >
            {PALMARES_ARCHIVES.back}
          </Link>
        </div>

        {weeks.isPending ? (
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
            {PALMARES_ARCHIVES.loading}
          </p>
        ) : weeks.isError ? (
          <section className="space-y-5 rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-8">
            <p role="alert" className="font-display text-lg text-vellum">
              {(weeks.error as Error).message}
            </p>
            <button
              type="button"
              onClick={() => void weeks.refetch()}
              className={outlineButtonClass}
            >
              {PALMARES_ARCHIVES.retry}
            </button>
          </section>
        ) : weeks.data.length === 0 ? (
          <p className="rounded-sheet border border-veil bg-cabinet-raised p-8 text-sm text-vellum/70">
            {PALMARES_ARCHIVES.empty}
          </p>
        ) : (
          <ol
            data-archive-weeks
            className="divide-y divide-veil rounded-sheet border border-veil bg-cabinet-raised"
          >
            {weeks.data.map((week) => (
              <li
                key={week.label}
                className="flex flex-wrap items-baseline justify-between gap-3 px-4 py-4 md:px-6"
              >
                <Link
                  to="/archives/palmares/$label"
                  params={{ label: week.label }}
                  className="font-display text-lg text-brass transition-colors duration-150 hover:text-brass-pale"
                >
                  {palmaresArchiveWeekLabel(week.label)}
                </Link>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/50">
                  {PALMARES_ARCHIVES.settledPrefix} {palmaresSettledLabel(week.settledAt)}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
