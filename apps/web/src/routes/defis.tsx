import type { GeoQuestionAnswer } from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate } from '@tanstack/react-router';
import { type KeyboardEvent, useRef, useState } from 'react';
import { DefiReview } from '../components/defi-review';
import { outlineButtonClass, primaryButtonClass } from '../components/ui/button-classes';
import { RoomHeader } from '../components/ui/room-rules';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import {
  DEFIS,
  duelDateLabel,
  duelOpponentPseudo,
  duelStatusLabel,
  questionKindLabel,
} from '../content/defis';
import {
  dailyChallengeQueryOptions,
  defisErrorMessage,
  duelPreviewQueryOptions,
  duelQueryOptions,
  duelsQueryOptions,
  type GeoDailyResult,
  type GeoDuel,
  type GeoDuelCreated,
  type GeoQuestion,
  type PlayDuelInput,
  useCreateDuelMutation,
  useDeclineDuelMutation,
  usePlayDuelMutation,
  useSubmitDailyMutation,
} from '../lib/defis';
import { type FriendEntry, friendsQueryOptions } from '../lib/friends';
import { useSessionState } from '../lib/session';

const TABS = ['daily', 'duels'] as const;
type Tab = (typeof TABS)[number];

const tabBaseClass =
  'inline-flex min-h-11 items-center rounded-[2px] px-4 font-mono text-xs uppercase tracking-[0.16em] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass';

function tabStateClass(active: boolean): string {
  return active ? 'bg-brass text-cabinet' : 'text-vellum/65 hover:text-brass';
}

function nextTabFor(key: string, current: Tab): Tab | null {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowLeft':
      return current === 'daily' ? 'duels' : 'daily';
    case 'Home':
      return 'daily';
    case 'End':
      return 'duels';
    default:
      return null;
  }
}

export const Route = createFileRoute('/defis')({
  component: DefisPage,
});

function DefisPage() {
  const session = useSessionState();

  return (
    <section>
      <RoomHeader
        room="defis"
        eyebrow={DEFIS.eyebrow}
        title={DEFIS.title}
        subtitle={DEFIS.subtitle}
      />

      <div className="mt-8">
        {session.status === 'loading' ? (
          <p className="text-sm text-vellum/70">{DEFIS.loadingSession}</p>
        ) : session.status === 'unavailable' ? (
          <SessionUnavailable onRetry={session.retry} />
        ) : session.status === 'anonymous' ? (
          <Navigate to="/login" replace />
        ) : session.isGuest ? (
          <Navigate to="/decouverte" replace />
        ) : (
          <DefisBody userId={session.user.id} />
        )}
      </div>
    </section>
  );
}

function DefisBody({ userId }: { userId: string }) {
  const [tab, setTab] = useState<Tab>('daily');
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
        aria-label={DEFIS.tabsLabel}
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
              id={`defis-tab-${entry}`}
              aria-selected={active}
              aria-controls={`defis-panel-${entry}`}
              tabIndex={active ? 0 : -1}
              className={`${tabBaseClass} ${tabStateClass(active)}`}
              onClick={() => setTab(entry)}
              onKeyDown={onTabKeyDown}
            >
              {DEFIS.tabs[entry]}
            </button>
          );
        })}
      </div>

      {TABS.map((entry) => {
        const active = tab === entry;
        return (
          <div
            key={entry}
            role="tabpanel"
            id={`defis-panel-${entry}`}
            aria-labelledby={`defis-tab-${entry}`}
            hidden={!active}
            className={active ? 'min-w-0' : 'hidden min-w-0'}
          >
            {entry === 'daily' ? <DailyPanel /> : <DuelsPanel userId={userId} />}
          </div>
        );
      })}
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
        {DEFIS.retry}
      </button>
    </div>
  );
}

function DisabledPanel({ title, description }: { title: string; description: string }) {
  return (
    <section className="rounded-sheet border border-dashed border-veil bg-cabinet-sunk p-5">
      <h2 className="font-display text-lg tracking-tight text-vellum">{title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-vellum/70">{description}</p>
    </section>
  );
}

function optionClass(selected: boolean): string {
  return [
    'flex min-h-11 w-full items-start gap-3 rounded-sheet border px-4 py-3 text-left text-sm leading-relaxed transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass',
    selected
      ? 'border-brass bg-brass/10 text-vellum'
      : 'border-veil bg-cabinet-sunk text-vellum/80 hover:border-brass/50',
  ].join(' ');
}

interface QuestionFlowProps {
  questions: readonly GeoQuestion[];
  submitting: boolean;
  submitLabel: string;
  submittingLabel: string;
  error: string | null;
  onSubmit: (answers: GeoQuestionAnswer[]) => void;
}

function QuestionFlow({
  questions,
  submitting,
  submitLabel,
  submittingLabel,
  error,
  onSubmit,
}: QuestionFlowProps) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const current = questions[index];
  if (!current) return null;

  const total = questions.length;
  const answeredCount = questions.filter((question) => answers[question.id]).length;
  const allAnswered = answeredCount === total;
  const currentSelected = answers[current.id];
  const isLast = index === total - 1;

  function select(questionId: string, optionId: string) {
    setAnswers((previous) => ({ ...previous, [questionId]: optionId }));
  }

  function submit() {
    if (!allAnswered) return;
    onSubmit(
      questions.map((question) => ({
        questionId: question.id,
        optionId: answers[question.id] ?? '',
      })),
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
          {DEFIS.daily.questionCounter(index + 1, total)}
        </p>
        <p className="font-mono text-[11px] tabular-nums uppercase tracking-[0.14em] text-brass">
          {DEFIS.daily.answered(answeredCount, total)}
        </p>
      </div>

      <section
        aria-labelledby={`defis-question-${current.id}`}
        className="rounded-sheet border border-veil bg-cabinet-raised p-4 md:p-5"
      >
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-brass">
          {questionKindLabel(current.kind)}
        </p>
        <h3
          id={`defis-question-${current.id}`}
          className="mt-2 break-words font-display text-xl leading-snug tracking-tight text-vellum"
        >
          {current.prompt}
        </h3>

        <fieldset className="mt-4 min-w-0 space-y-2">
          <legend className="sr-only">{DEFIS.daily.optionsLabel}</legend>
          {current.options.map((option, optionIndex) => {
            const selected = currentSelected === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                disabled={submitting}
                className={optionClass(selected)}
                onClick={() => select(current.id, option.id)}
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] border border-current font-mono text-xs"
                >
                  {String.fromCharCode(65 + optionIndex)}
                </span>
                <span className="min-w-0 break-words">{option.label}</span>
              </button>
            );
          })}
        </fieldset>
      </section>

      {error ? (
        <p
          role="alert"
          className="rounded-sheet border border-oxide/50 bg-cabinet-raised px-4 py-3 text-sm leading-relaxed text-oxide-text"
        >
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {index > 0 ? (
          <button
            type="button"
            className={outlineButtonClass}
            disabled={submitting}
            onClick={() => setIndex((value) => Math.max(0, value - 1))}
          >
            {DEFIS.daily.previous}
          </button>
        ) : null}
        {!isLast ? (
          <button
            type="button"
            className={primaryButtonClass}
            disabled={!currentSelected}
            onClick={() => setIndex((value) => Math.min(total - 1, value + 1))}
          >
            {DEFIS.daily.next}
          </button>
        ) : (
          <button
            type="button"
            className={primaryButtonClass}
            disabled={!allAnswered || submitting}
            aria-busy={submitting}
            onClick={submit}
          >
            {submitting ? submittingLabel : submitLabel}
          </button>
        )}
      </div>
    </div>
  );
}

function DailyResultPanel({
  questions,
  result,
  submittedAnswers,
}: {
  questions: readonly GeoQuestion[];
  result: GeoDailyResult;
  submittedAnswers: GeoQuestionAnswer[] | null;
}) {
  const selectedByQuestion = new Map(
    (submittedAnswers ?? []).map((answer) => [answer.questionId, answer.optionId]),
  );

  return (
    <section
      aria-labelledby="defis-daily-result"
      role="status"
      className="space-y-4 rounded-sheet border border-brass/40 bg-cabinet-raised p-5"
    >
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-brass">
          {DEFIS.daily.resultTitle}
        </p>
        <h2
          id="defis-daily-result"
          className="mt-1 font-display text-2xl tracking-tight text-vellum"
        >
          {DEFIS.daily.resultScore(result.correctCount, 3)}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-vellum/80">
          {DEFIS.daily.resultReward(result.rewardEcus)}
        </p>
        <p className="mt-1 text-sm leading-relaxed text-vellum/60">
          {DEFIS.daily.resultRewardDetail(result.rewardEcus)}
        </p>
      </div>

      <div>
        <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
          {DEFIS.daily.correctionTitle}
        </h3>
        <ul className="mt-2 space-y-3">
          {questions.map((question) => {
            const correctOptionId = result.correctAnswers[question.id];
            const correctLabel =
              question.options.find((option) => option.id === correctOptionId)?.label ??
              DEFIS.daily.notAnswered;
            const submittedOptionId = selectedByQuestion.get(question.id);
            const submittedLabel = submittedOptionId
              ? (question.options.find((option) => option.id === submittedOptionId)?.label ??
                DEFIS.daily.notAnswered)
              : null;
            return (
              <li
                key={question.id}
                className="rounded-sheet border border-veil bg-cabinet-sunk p-3 text-sm"
              >
                <p className="break-words text-vellum/85">{question.prompt}</p>
                {submittedLabel ? (
                  <p className="mt-1 break-words text-vellum/65">
                    {DEFIS.daily.yourAnswer(submittedLabel)}
                  </p>
                ) : null}
                <p className="mt-1 break-words text-brass">
                  {DEFIS.daily.correctAnswer(correctLabel)}
                </p>
              </li>
            );
          })}
        </ul>
      </div>

      <p className="text-sm leading-relaxed text-vellum/60">{DEFIS.daily.alreadyPlayedHint}</p>
    </section>
  );
}

function DailyPanel() {
  const dailyQuery = useQuery(dailyChallengeQueryOptions);
  const mutation = useSubmitDailyMutation();
  const [submittedAnswers, setSubmittedAnswers] = useState<GeoQuestionAnswer[] | null>(null);

  if (dailyQuery.isPending) {
    return <p className="text-sm text-vellum/70">{DEFIS.loading}</p>;
  }

  if (dailyQuery.isError) {
    return (
      <ErrorPanel
        title={DEFIS.errorTitle}
        message={defisErrorMessage(dailyQuery.error)}
        onRetry={() => void dailyQuery.refetch()}
      />
    );
  }

  const daily = dailyQuery.data;
  if (!daily.enabled) {
    return (
      <DisabledPanel
        title={DEFIS.daily.disabledTitle}
        description={DEFIS.daily.disabledDescription}
      />
    );
  }

  const questions = daily.questions;
  const result = daily.played && daily.result ? daily.result : (mutation.data ?? null);

  if (result) {
    return (
      <DailyResultPanel questions={questions} result={result} submittedAnswers={submittedAnswers} />
    );
  }

  const submitError = mutation.isError ? defisErrorMessage(mutation.error) : null;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl tracking-tight text-vellum">{DEFIS.daily.heading}</h2>
        <p className="mt-1 text-sm leading-relaxed text-vellum/70">{DEFIS.daily.description}</p>
      </div>

      <QuestionFlow
        questions={questions}
        submitting={mutation.isPending}
        submitLabel={DEFIS.daily.submit}
        submittingLabel={DEFIS.daily.submitting}
        error={submitError}
        onSubmit={(answers) => {
          setSubmittedAnswers(answers);
          mutation.mutate(answers);
        }}
      />
    </div>
  );
}

interface FriendsPickerProps {
  friendsQuery: {
    isPending: boolean;
    isError: boolean;
    error: unknown;
    data: { friends: FriendEntry[] } | undefined;
    refetch: () => unknown;
  };
  onPick: (friend: { id: string; pseudo: string }) => void;
}

function FriendsPicker({ friendsQuery, onPick }: FriendsPickerProps) {
  const acceptedFriends =
    friendsQuery.data?.friends.filter((friend) => friend.status === 'ACCEPTED') ?? [];

  return (
    <section
      aria-labelledby="defis-choose-friend"
      className="rounded-sheet border border-veil bg-cabinet-raised p-4 md:p-5"
    >
      <h3 id="defis-choose-friend" className="font-display text-lg tracking-tight text-vellum">
        {DEFIS.duels.chooseFriendTitle}
      </h3>
      {friendsQuery.isPending ? (
        <p className="mt-3 text-sm text-vellum/70">{DEFIS.duels.friendsLoading}</p>
      ) : friendsQuery.isError ? (
        <ErrorPanel
          title={DEFIS.duels.friendsError}
          message={defisErrorMessage(friendsQuery.error)}
          onRetry={() => void friendsQuery.refetch()}
        />
      ) : acceptedFriends.length === 0 ? (
        <div className="mt-3 space-y-2">
          <p className="text-sm leading-relaxed text-vellum/75">{DEFIS.duels.noFriends}</p>
          <p className="text-sm leading-relaxed text-vellum/60">{DEFIS.duels.noFriendsHint}</p>
          <Link to="/friends" className={outlineButtonClass}>
            {DEFIS.duels.friendsLink}
          </Link>
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {acceptedFriends.map((friend) => {
            const pseudo = friend.player.pseudo ?? 'Adversaire';
            return (
              <li key={friend.id}>
                <button
                  type="button"
                  className={`${outlineButtonClass} w-full justify-start break-words`}
                  onClick={() => onPick({ id: friend.player.id, pseudo })}
                >
                  {DEFIS.duels.friendChoice(pseudo)}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function DuelsPanel({ userId }: { userId: string }) {
  const duelsQuery = useQuery(duelsQueryOptions);
  const declineMutation = useDeclineDuelMutation();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [challenging, setChallenging] = useState<{ id: string; pseudo: string } | null>(null);
  const [playingDuelId, setPlayingDuelId] = useState<string | null>(null);
  const [createdReview, setCreatedReview] = useState<GeoDuelCreated | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [declineError, setDeclineError] = useState<string | null>(null);

  const friendsQuery = useQuery({
    ...friendsQueryOptions,
    enabled: pickerOpen && challenging === null,
  });

  if (duelsQuery.isPending) {
    return <p className="text-sm text-vellum/70">{DEFIS.loadingDuels}</p>;
  }

  if (duelsQuery.isError) {
    return (
      <ErrorPanel
        title={DEFIS.errorDuelsTitle}
        message={defisErrorMessage(duelsQuery.error)}
        onRetry={() => void duelsQuery.refetch()}
      />
    );
  }

  const duels = duelsQuery.data;
  if (!duels.enabled) {
    return (
      <DisabledPanel
        title={DEFIS.duels.disabledTitle}
        description={DEFIS.duels.disabledDescription}
      />
    );
  }

  if (playingDuelId) {
    return (
      <DuelPlayPanel duelId={playingDuelId} userId={userId} onBack={() => setPlayingDuelId(null)} />
    );
  }

  if (challenging) {
    return (
      <ChallengePanel
        userId={userId}
        opponentId={challenging.id}
        pseudo={challenging.pseudo}
        onBack={() => setChallenging(null)}
        onSent={(result) => {
          setNotice(DEFIS.duels.challengeSent(challenging.pseudo));
          setChallenging(null);
          setPickerOpen(false);
          setCreatedReview(result);
        }}
      />
    );
  }

  const declineBusyId = declineMutation.isPending ? (declineMutation.variables ?? null) : null;

  function handleDecline(duelId: string) {
    setDeclineError(null);
    setNotice(null);
    setCreatedReview(null);
    declineMutation.mutate(duelId, {
      onError: (error) => setDeclineError(defisErrorMessage(error)),
    });
  }

  return (
    <DuelsHome
      userId={userId}
      duels={duels.duels}
      pickerOpen={pickerOpen}
      notice={notice}
      declineError={declineError}
      declineBusyId={declineBusyId}
      createdReview={createdReview}
      friendsQuery={friendsQuery}
      onTogglePicker={() => {
        setNotice(null);
        setCreatedReview(null);
        setPickerOpen((open) => !open);
      }}
      onPickFriend={(friend) => {
        setNotice(null);
        setCreatedReview(null);
        setChallenging(friend);
      }}
      onPlay={(duelId) => {
        setNotice(null);
        setDeclineError(null);
        setCreatedReview(null);
        setPlayingDuelId(duelId);
      }}
      onDecline={handleDecline}
      onDismissReview={() => setCreatedReview(null)}
    />
  );
}

interface DuelsHomeProps {
  userId: string;
  duels: readonly GeoDuel[];
  pickerOpen: boolean;
  notice: string | null;
  declineError: string | null;
  declineBusyId: string | null;
  createdReview: GeoDuelCreated | null;
  friendsQuery: FriendsPickerProps['friendsQuery'];
  onTogglePicker: () => void;
  onPickFriend: (friend: { id: string; pseudo: string }) => void;
  onPlay: (duelId: string) => void;
  onDecline: (duelId: string) => void;
  onDismissReview: () => void;
}

function DuelsHome({
  userId,
  duels,
  pickerOpen,
  notice,
  declineError,
  declineBusyId,
  createdReview,
  friendsQuery,
  onTogglePicker,
  onPickFriend,
  onPlay,
  onDecline,
  onDismissReview,
}: DuelsHomeProps) {
  const received = duels.filter((duel) => duel.opponentId === userId);
  const sent = duels.filter((duel) => duel.challengerId === userId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl tracking-tight text-vellum">{DEFIS.duels.heading}</h2>
          <p className="mt-1 text-sm leading-relaxed text-vellum/70">{DEFIS.duels.description}</p>
        </div>
        <button
          type="button"
          className={pickerOpen ? outlineButtonClass : primaryButtonClass}
          aria-expanded={pickerOpen}
          onClick={onTogglePicker}
        >
          {pickerOpen ? DEFIS.duels.cancelChallenge : DEFIS.duels.challengeFriend}
        </button>
      </div>

      {notice ? (
        <p
          role="status"
          className="rounded-sheet border border-brass/40 bg-cabinet-raised px-4 py-3 text-sm leading-relaxed text-vellum"
        >
          {notice}
          <span className="mt-1 block text-vellum/60">{DEFIS.duels.challengePending}</span>
        </p>
      ) : null}

      {declineError ? (
        <p
          role="alert"
          className="rounded-sheet border border-oxide/50 bg-cabinet-raised px-4 py-3 text-sm leading-relaxed text-oxide-text"
        >
          {declineError}
        </p>
      ) : null}

      {createdReview ? (
        <div className="space-y-4">
          <DefiReview review={createdReview.review} duel={createdReview.duel} viewerId={userId} />
          <BackButton onClick={onDismissReview} />
        </div>
      ) : null}

      {pickerOpen ? <FriendsPicker friendsQuery={friendsQuery} onPick={onPickFriend} /> : null}

      {duels.length === 0 ? (
        <p className="rounded-sheet border border-dashed border-veil bg-cabinet-sunk p-5 text-sm leading-relaxed text-vellum/70">
          {DEFIS.duels.emptyAll}
        </p>
      ) : (
        <div className="space-y-6">
          <DuelGroup
            title={DEFIS.duels.receivedTitle}
            empty={DEFIS.duels.emptyReceived}
            duels={received}
            userId={userId}
            declineBusyId={declineBusyId}
            onPlay={onPlay}
            onDecline={onDecline}
          />
          <DuelGroup
            title={DEFIS.duels.sentTitle}
            empty={DEFIS.duels.emptySent}
            duels={sent}
            userId={userId}
            declineBusyId={null}
            onPlay={onPlay}
            onDecline={onDecline}
          />
        </div>
      )}
    </div>
  );
}

interface DuelGroupProps {
  title: string;
  empty: string;
  duels: readonly GeoDuel[];
  userId: string;
  declineBusyId: string | null;
  onPlay: (duelId: string) => void;
  onDecline: (duelId: string) => void;
}

function DuelGroup({
  title,
  empty,
  duels,
  userId,
  declineBusyId,
  onPlay,
  onDecline,
}: DuelGroupProps) {
  return (
    <section aria-label={title} className="space-y-3">
      <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">{title}</h3>
      {duels.length === 0 ? (
        <p className="text-sm leading-relaxed text-vellum/60">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {duels.map((duel) => (
            <DuelCard
              key={duel.id}
              duel={duel}
              userId={userId}
              declining={declineBusyId === duel.id}
              onPlay={onPlay}
              onDecline={onDecline}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

interface DuelCardProps {
  duel: GeoDuel;
  userId: string;
  declining: boolean;
  onPlay: (duelId: string) => void;
  onDecline: (duelId: string) => void;
}

function DuelCard({ duel, userId, declining, onPlay, onDecline }: DuelCardProps) {
  const isOpponent = duel.opponentId === userId;
  const opponentPseudo = duelOpponentPseudo(duel, userId);
  const status = duelStatusLabel(duel.status, isOpponent);
  const canPlay = isOpponent && duel.status === 'PENDING';
  const headingId = `defis-duel-${duel.id}`;

  return (
    <li>
      <section
        aria-labelledby={headingId}
        className="rounded-sheet border border-veil bg-cabinet-sunk p-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
              {DEFIS.duels.vs(opponentPseudo)}
            </p>
            <h4 id={headingId} className="mt-1 break-words font-display text-lg text-vellum">
              {opponentPseudo}
            </h4>
          </div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-brass">{status}</p>
        </div>

        <p className="mt-2 break-words font-mono text-[11px] tabular-nums text-vellum/75">
          {DEFIS.duels.scoreLine(
            duel.challengerPseudo ?? DEFIS.title,
            duel.challengerScore,
            duel.opponentPseudo ?? DEFIS.title,
            duel.opponentScore,
          )}
        </p>

        <p className="mt-2 text-[11px] leading-relaxed text-vellum/55">
          {DEFIS.duels.createdAt(duelDateLabel(duel.createdAt))} ·{' '}
          {DEFIS.duels.expiresAt(duelDateLabel(duel.expiresAt))}
        </p>

        {canPlay ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className={primaryButtonClass}
              disabled={declining}
              onClick={() => onPlay(duel.id)}
            >
              {DEFIS.duels.play}
            </button>
            <button
              type="button"
              className={outlineButtonClass}
              disabled={declining}
              aria-busy={declining}
              onClick={() => onDecline(duel.id)}
            >
              {declining ? DEFIS.duels.declining : DEFIS.duels.decline}
            </button>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={outlineButtonClass} onClick={() => onPlay(duel.id)}>
              {DEFIS.duels.viewDetail}
            </button>
          </div>
        )}
      </section>
    </li>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className={outlineButtonClass} onClick={onClick}>
      {DEFIS.duels.backToList}
    </button>
  );
}

function DuelPlayPanel({
  duelId,
  userId,
  onBack,
}: {
  duelId: string;
  userId: string;
  onBack: () => void;
}) {
  const detailQuery = useQuery(duelQueryOptions(duelId));
  const playMutation = usePlayDuelMutation();

  if (detailQuery.isPending) {
    return (
      <div className="space-y-4">
        <BackButton onClick={onBack} />
        <p className="text-sm text-vellum/70">{DEFIS.loadingDuel}</p>
      </div>
    );
  }

  if (detailQuery.isError) {
    return (
      <div className="space-y-4">
        <BackButton onClick={onBack} />
        <ErrorPanel
          title={DEFIS.errorDuelTitle}
          message={defisErrorMessage(detailQuery.error)}
          onRetry={() => void detailQuery.refetch()}
        />
      </div>
    );
  }

  const { duel, questions, review } = detailQuery.data;
  const opponentPseudo = duelOpponentPseudo(duel, userId);
  const isOpponent = duel.opponentId === userId;
  const outcome = playMutation.data;
  const submitError = playMutation.isError ? defisErrorMessage(playMutation.error) : null;

  if (outcome) {
    return (
      <div className="space-y-4">
        <BackButton onClick={onBack} />
        <section
          role="status"
          className="rounded-sheet border border-brass/40 bg-cabinet-raised p-5"
        >
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-brass">
            {DEFIS.duels.playTitle(opponentPseudo)}
          </p>
          <h2 className="mt-1 font-display text-2xl tracking-tight text-vellum">
            {DEFIS.duels.playOutcome(outcome.outcome)}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-vellum/80">
            {DEFIS.duels.playReward(outcome.rewardEcus)}
          </p>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-vellum/70">
            {DEFIS.duels.playScore(outcome.duel.opponentScore ?? 0, outcome.duel.challengerScore)}
          </p>
        </section>
        <DefiReview review={outcome.review} duel={outcome.duel} viewerId={userId} />
      </div>
    );
  }

  if (review) {
    return (
      <div className="space-y-5">
        <BackButton onClick={onBack} />
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-brass">
            {DEFIS.duels.detailTitle}
          </p>
          <h2 className="mt-1 font-display text-xl tracking-tight text-vellum">
            {DEFIS.duels.playTitle(opponentPseudo)}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-vellum/70">
            {duelStatusLabel(duel.status, isOpponent)}
          </p>
          {duel.status === 'PENDING' && !isOpponent ? (
            <p className="mt-1 text-sm leading-relaxed text-vellum/60">
              {DEFIS.duels.challengePending}
            </p>
          ) : null}
        </div>
        <DefiReview review={review} duel={duel} viewerId={userId} />
      </div>
    );
  }

  if (duel.status !== 'PENDING' || questions.length === 0) {
    return (
      <div className="space-y-4">
        <BackButton onClick={onBack} />
        <DisabledPanel
          title={DEFIS.duels.detailUnavailableTitle}
          description={DEFIS.duels.detailUnavailableDescription}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <BackButton onClick={onBack} />
      <div>
        <h2 className="font-display text-xl tracking-tight text-vellum">
          {DEFIS.duels.playTitle(opponentPseudo)}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-vellum/70">{DEFIS.duels.playSubtitle}</p>
      </div>

      <QuestionFlow
        key={duelId}
        questions={questions}
        submitting={playMutation.isPending}
        submitLabel={DEFIS.daily.submit}
        submittingLabel={DEFIS.duels.playing}
        error={submitError}
        onSubmit={(answers) => {
          const input: PlayDuelInput = { duelId, answers };
          playMutation.mutate(input);
        }}
      />
    </div>
  );
}

function ChallengePanel({
  userId,
  opponentId,
  pseudo,
  onBack,
  onSent,
}: {
  userId: string;
  opponentId: string;
  pseudo: string;
  onBack: () => void;
  onSent: (result: GeoDuelCreated) => void;
}) {
  const previewQuery = useQuery(duelPreviewQueryOptions(opponentId));
  const createMutation = useCreateDuelMutation();

  const submitError = createMutation.isError ? defisErrorMessage(createMutation.error) : null;

  if (previewQuery.isPending) {
    return (
      <div className="space-y-4">
        <BackButton onClick={onBack} />
        <p className="text-sm text-vellum/70">{DEFIS.loadingPreview}</p>
      </div>
    );
  }

  if (previewQuery.isError) {
    return (
      <div className="space-y-4">
        <BackButton onClick={onBack} />
        <ErrorPanel
          title={DEFIS.errorPreviewTitle}
          message={defisErrorMessage(previewQuery.error)}
          onRetry={() => void previewQuery.refetch()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <BackButton onClick={onBack} />
      <div>
        <h2 className="font-display text-xl tracking-tight text-vellum">
          {DEFIS.duels.challengeTitle(pseudo)}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-vellum/70">
          {DEFIS.duels.challengeSubtitle}
        </p>
      </div>

      <QuestionFlow
        key={`${opponentId}:${previewQuery.data.token}`}
        questions={previewQuery.data.questions}
        submitting={createMutation.isPending}
        submitLabel={DEFIS.duels.challengeSubmit}
        submittingLabel={DEFIS.duels.challengeSending}
        error={submitError}
        onSubmit={(answers) => {
          if (!userId) return;
          createMutation.mutate(
            { opponentId, answers, previewToken: previewQuery.data.token },
            { onSuccess: (result) => onSent(result) },
          );
        }}
      />
    </div>
  );
}
