import { referralLink } from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { REFERRAL_ROOM } from '../../content/referral';
import {
  type ReferralMilestoneDefinition,
  type ReferralMilestoneFollower,
  type ReferralMilestonesView,
  type ReferralSummary,
  referralMilestonesQueryOptions,
  referralMonthlyCap,
  referralQueryOptions,
} from '../../lib/referral';
import { copyShareText } from '../../lib/share';
import { FormError } from '../form-error';
import { outlineButtonClass } from '../ui/button-classes';
import { AccountSection } from './account-section';

type CopyState = 'idle' | 'copied' | 'failed';

function CopyStatus({ state }: { state: CopyState }) {
  if (state === 'idle') return null;

  return (
    <p
      role="status"
      aria-live="polite"
      className={`text-xs leading-relaxed ${state === 'copied' ? 'text-verdigris-text' : 'text-oxide-text'}`}
    >
      {state === 'copied' ? REFERRAL_ROOM.copied : REFERRAL_ROOM.copyFailed}
    </p>
  );
}

function ReferralCounter({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-sheet border border-veil/70 bg-cabinet-sunk px-3 py-2">
      <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/55">{label}</dt>
      <dd className="mt-1 text-[15px] text-vellum">{value}</dd>
    </div>
  );
}

/**
 * La section « Parrainage » du Compte : le lien personnel, le bouton de copie,
 * les compteurs du mois et le rappel des règles. Le code est créé paresseusement
 * par le serveur à la première lecture, donc la requête est la seule action.
 */
export function ReferralSection() {
  const query = useQuery(referralQueryOptions());
  const [copyState, setCopyState] = useState<CopyState>('idle');

  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const link = query.data ? referralLink(origin, query.data.code) : '';

  async function handleCopy(): Promise<void> {
    if (link.length === 0) return;
    setCopyState((await copyShareText(link)) ? 'copied' : 'failed');
  }

  return (
    <AccountSection title={REFERRAL_ROOM.title} description={REFERRAL_ROOM.description}>
      {query.isPending ? (
        <p className="text-sm text-vellum/70">{REFERRAL_ROOM.loading}</p>
      ) : query.isError ? (
        <div className="space-y-4">
          <FormError message={REFERRAL_ROOM.error} />
          <button type="button" className={outlineButtonClass} onClick={() => void query.refetch()}>
            {REFERRAL_ROOM.retry}
          </button>
        </div>
      ) : (
        <ReferralContent
          link={link}
          copyState={copyState}
          onCopy={handleCopy}
          summary={query.data}
        />
      )}

      <ReferralMilestones />
    </AccountSection>
  );
}

interface ReferralContentProps {
  link: string;
  copyState: CopyState;
  onCopy: () => Promise<void>;
  summary: ReferralSummary;
}

function ReferralContent({ link, copyState, onCopy, summary }: ReferralContentProps) {
  const monthlyCap = referralMonthlyCap(summary);
  const rules = REFERRAL_ROOM.rules({
    rewardEcus: summary.rewardEcus,
    bonusCharges: summary.bonusCharges,
    minTickets: summary.minTickets,
    monthlyCap,
  });

  return (
    <div className="space-y-5">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-vellum/65">
          {REFERRAL_ROOM.linkLabel}
        </p>
        <code className="mt-1.5 block break-all rounded-sheet border border-veil bg-cabinet-sunk px-3 py-2 font-mono text-[12px] leading-relaxed text-brass">
          {link}
        </code>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" className={outlineButtonClass} onClick={() => void onCopy()}>
            {REFERRAL_ROOM.copy}
          </button>
          <CopyStatus state={copyState} />
        </div>
      </div>

      <dl className="grid gap-3 sm:grid-cols-3">
        <ReferralCounter
          label={REFERRAL_ROOM.counters.invitedLabel}
          value={REFERRAL_ROOM.counters.invited(summary.invited)}
        />
        <ReferralCounter
          label={REFERRAL_ROOM.counters.qualifiedLabel}
          value={REFERRAL_ROOM.counters.qualified(summary.qualified)}
        />
        <ReferralCounter
          label={REFERRAL_ROOM.counters.monthLabel}
          value={REFERRAL_ROOM.counters.rewardedMonth(summary.rewardedThisMonth, monthlyCap)}
        />
      </dl>

      {!summary.payoutsEnabled ? (
        <p
          role="note"
          className="rounded-sheet border border-oxide/45 bg-oxide/10 px-3 py-2 font-mono text-[11px] leading-relaxed text-oxide-text"
        >
          {REFERRAL_ROOM.payoutsPaused}
        </p>
      ) : null}

      <div>
        <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/65">
          {REFERRAL_ROOM.rulesTitle}
        </h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-vellum/70">
          {rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        {summary.qualified === 0 ? (
          <p className="mt-2 text-sm leading-relaxed text-vellum/60">
            {REFERRAL_ROOM.noQualifiedYet}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function formatAwardedDate(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(date);
}

/**
 * La progression des filleuls qualifiés, palier par palier. Le bloc vit sous
 * le contenu existant et garde son propre chargement : un résumé du parrainage
 * lisible n’empêche jamais la progression de s’afficher, et réciproquement.
 */
function ReferralMilestones() {
  const query = useQuery(referralMilestonesQueryOptions());

  return (
    <div className="space-y-3 border-t border-veil/70 pt-5">
      <div>
        <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/65">
          {REFERRAL_ROOM.milestones.title}
        </h3>
        <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-vellum/70">
          {REFERRAL_ROOM.milestones.description}
        </p>
      </div>

      {query.isPending ? (
        <p className="text-sm text-vellum/70">{REFERRAL_ROOM.milestones.loading}</p>
      ) : query.isError ? (
        <div className="space-y-4">
          <FormError message={REFERRAL_ROOM.milestones.error} />
          <button type="button" className={outlineButtonClass} onClick={() => void query.refetch()}>
            {REFERRAL_ROOM.milestones.retry}
          </button>
        </div>
      ) : (
        <ReferralMilestonesContent view={query.data} />
      )}
    </div>
  );
}

function ReferralMilestonesContent({ view }: { view: ReferralMilestonesView }) {
  return (
    <div className="space-y-4">
      {!view.enabled ? (
        <p
          role="note"
          className="rounded-sheet border border-oxide/45 bg-oxide/10 px-3 py-2 font-mono text-[11px] leading-relaxed text-oxide-text"
        >
          {REFERRAL_ROOM.milestones.disabled}
        </p>
      ) : null}

      {view.followers.length === 0 ? (
        <p className="text-sm leading-relaxed text-vellum/60">{REFERRAL_ROOM.milestones.empty}</p>
      ) : (
        <ul aria-label={REFERRAL_ROOM.milestones.title} className="space-y-3">
          {view.followers.map((follower) => (
            <FollowerProgression
              key={follower.referredId}
              definitions={view.milestones}
              follower={follower}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

interface FollowerProgressionProps {
  follower: ReferralMilestoneFollower;
  definitions: readonly ReferralMilestoneDefinition[];
}

function FollowerProgression({ follower, definitions }: FollowerProgressionProps) {
  return (
    <li className="min-w-0 rounded-sheet border border-veil/70 bg-cabinet-sunk px-3 py-2">
      <p className="break-words font-mono text-[11px] uppercase tracking-[0.12em] text-vellum/80">
        {follower.pseudo}
      </p>
      <ul className="mt-1.5 flex flex-col gap-1 text-sm leading-relaxed text-vellum/80 sm:flex-row sm:flex-wrap sm:gap-x-5">
        {definitions.map((definition) => {
          const state = follower.milestones.find((item) => item.key === definition.key);
          const reached = state?.reached === true;
          const awarded = reached && state?.awardedAt ? formatAwardedDate(state.awardedAt) : null;
          const label = REFERRAL_ROOM.milestones.labels[definition.key];

          return (
            <li key={definition.key} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
              <span
                aria-hidden="true"
                className={reached ? 'text-verdigris-text' : 'text-vellum/65'}
              >
                {reached ? '✓' : '○'}
              </span>
              <span className={reached ? 'text-vellum' : 'text-vellum/65'}>{label}</span>
              <span className="text-vellum/60">
                — {REFERRAL_ROOM.milestones.reward(definition)}
              </span>
              <span className="sr-only">
                {reached ? REFERRAL_ROOM.milestones.reached : REFERRAL_ROOM.milestones.upcoming}
              </span>
              {awarded ? (
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-vellum/65">
                  {REFERRAL_ROOM.milestones.awardedOn(awarded)}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </li>
  );
}
