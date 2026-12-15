import { type DailyQuestKey, isDailyQuestKey } from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Navigate } from '@tanstack/react-router';
import { useState } from 'react';
import { FormError } from '../components/form-error';
import { outlineButtonClass, primaryButtonClass } from '../components/ui/button-classes';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import { QUETES_ROOM } from '../content/quetes';
import {
  type DailyQuestsView,
  type DailyQuestView,
  questsErrorMessage,
  questsQueryOptions,
  useClaimDailyQuest,
} from '../lib/quests';
import { useSessionState } from '../lib/session';

export const Route = createFileRoute('/quetes')({
  component: QuetesPage,
});

const ACTION_CLASS = `${primaryButtonClass} w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass/60 sm:w-auto`;

interface Notice {
  tone: 'success' | 'error';
  message: string;
}

function QuetesPage() {
  const session = useSessionState();

  return (
    <section className="space-y-10">
      <header>
        <p className="salon-eyebrow">{QUETES_ROOM.eyebrow}</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
          {QUETES_ROOM.title}
        </h1>
        <div className="brass-rule mt-5 w-24" />
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-vellum/70">
          {QUETES_ROOM.subtitle}
        </p>
      </header>

      {session.status === 'loading' ? (
        <p
          aria-busy="true"
          className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60"
        >
          {QUETES_ROOM.loadingSession}
        </p>
      ) : session.status === 'unavailable' ? (
        <SessionUnavailable onRetry={session.retry} />
      ) : session.status === 'anonymous' ? (
        <Navigate to="/login" />
      ) : (
        <QuetesBody />
      )}
    </section>
  );
}

function QuetesBody() {
  const query = useQuery(questsQueryOptions());
  const claimMutation = useClaimDailyQuest();
  const [notice, setNotice] = useState<Notice | null>(null);

  if (query.isPending) {
    return (
      <p
        aria-busy="true"
        className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60"
      >
        {QUETES_ROOM.loading}
      </p>
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-4 rounded-sheet border border-veil bg-cabinet-raised p-5 md:p-6">
        <h2 className="font-display text-xl font-semibold text-vellum">{QUETES_ROOM.errorTitle}</h2>
        <FormError message={questsErrorMessage(query.error)} />
        <button type="button" onClick={() => void query.refetch()} className={outlineButtonClass}>
          {QUETES_ROOM.retry}
        </button>
      </div>
    );
  }

  const data = query.data;
  if (!data) {
    return (
      <p
        aria-busy="true"
        className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60"
      >
        {QUETES_ROOM.loading}
      </p>
    );
  }

  if (!data.enabled) {
    return (
      <section className="rounded-sheet border border-veil bg-cabinet-raised p-5 md:p-6">
        <h2 className="font-display text-xl font-semibold text-vellum">
          {QUETES_ROOM.disabledTitle}
        </h2>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-vellum/70">
          {QUETES_ROOM.disabledBody}
        </p>
      </section>
    );
  }

  if (data.quests.length === 0) {
    return (
      <section className="rounded-sheet border border-veil bg-cabinet-raised p-5 md:p-6">
        <h2 className="font-display text-xl font-semibold text-vellum">{QUETES_ROOM.emptyTitle}</h2>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-vellum/70">
          {QUETES_ROOM.emptyBody}
        </p>
      </section>
    );
  }

  const handleClaim = (key: DailyQuestKey) => {
    setNotice(null);
    claimMutation.mutate(key, {
      onSuccess: (result) =>
        setNotice({ tone: 'success', message: QUETES_ROOM.feedback.claimSuccess(result) }),
      onError: (error) => setNotice({ tone: 'error', message: questsErrorMessage(error) }),
    });
  };

  return (
    <QuetesContent
      data={data}
      notice={notice}
      pendingKey={claimMutation.isPending ? (claimMutation.variables ?? null) : null}
      onClaim={handleClaim}
    />
  );
}

function QuetesContent({
  data,
  notice,
  pendingKey,
  onClaim,
}: {
  data: Extract<DailyQuestsView, { enabled: true }>;
  notice: Notice | null;
  pendingKey: DailyQuestKey | null;
  onClaim: (key: DailyQuestKey) => void;
}) {
  return (
    <div className="space-y-6">
      <StreakBanner streak={data.streak} />

      <div className="space-y-2">
        <p
          aria-live="polite"
          className="min-h-[18px] font-mono text-[10px] uppercase tracking-[0.14em] text-brass"
        >
          {notice?.tone === 'success' ? notice.message : ''}
        </p>
        {notice?.tone === 'error' ? <FormError message={notice.message} /> : null}
      </div>

      <section aria-labelledby="quetes-du-jour" className="space-y-3">
        <h2 id="quetes-du-jour" className="font-display text-2xl font-semibold text-vellum">
          {QUETES_ROOM.dayHeading(data.day)}
        </h2>
        <ul className="space-y-3">
          {data.quests.map((quest) => (
            <QuestCard
              key={quest.key}
              quest={quest}
              pending={pendingKey !== null && pendingKey === quest.key}
              onClaim={onClaim}
            />
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="quetes-bonus"
        className="rounded-sheet border border-veil bg-cabinet-raised p-4 md:p-5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="quetes-bonus" className="font-display text-lg font-semibold text-vellum">
            {QUETES_ROOM.allBonus.title}
          </h2>
          <span
            className={`inline-flex shrink-0 items-center rounded-[2px] border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] ${
              data.allBonusClaimed ? 'border-brass/60 text-brass' : 'border-veil text-vellum/55'
            }`}
          >
            {data.allBonusClaimed
              ? QUETES_ROOM.allBonus.statusClaimed
              : QUETES_ROOM.allBonus.statusPending}
          </span>
        </div>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-vellum/70">
          {data.allBonusClaimed
            ? QUETES_ROOM.allBonus.claimed(data.allBonusEcus)
            : QUETES_ROOM.allBonus.pending(data.allBonusEcus)}
        </p>
      </section>
    </div>
  );
}

function StreakBanner({
  streak,
}: {
  streak: Extract<DailyQuestsView, { enabled: true }>['streak'];
}) {
  if (streak === null) {
    return (
      <section className="rounded-sheet border border-veil bg-cabinet-raised p-4 md:p-5">
        <p className="text-sm leading-relaxed text-vellum/70">{QUETES_ROOM.streak.disabled}</p>
      </section>
    );
  }

  return (
    <section
      aria-label={QUETES_ROOM.streak.regionLabel}
      className="rounded-sheet border border-veil bg-cabinet-raised p-4 md:p-5"
    >
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-brass">
        {QUETES_ROOM.streak.label}
      </p>
      <p className="mt-2 font-display text-lg text-vellum">
        {QUETES_ROOM.streak.current(streak.current, streak.best)}
      </p>
      <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/60">
        {QUETES_ROOM.streak.nextMilestone(streak.nextMilestoneIn, streak.bonusCharges)}
      </p>
    </section>
  );
}

function QuestCard({
  quest,
  pending,
  onClaim,
}: {
  quest: DailyQuestView;
  pending: boolean;
  onClaim: (key: DailyQuestKey) => void;
}) {
  const key = isDailyQuestKey(quest.key) ? quest.key : null;
  const copy = key === null ? null : QUETES_ROOM.quests[key];
  const label = copy?.label(quest.target) ?? QUETES_ROOM.unknownQuest;
  const description = copy?.description(quest.target) ?? '';
  const complete = quest.progress >= quest.target;
  const progressText = QUETES_ROOM.progress(quest.progress, quest.target);
  const percent =
    quest.target <= 0
      ? 0
      : Math.min(100, Math.max(0, Math.round((quest.progress / quest.target) * 100)));
  const disabled = quest.claimed || !complete || pending || key === null;

  return (
    <li className="min-w-0 rounded-sheet border border-veil bg-cabinet-raised p-4 md:p-5">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h3 className="font-display text-lg leading-snug text-vellum">{label}</h3>
          {description.length > 0 ? (
            <p className="max-w-prose text-sm leading-relaxed text-vellum/70">{description}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="sr-only">{QUETES_ROOM.progressLabel}</span>
          <span className="font-mono text-[11px] tabular-nums text-vellum/70">{progressText}</span>
          <span className="sr-only">{QUETES_ROOM.rewardLabel}</span>
          <span className="font-display text-base tabular-nums text-brass">
            {QUETES_ROOM.reward(quest.rewardEcus)}
          </span>
        </div>
      </div>

      <div className="mt-3 flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={quest.target}
          aria-valuenow={quest.progress}
          aria-label={QUETES_ROOM.progressAria(label, progressText)}
          className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-cabinet-sunk"
        >
          <div className="h-full rounded-full bg-brass" style={{ width: `${percent}%` }} />
        </div>
        <button
          type="button"
          disabled={disabled}
          aria-busy={pending}
          onClick={() => {
            if (key !== null) onClaim(key);
          }}
          className={ACTION_CLASS}
        >
          {quest.claimed ? QUETES_ROOM.claimed : QUETES_ROOM.claim}
        </button>
      </div>
    </li>
  );
}
