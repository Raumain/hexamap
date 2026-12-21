import type { AtlasSummary } from '@hexamap/shared';
import { Link } from '@tanstack/react-router';
import { ATLAS_OBJECTIVE, coveragePercent, nextObjective } from '../content/atlas';
import { completeCount, type OpenDepartement } from '../lib/atlas-view';
import { linkClass } from './atlas-classes';

/**
 * Le panneau d'objectifs : le prochain palier de complétion à atteindre, le
 * palier déjà atteint, les deux compteurs de complétude, l'ouverture du
 * département visé dans L'Atlas et le chemin vers la seule source de cartes
 * neuves, Le Relevé.
 */
export function ObjectivePanel({
  summary,
  onOpenDepartement,
}: {
  summary: AtlasSummary;
  onOpenDepartement: (departement: OpenDepartement) => void;
}) {
  const target = nextObjective(summary.departements);
  return (
    <section
      aria-labelledby="atlas-objectif-titre"
      className="rounded-sheet border border-brass/40 bg-cabinet-raised p-5 md:p-6"
    >
      <h3 id="atlas-objectif-titre" className="font-display text-xl font-semibold text-vellum">
        {target?.started === false ? ATLAS_OBJECTIVE.startTitle : ATLAS_OBJECTIVE.title}
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-vellum/70">
        {target === null
          ? ATLAS_OBJECTIVE.complete
          : target.started
            ? ATLAS_OBJECTIVE.nextTier(
                target.nextTier,
                target.departement.nom,
                target.departement.communesOwned,
                target.departement.communesTotal,
              )
            : ATLAS_OBJECTIVE.start(target.departement.nom, target.departement.communesTotal)}
      </p>
      {target === null ? null : (
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
          <span className="tabular-nums">
            {coveragePercent(target.departement.communesOwned, target.departement.communesTotal)}
          </span>
          <span>{ATLAS_OBJECTIVE.reachedTier(target.reachedTier)}</span>
          <button
            type="button"
            onClick={() => onOpenDepartement(target.departement)}
            className={linkClass}
          >
            {ATLAS_OBJECTIVE.openMissing}
          </button>
          <Link to="/releve" className={linkClass}>
            {ATLAS_OBJECTIVE.releveLink}
          </Link>
        </p>
      )}
      <ul className="mt-4 space-y-1 font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
        <li>
          {ATLAS_OBJECTIVE.departements(
            completeCount(summary.departements),
            summary.departements.length,
          )}
        </li>
        <li>{ATLAS_OBJECTIVE.regions(completeCount(summary.regions), summary.regions.length)}</li>
      </ul>
    </section>
  );
}
