import type {
  AtlasSummary,
  CompletionRewardClaimed,
  CompletionRewardEligible,
  CompletionRewardsView,
} from '@hexamap/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { ATLAS_OBJECTIVE, coveragePercent, nextObjective } from '../content/atlas';
import {
  COMPLETION_REWARDS,
  completionClaimedAtLabel,
  completionRewardLabel,
} from '../content/completion';
import { completeCount, type OpenDepartement } from '../lib/atlas-view';
import {
  claimCompletionRewards,
  completionErrorMessage,
  completionRewardsQueryOptions,
  invalidateCompletionRewardsQueries,
} from '../lib/completion';
import { linkClass } from './atlas-classes';
import { FormError } from './form-error';
import { outlineButtonClass, primaryButtonClass } from './ui/button-classes';

const focusRingClass =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass/60 focus-visible:ring-offset-2 focus-visible:ring-offset-cabinet';

/**
 * La carte unique de L'Atlas : à gauche le prochain palier de complétion et les
 * compteurs, à droite les récompenses de complétion à réclamer. Les deux blocs
 * partagent une seule bordure et un seul padding pour gagner en hauteur, et
 * gardent chacun leur région accessible (`aria-labelledby`) ainsi que leur `h3`.
 */
export function AtlasCompletionPanel({
  summary,
  onOpenDepartement,
}: {
  summary: AtlasSummary;
  onOpenDepartement: (departement: OpenDepartement) => void;
}) {
  return (
    <section
      aria-labelledby="atlas-objectif-titre"
      className="rounded-sheet border border-brass/40 bg-cabinet-raised p-4 md:p-5"
    >
      <div className="grid min-w-0 gap-4 md:grid-cols-2 md:gap-0">
        <AtlasObjectiveBlock summary={summary} onOpenDepartement={onOpenDepartement} />
        <CompletionRewardsBlock />
      </div>
    </section>
  );
}

function AtlasObjectiveBlock({
  summary,
  onOpenDepartement,
}: {
  summary: AtlasSummary;
  onOpenDepartement: (departement: OpenDepartement) => void;
}) {
  const target = nextObjective(summary.departements);
  return (
    <div className="min-w-0 md:pr-5">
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
      <ul className="mt-3 space-y-1 font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
        <li>
          {ATLAS_OBJECTIVE.departements(
            completeCount(summary.departements),
            summary.departements.length,
          )}
        </li>
        <li>{ATLAS_OBJECTIVE.regions(completeCount(summary.regions), summary.regions.length)}</li>
      </ul>
    </div>
  );
}

function CompletionRewardsBlock() {
  const queryClient = useQueryClient();
  const rewardsQuery = useQuery(completionRewardsQueryOptions());
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const claimMutation = useMutation({
    mutationFn: claimCompletionRewards,
    onMutate: () => {
      setSuccess(null);
      setError(null);
    },
    onSuccess: (result) => {
      setSuccess(COMPLETION_REWARDS.success(result.totalEcus));
      invalidateCompletionRewardsQueries(queryClient);
    },
    onError: (cause) => {
      setError(completionErrorMessage(cause));
    },
  });

  const busy = claimMutation.isPending;

  return (
    <section
      aria-labelledby="completion-rewards-title"
      className="min-w-0 space-y-3 border-t border-veil pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-5"
    >
      <div className="space-y-1.5">
        <h3
          id="completion-rewards-title"
          className="font-display text-xl font-semibold text-vellum"
        >
          {COMPLETION_REWARDS.title}
        </h3>
        <p className="text-sm leading-relaxed text-vellum/70">{COMPLETION_REWARDS.description}</p>
      </div>

      <p
        aria-live="polite"
        className="min-h-[18px] break-words font-mono text-[11px] uppercase tracking-[0.14em] text-brass"
      >
        {success ?? ''}
      </p>

      {error !== null ? <FormError message={error} /> : null}

      <CompletionRewardsBody
        pending={rewardsQuery.isPending}
        failed={rewardsQuery.isError}
        queryError={rewardsQuery.error}
        view={rewardsQuery.data}
        onRetry={() => void rewardsQuery.refetch()}
        busy={busy}
        onClaim={() => claimMutation.mutate()}
      />
    </section>
  );
}

function CompletionRewardsBody({
  pending,
  failed,
  queryError,
  view,
  onRetry,
  busy,
  onClaim,
}: {
  pending: boolean;
  failed: boolean;
  queryError: unknown;
  view: CompletionRewardsView | undefined;
  onRetry: () => void;
  busy: boolean;
  onClaim: () => void;
}) {
  if (pending) {
    return (
      <p
        aria-busy="true"
        className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60"
      >
        {COMPLETION_REWARDS.loading}
      </p>
    );
  }

  if (failed || view === undefined) {
    return (
      <div className="space-y-3">
        <p className="font-display text-lg text-vellum">{COMPLETION_REWARDS.errorTitle}</p>
        <FormError message={completionErrorMessage(queryError)} />
        <button
          type="button"
          onClick={onRetry}
          className={`${outlineButtonClass} ${focusRingClass}`}
        >
          {COMPLETION_REWARDS.retry}
        </button>
      </div>
    );
  }

  if (!view.enabled) {
    return (
      <p className="break-words rounded-sheet border border-veil bg-cabinet-sunk/40 px-3 py-3 text-sm leading-relaxed text-vellum/70">
        {COMPLETION_REWARDS.disabled}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {view.eligible.length === 0 ? (
        <p className="break-words text-sm leading-relaxed text-vellum/70">
          {COMPLETION_REWARDS.empty}
        </p>
      ) : (
        <ul className="space-y-2">
          {view.eligible.map((reward) => (
            <EligibleRow
              key={`${reward.kind}:${reward.code}`}
              reward={reward}
              busy={busy}
              onClaim={onClaim}
            />
          ))}
        </ul>
      )}

      {view.claimed.length > 0 ? <ClaimedHistory claimed={view.claimed} /> : null}
    </div>
  );
}

function EligibleRow({
  reward,
  busy,
  onClaim,
}: {
  reward: CompletionRewardEligible;
  busy: boolean;
  onClaim: () => void;
}) {
  const label = completionRewardLabel(reward);
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-sheet border border-veil bg-cabinet-sunk/40 p-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="min-w-0 break-words text-[14px] leading-snug text-vellum">{label}</p>
      <button
        type="button"
        onClick={onClaim}
        disabled={busy}
        aria-busy={busy || undefined}
        className={`${primaryButtonClass} ${focusRingClass} shrink-0 self-start sm:self-center`}
      >
        {busy ? COMPLETION_REWARDS.claiming : COMPLETION_REWARDS.claim}
      </button>
    </li>
  );
}

function ClaimedHistory({ claimed }: { claimed: readonly CompletionRewardClaimed[] }) {
  return (
    <details className="group min-w-0 rounded-sheet border border-veil bg-cabinet-sunk/30">
      <summary
        className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 font-mono text-xs uppercase tracking-[0.14em] text-brass marker:hidden [&::-webkit-details-marker]:hidden ${focusRingClass}`}
      >
        <span className="min-w-0 break-words">
          {COMPLETION_REWARDS.historySummary(claimed.length)}
        </span>
        <span
          aria-hidden="true"
          className="shrink-0 transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none"
        >
          ▸
        </span>
      </summary>
      <ul className="space-y-2 border-t border-veil p-3">
        {claimed.map((reward) => (
          <li key={`${reward.kind}:${reward.code}`} className="min-w-0 space-y-1">
            <p className="break-words text-[13px] leading-snug text-vellum/85">
              {completionRewardLabel(reward)}
            </p>
            <p className="break-words font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
              {COMPLETION_REWARDS.claimedOn(completionClaimedAtLabel(reward.claimedAt))}
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}
