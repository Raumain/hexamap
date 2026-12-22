import {
  CIRCLE_CODE_LENGTH,
  CIRCLE_WEEKLY_TIERS,
  CIRCLES_ENABLED,
  validateCircleEmblem,
  validateCircleName,
} from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Navigate, notFound } from '@tanstack/react-router';
import { type FormEvent, type KeyboardEvent, useRef, useState } from 'react';
import { FormError } from '../components/form-error';
import { outlineButtonClass, primaryButtonClass } from '../components/ui/button-classes';
import { RoomHeader } from '../components/ui/room-rules';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import {
  CERCLES,
  circleDateLabel,
  circleEmblemLength,
  circleNameLength,
  normalizeCircleCode,
} from '../content/cercles';
import {
  type CircleLeaderboardData,
  type CircleLeaderboardEntry,
  type CircleMember,
  type CircleState,
  circleErrorMessage,
  circleLeaderboardQueryOptions,
  circleMeQueryOptions,
  useClaimWeeklyMutation,
  useCreateCircleMutation,
  useJoinCircleMutation,
  useLeaveCircleMutation,
} from '../lib/cercles';
import { useSessionState } from '../lib/session';

const TABS = ['mine', 'leaderboard'] as const;
type Tab = (typeof TABS)[number];

const LEADERBOARD_PAGE_SIZE = 10;

const tabBaseClass =
  'inline-flex min-h-11 items-center rounded-sheet px-4 font-mono text-xs uppercase tracking-[0.16em] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass';

const labelClass = 'font-mono text-xs uppercase tracking-[0.16em] text-vellum/60';
const inputClass =
  'min-h-11 w-full min-w-0 rounded-sheet border border-veil bg-cabinet-sunk px-3 py-2 text-base text-vellum placeholder:text-vellum/65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass';

function tabStateClass(active: boolean): string {
  return active ? 'bg-brass text-cabinet' : 'text-vellum/65 hover:text-brass';
}

function nextTabFor(key: string, current: Tab): Tab | null {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowLeft':
      return current === 'mine' ? 'leaderboard' : 'mine';
    case 'Home':
      return 'mine';
    case 'End':
      return 'leaderboard';
    default:
      return null;
  }
}

export const Route = createFileRoute('/cercles')({
  beforeLoad: () => {
    if (!CIRCLES_ENABLED) throw notFound();
  },
  component: CerclesPage,
});

function CerclesPage() {
  const session = useSessionState();

  return (
    <section>
      <RoomHeader
        room="cercles"
        eyebrow={CERCLES.eyebrow}
        title={CERCLES.title}
        subtitle={CERCLES.subtitle}
        subtitleClassName="max-w-2xl text-[15px] leading-relaxed text-vellum/70"
      />

      <div className="mt-8">
        {session.status === 'loading' ? (
          <p className="text-sm text-vellum/70">{CERCLES.loadingSession}</p>
        ) : session.status === 'unavailable' ? (
          <SessionUnavailable onRetry={session.retry} />
        ) : session.status === 'anonymous' ? (
          <Navigate to="/login" replace />
        ) : session.isGuest ? (
          <Navigate to="/decouverte" replace />
        ) : (
          <CerclesBody userId={session.user.id} />
        )}
      </div>
    </section>
  );
}

function CerclesBody({ userId }: { userId: string }) {
  const [tab, setTab] = useState<Tab>('mine');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const next = nextTabFor(event.key, tab);
    if (!next) return;
    event.preventDefault();
    setTab(next);
    const index = TABS.indexOf(next);
    tabRefs.current[index]?.focus();
  }

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label={CERCLES.tabsLabel}
        className="flex flex-wrap gap-2 border-b border-veil pb-3"
      >
        {TABS.map((entry, index) => {
          const active = tab === entry;
          return (
            <button
              key={entry}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`cercles-tab-${entry}`}
              aria-selected={active}
              aria-controls={`cercles-panel-${entry}`}
              tabIndex={active ? 0 : -1}
              className={`${tabBaseClass} ${tabStateClass(active)}`}
              onClick={() => setTab(entry)}
              onKeyDown={onTabKeyDown}
            >
              {CERCLES.tabs[entry]}
            </button>
          );
        })}
      </div>

      {tab === 'mine' ? (
        <div
          role="tabpanel"
          id="cercles-panel-mine"
          aria-labelledby="cercles-tab-mine"
          className="min-w-0"
        >
          <MyCirclePanel userId={userId} />
        </div>
      ) : (
        <div
          role="tabpanel"
          id="cercles-panel-leaderboard"
          aria-labelledby="cercles-tab-leaderboard"
          className="min-w-0"
        >
          <LeaderboardPanel />
        </div>
      )}
    </div>
  );
}

function ErrorPanel({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="rounded-sheet border border-oxide/40 bg-cabinet-raised p-5">
      <p className="text-sm font-medium text-vellum">{title}</p>
      <p className="mt-1 text-sm leading-relaxed text-vellum/70">{message}</p>
      <button type="button" className={`${outlineButtonClass} mt-4`} onClick={onRetry}>
        {CERCLES.retry}
      </button>
    </div>
  );
}

function DisabledPanel() {
  return (
    <section className="rounded-sheet border border-dashed border-veil bg-cabinet-sunk p-5">
      <h2 className="font-display text-lg tracking-tight text-vellum">{CERCLES.disabled.title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-vellum/70">{CERCLES.disabled.description}</p>
    </section>
  );
}

function MyCirclePanel({ userId }: { userId: string }) {
  const query = useQuery(circleMeQueryOptions);
  const [notice, setNotice] = useState<string | null>(null);

  if (query.isPending) {
    return <p className="text-sm text-vellum/70">{CERCLES.loading}</p>;
  }

  if (query.isError) {
    return (
      <ErrorPanel
        title={CERCLES.errorTitle}
        message={circleErrorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    );
  }

  const data = query.data;
  if (!data.enabled) return <DisabledPanel />;

  return (
    <div className="space-y-6">
      {notice ? (
        <p
          role="status"
          className="rounded-sheet border border-brass/40 bg-cabinet-raised px-4 py-3 text-sm leading-relaxed text-vellum"
        >
          {notice}
        </p>
      ) : null}

      {data.circle ? (
        <CircleView
          circle={data.circle}
          maxMembers={data.maxMembers}
          leaderboardRank={data.leaderboardRank}
          userId={userId}
          onNotice={setNotice}
        />
      ) : (
        <EmptyCirclePanel />
      )}
    </div>
  );
}

function EmptyCirclePanel() {
  const createMutation = useCreateCircleMutation();
  const joinMutation = useJoinCircleMutation();
  const [name, setName] = useState('');
  const [emblem, setEmblem] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    const nameValidation = validateCircleName(name);
    if (!nameValidation.ok) {
      setCreateError(CERCLES.create.invalidName);
      return;
    }
    const emblemValidation = validateCircleEmblem(emblem);
    if (!emblemValidation.ok) {
      setCreateError(CERCLES.create.invalidEmblem);
      return;
    }
    createMutation.mutate(
      { name: nameValidation.name, emblem: emblemValidation.emblem },
      { onError: (error) => setCreateError(circleErrorMessage(error)) },
    );
  }

  function submitJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setJoinError(null);
    const code = normalizeCircleCode(inviteCode);
    if (code.length !== CIRCLE_CODE_LENGTH) {
      setJoinError(CERCLES.join.invalidCode);
      return;
    }
    joinMutation.mutate(code, {
      onError: (error) => setJoinError(circleErrorMessage(error)),
    });
  }

  return (
    <div className="space-y-6">
      <section className="rounded-sheet border border-dashed border-veil bg-cabinet-sunk p-5">
        <h2 className="font-display text-xl tracking-tight text-vellum">{CERCLES.empty.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-vellum/70">{CERCLES.empty.description}</p>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section
          aria-labelledby="cercles-create-title"
          className="min-w-0 rounded-sheet border border-veil bg-cabinet-raised p-5"
        >
          <h2 id="cercles-create-title" className="font-display text-xl tracking-tight text-vellum">
            {CERCLES.create.title}
          </h2>
          <form className="mt-4 space-y-4" onSubmit={submitCreate} noValidate>
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <label htmlFor="cercle-name" className={labelClass}>
                  {CERCLES.create.nameLabel}
                </label>
                <span className="font-mono text-[11px] tabular-nums text-vellum/65">
                  {CERCLES.create.nameCounter(circleNameLength(name))}
                </span>
              </div>
              <input
                id="cercle-name"
                name="name"
                type="text"
                autoComplete="off"
                value={name}
                onChange={(event) => setName(event.target.value)}
                aria-describedby="cercle-name-hint"
                className={inputClass}
              />
              <p id="cercle-name-hint" className="text-xs leading-relaxed text-vellum/55">
                {CERCLES.create.nameHint}
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <label htmlFor="cercle-emblem" className={labelClass}>
                  {CERCLES.create.emblemLabel}
                </label>
                <span className="font-mono text-[11px] tabular-nums text-vellum/65">
                  {CERCLES.create.emblemCounter(circleEmblemLength(emblem))}
                </span>
              </div>
              <input
                id="cercle-emblem"
                name="emblem"
                type="text"
                autoComplete="off"
                value={emblem}
                onChange={(event) => setEmblem(event.target.value)}
                aria-describedby="cercle-emblem-hint"
                className={inputClass}
              />
              <p id="cercle-emblem-hint" className="text-xs leading-relaxed text-vellum/55">
                {CERCLES.create.emblemHint}
              </p>
            </div>

            {createError ? <FormError message={createError} /> : null}

            <button
              type="submit"
              className={primaryButtonClass}
              disabled={createMutation.isPending}
              aria-busy={createMutation.isPending}
            >
              {createMutation.isPending ? CERCLES.create.submitting : CERCLES.create.submit}
            </button>
          </form>
        </section>

        <section
          aria-labelledby="cercles-join-title"
          className="min-w-0 rounded-sheet border border-veil bg-cabinet-raised p-5"
        >
          <h2 id="cercles-join-title" className="font-display text-xl tracking-tight text-vellum">
            {CERCLES.join.title}
          </h2>
          <form className="mt-4 space-y-4" onSubmit={submitJoin} noValidate>
            <div className="space-y-1.5">
              <label htmlFor="cercle-code" className={labelClass}>
                {CERCLES.join.codeLabel}
              </label>
              <input
                id="cercle-code"
                name="inviteCode"
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={CIRCLE_CODE_LENGTH}
                placeholder={CERCLES.join.placeholder}
                value={inviteCode}
                onChange={(event) => setInviteCode(normalizeCircleCode(event.target.value))}
                aria-describedby="cercle-code-hint"
                className={`${inputClass} font-mono uppercase tracking-[0.2em]`}
              />
              <p id="cercle-code-hint" className="text-xs leading-relaxed text-vellum/55">
                {CERCLES.join.codeHint}
              </p>
            </div>

            {joinError ? <FormError message={joinError} /> : null}

            <button
              type="submit"
              className={outlineButtonClass}
              disabled={joinMutation.isPending}
              aria-busy={joinMutation.isPending}
            >
              {joinMutation.isPending ? CERCLES.join.submitting : CERCLES.join.submit}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

function copyWithFallback(text: string): boolean {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(area);
    return copied;
  } catch {
    return false;
  }
}

function CircleView({
  circle,
  maxMembers,
  leaderboardRank,
  userId,
  onNotice,
}: {
  circle: CircleState;
  maxMembers: number;
  leaderboardRank: number | null;
  userId: string;
  onNotice: (message: string) => void;
}) {
  return (
    <div className="space-y-6">
      <CircleHeader circle={circle} leaderboardRank={leaderboardRank} />
      <WeeklySection weekly={circle.weekly} onNotice={onNotice} />
      <MembersSection circle={circle} maxMembers={maxMembers} userId={userId} onNotice={onNotice} />
    </div>
  );
}

function CircleHeader({
  circle,
  leaderboardRank,
}: {
  circle: CircleState;
  leaderboardRank: number | null;
}) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const owner = circle.members.find((member) => member.id === circle.ownerId);
  const ownerPseudo = owner?.pseudo ?? CERCLES.members.unknownPseudo;

  async function copyCode() {
    setCopyState('idle');
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(circle.inviteCode);
        setCopyState('copied');
        return;
      }
    } catch {
      // Le repli ci-dessous tente la copie synchrone.
    }
    setCopyState(copyWithFallback(circle.inviteCode) ? 'copied' : 'failed');
  }

  let copyMessage = '';
  if (copyState === 'copied') copyMessage = CERCLES.header.copiedAnnounce(circle.inviteCode);
  if (copyState === 'failed') copyMessage = CERCLES.header.copyFailed;

  return (
    <section
      aria-labelledby="cercle-header-title"
      className="min-w-0 rounded-sheet border border-veil bg-cabinet-raised p-5"
    >
      <div className="flex flex-wrap items-start gap-4">
        <span aria-hidden="true" className="text-4xl leading-none">
          {circle.emblem}
        </span>
        <div className="min-w-0 flex-1">
          <h2
            id="cercle-header-title"
            className="break-words font-display text-2xl tracking-tight text-vellum"
          >
            {circle.name}
          </h2>
          <p className="mt-1 break-words text-sm text-vellum/65">
            {CERCLES.header.ownerLine(ownerPseudo)}
          </p>
          {leaderboardRank !== null ? (
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-brass">
              {CERCLES.leaderboard.yourRank(leaderboardRank)}
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-5 border-t border-veil pt-4">
        <p className={labelClass}>{CERCLES.header.inviteTitle}</p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <code className="inline-flex min-h-11 items-center rounded-sheet border border-veil bg-cabinet-sunk px-4 font-mono text-base tracking-[0.24em] text-brass">
            {circle.inviteCode}
          </code>
          <button type="button" className={outlineButtonClass} onClick={() => void copyCode()}>
            {copyState === 'copied' ? CERCLES.header.copied : CERCLES.header.copy}
          </button>
        </div>
        <p aria-live="polite" className="mt-2 min-h-[16px] text-xs text-vellum/60">
          {copyMessage}
        </p>
      </div>
    </section>
  );
}

type CircleTierState = CircleState['weekly']['tiers'][number];
type CircleRarityState = CircleState['weekly']['rarityCounts'];

function WeeklyTier({
  tier,
  distinctCards,
  rarityCounts,
  pending,
  disabled,
  onClaim,
}: {
  tier: CircleTierState;
  distinctCards: number;
  rarityCounts: CircleRarityState;
  pending: boolean;
  disabled: boolean;
  onClaim: (tierId: CircleTierState['id']) => void;
}) {
  const conditions = [CERCLES.weekly.tierConditions.distinct(distinctCards, tier.distinctCards)];
  if (tier.epiques > 0) {
    conditions.push(CERCLES.weekly.tierConditions.epiques(rarityCounts.epiques, tier.epiques));
  }
  if (tier.legendaires > 0) {
    conditions.push(
      CERCLES.weekly.tierConditions.legendaires(rarityCounts.legendaires, tier.legendaires),
    );
  }
  if (tier.mythiques > 0) {
    conditions.push(
      CERCLES.weekly.tierConditions.mythiques(rarityCounts.mythiques, tier.mythiques),
    );
  }

  return (
    <li className="min-w-0 rounded-sheet border border-veil bg-cabinet-sunk p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="min-w-0 break-words font-display text-lg tracking-tight text-vellum">
          {tier.label}
        </h4>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-brass">
          {CERCLES.weekly.tierReward(tier.rewardEcus)}
        </p>
      </div>

      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums text-vellum/65">
        {conditions.map((condition) => (
          <li key={condition}>{condition}</li>
        ))}
      </ul>

      <div className="mt-3">
        {tier.claimed ? (
          <p className="text-sm font-medium text-brass">{CERCLES.weekly.claimed}</p>
        ) : tier.claimable ? (
          <button
            type="button"
            className={primaryButtonClass}
            disabled={disabled}
            aria-busy={pending}
            onClick={() => onClaim(tier.id)}
          >
            {pending ? CERCLES.weekly.claiming : CERCLES.weekly.claim(tier.rewardEcus)}
          </button>
        ) : (
          <button type="button" className={outlineButtonClass} disabled>
            {CERCLES.weekly.tierLocked}
          </button>
        )}
      </div>
    </li>
  );
}

function WeeklySection({
  weekly,
  onNotice,
}: {
  weekly: CircleState['weekly'];
  onNotice: (message: string) => void;
}) {
  const claimMutation = useClaimWeeklyMutation();
  const [claimError, setClaimError] = useState<string | null>(null);
  const target = weekly.target > 0 ? weekly.target : 1;
  const clampedDistinct = Math.min(weekly.distinctCards, target);
  const progressPercent = Math.round((clampedDistinct / target) * 100);
  const rarities = weekly.rarityCounts;

  function submitClaim(tierId: CircleTierState['id']) {
    setClaimError(null);
    claimMutation.mutate(tierId, {
      onSuccess: (result) => {
        onNotice(CERCLES.weekly.claimSuccess(result.rewardEcus, result.balance));
      },
      onError: (error) => setClaimError(circleErrorMessage(error)),
    });
  }

  return (
    <section
      aria-labelledby="cercle-weekly-title"
      className="min-w-0 rounded-sheet border border-veil bg-cabinet-raised p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="cercle-weekly-title" className="font-display text-xl tracking-tight text-vellum">
          {CERCLES.weekly.title}
        </h2>
        <p className="font-mono text-[11px] tabular-nums uppercase tracking-[0.14em] text-brass">
          {CERCLES.weekly.progress(weekly.distinctCards, weekly.target)}
        </p>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={weekly.target}
        aria-valuenow={clampedDistinct}
        aria-label={CERCLES.weekly.barLabel(weekly.distinctCards, weekly.target)}
        className="mt-4 h-2.5 w-full overflow-hidden rounded-sheet border border-veil bg-cabinet-sunk"
      >
        <div
          className="h-full bg-brass transition-[width] duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <ul className="mt-4 flex flex-wrap gap-2">
        <li className="inline-flex min-h-9 items-center rounded-sheet border border-veil bg-cabinet-sunk px-3 py-1 font-mono text-xs tabular-nums text-vellum/80">
          {CERCLES.weekly.progress(weekly.distinctCards, weekly.target)}
        </li>
        <li className="inline-flex min-h-9 items-center rounded-sheet border border-veil bg-cabinet-sunk px-3 py-1 font-mono text-xs tabular-nums text-vellum/80">
          {CERCLES.weekly.rarity.epiques(rarities.epiques)}
        </li>
        <li className="inline-flex min-h-9 items-center rounded-sheet border border-veil bg-cabinet-sunk px-3 py-1 font-mono text-xs tabular-nums text-vellum/80">
          {CERCLES.weekly.rarity.legendaires(rarities.legendaires)}
        </li>
        <li className="inline-flex min-h-9 items-center rounded-sheet border border-veil bg-cabinet-sunk px-3 py-1 font-mono text-xs tabular-nums text-vellum/80">
          {CERCLES.weekly.rarity.mythiques(rarities.mythiques)}
        </li>
      </ul>

      <h3 className="mt-5 font-display text-lg tracking-tight text-vellum">
        {CERCLES.weekly.tiersTitle}
      </h3>
      <ul className="mt-3 space-y-3">
        {weekly.tiers.map((tier) => (
          <WeeklyTier
            key={tier.id}
            tier={tier}
            distinctCards={weekly.distinctCards}
            rarityCounts={rarities}
            pending={claimMutation.isPending && claimMutation.variables === tier.id}
            disabled={claimMutation.isPending}
            onClaim={submitClaim}
          />
        ))}
      </ul>

      {claimError ? (
        <div className="mt-3">
          <FormError message={claimError} />
        </div>
      ) : null}
    </section>
  );
}

function MembersSection({
  circle,
  maxMembers,
  userId,
  onNotice,
}: {
  circle: CircleState;
  maxMembers: number;
  userId: string;
  onNotice: (message: string) => void;
}) {
  const leaveMutation = useLeaveCircleMutation();
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const isOwner = circle.ownerId === userId;

  function submitLeave() {
    setLeaveError(null);
    leaveMutation.mutate(undefined, {
      onSuccess: () => {
        setConfirmingLeave(false);
        onNotice(CERCLES.members.leaveSuccess);
      },
      onError: (error) => setLeaveError(circleErrorMessage(error)),
    });
  }

  return (
    <section
      aria-labelledby="cercle-members-title"
      className="min-w-0 rounded-sheet border border-veil bg-cabinet-raised p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="cercle-members-title" className="font-display text-xl tracking-tight text-vellum">
          {CERCLES.members.title(circle.members.length, maxMembers)}
        </h2>
      </div>

      <ul className="mt-4 space-y-3">
        {circle.members.map((member) => (
          <MemberRow key={member.id} member={member} isSelf={member.id === userId} />
        ))}
      </ul>

      <div className="mt-5 border-t border-veil pt-4">
        {confirmingLeave ? (
          <fieldset
            aria-label={CERCLES.members.leaveConfirmLabel}
            className="min-w-0 rounded-sheet border border-oxide/40 bg-cabinet-sunk p-4"
          >
            <legend className="sr-only">{CERCLES.members.leaveConfirmLabel}</legend>
            <p className="text-sm font-medium text-vellum">{CERCLES.members.leaveConfirmTitle}</p>
            <p className="mt-1 text-sm leading-relaxed text-vellum/70">
              {isOwner ? CERCLES.members.leaveConfirmOwnerBody : CERCLES.members.leaveConfirmBody}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className={outlineButtonClass}
                disabled={leaveMutation.isPending}
                aria-busy={leaveMutation.isPending}
                onClick={submitLeave}
              >
                {leaveMutation.isPending ? CERCLES.members.leaving : CERCLES.members.leaveConfirm}
              </button>
              <button
                type="button"
                className={outlineButtonClass}
                disabled={leaveMutation.isPending}
                onClick={() => setConfirmingLeave(false)}
              >
                {CERCLES.members.leaveCancel}
              </button>
            </div>
          </fieldset>
        ) : (
          <button
            type="button"
            className={outlineButtonClass}
            onClick={() => {
              setLeaveError(null);
              setConfirmingLeave(true);
            }}
          >
            {CERCLES.members.leave}
          </button>
        )}
        {leaveError ? (
          <div className="mt-3">
            <FormError message={leaveError} />
          </div>
        ) : null}
      </div>
    </section>
  );
}

function MemberRow({ member, isSelf }: { member: CircleMember; isSelf: boolean }) {
  return (
    <li className="min-w-0 rounded-sheet border border-veil bg-cabinet-sunk p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="min-w-0 break-words text-sm font-medium text-vellum">
          {member.pseudo ?? CERCLES.members.unknownPseudo}
          {isSelf ? (
            <span className="ml-2 font-mono text-[11px] uppercase tracking-[0.14em] text-brass">
              {CERCLES.members.you}
            </span>
          ) : null}
        </p>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-brass">
          {member.role === 'OWNER' ? CERCLES.members.ownerRole : CERCLES.members.memberRole}
        </p>
      </div>
      <p className="mt-1 text-xs text-vellum/55">
        {CERCLES.members.joinedAt(circleDateLabel(member.joinedAt))}
      </p>
    </li>
  );
}

function LeaderboardRow({ entry, isViewer }: { entry: CircleLeaderboardEntry; isViewer: boolean }) {
  return (
    <li
      className={[
        'min-w-0 rounded-sheet border p-3',
        isViewer ? 'border-brass bg-brass/10' : 'border-veil bg-cabinet-sunk',
      ].join(' ')}
    >
      <div className="flex flex-wrap items-start gap-3">
        <span className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-sheet border border-veil bg-cabinet px-2 font-mono text-xs tabular-nums text-brass">
          {entry.rank}
        </span>
        <span aria-hidden="true" className="text-2xl leading-none">
          {entry.emblem}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="min-w-0 break-words font-display text-lg tracking-tight text-vellum">
              {entry.name}
            </h3>
            {isViewer ? (
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-brass">
                {CERCLES.leaderboard.yourCircle}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-vellum/65">
            {CERCLES.leaderboard.members(entry.members)} ·{' '}
            {CERCLES.leaderboard.cards(entry.distinctCards, entry.target)} ·{' '}
            {CERCLES.leaderboard.tiersReached(entry.tiersReached, CIRCLE_WEEKLY_TIERS.length)}
          </p>
        </div>
      </div>
    </li>
  );
}

function LeaderboardPanel() {
  const [offset, setOffset] = useState(0);
  const query = useQuery(circleLeaderboardQueryOptions(LEADERBOARD_PAGE_SIZE, offset));

  if (query.isPending) {
    return <p className="text-sm text-vellum/70">{CERCLES.loadingLeaderboard}</p>;
  }

  if (query.isError) {
    return (
      <ErrorPanel
        title={CERCLES.errorLeaderboardTitle}
        message={circleErrorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    );
  }

  const data: CircleLeaderboardData = query.data;
  if (!data.enabled) return <DisabledPanel />;

  const page = Math.floor(offset / LEADERBOARD_PAGE_SIZE) + 1;
  const viewerCircle = data.circle;

  return (
    <section aria-labelledby="cercles-leaderboard-title" className="min-w-0 space-y-4">
      <div>
        <h2
          id="cercles-leaderboard-title"
          className="font-display text-xl tracking-tight text-vellum"
        >
          {CERCLES.leaderboard.title}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-vellum/70">
          {CERCLES.leaderboard.subtitle}
        </p>
      </div>

      {viewerCircle ? (
        <p className="rounded-sheet border border-brass/40 bg-cabinet-raised px-4 py-3 text-sm text-vellum">
          {CERCLES.leaderboard.yourRank(viewerCircle.rank)} · {viewerCircle.emblem}{' '}
          <span className="break-words">{viewerCircle.name}</span>
        </p>
      ) : null}

      {data.leaderboard.length === 0 ? (
        <p className="rounded-sheet border border-dashed border-veil bg-cabinet-sunk p-5 text-sm leading-relaxed text-vellum/70">
          {CERCLES.leaderboard.empty}
        </p>
      ) : (
        <ol className="space-y-3">
          {data.leaderboard.map((entry) => (
            <LeaderboardRow
              key={entry.id}
              entry={entry}
              isViewer={viewerCircle !== null && entry.id === viewerCircle.id}
            />
          ))}
        </ol>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={outlineButtonClass}
          disabled={offset === 0}
          onClick={() => setOffset((value) => Math.max(0, value - LEADERBOARD_PAGE_SIZE))}
        >
          {CERCLES.leaderboard.previous}
        </button>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
          {CERCLES.leaderboard.page(page)}
        </p>
        <button
          type="button"
          className={outlineButtonClass}
          disabled={data.leaderboard.length < LEADERBOARD_PAGE_SIZE}
          onClick={() => setOffset((value) => value + LEADERBOARD_PAGE_SIZE)}
        >
          {CERCLES.leaderboard.next}
        </button>
      </div>
    </section>
  );
}
