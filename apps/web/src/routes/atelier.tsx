import { RARITY_LABELS, type Rarity } from '@hexamap/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate } from '@tanstack/react-router';
import { useState } from 'react';
import { outlineButtonClass, primaryButtonClass } from '../components/ui/button-classes';
import { Card } from '../components/ui/Card';
import { RoomHeader } from '../components/ui/room-rules';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import {
  ATELIER,
  ATELIER_ACTIONS,
  ATELIER_EMPTY,
  ATELIER_MELT,
  ATELIER_RULE,
  blockedReasonLabel,
  CRAFT_HOLD_KEYS,
  CRAFT_HOLDS,
  CRAFT_STATUS_LABELS,
  confirmActionLabel,
  craftActionLabel,
  craftSuccessMessage,
  elevatedLabel,
  MELT_ACTIONS,
  meltActionLabel,
  meltConfirmLabel,
  meltConfirmMessage,
  meltDailyCounter,
  meltEligibleLabel,
  meltMissingLabel,
  meltSuccessMessage,
  missingLabel,
  readCraftedTableaux,
  tableauxUpdateMessage,
} from '../content/atelier';
import { exemplairesMark } from '../content/collection';
import { categoryLabelOf } from '../content/tickets';
import {
  atelierErrorMessage,
  atelierQueryKey,
  atelierQueryOptions,
  type CraftGroup,
  type CraftInput,
  craftCards,
  type MeltRarityState,
  type MeltState,
  meltErrorMessage,
  meltQueryOptions,
  useMeltDuplicatesMutation,
} from '../lib/atelier';
import { collectionQueryKey } from '../lib/collection';
import { useSessionState } from '../lib/session';
import { collectionStatsQueryKey } from '../lib/tickets';

const scoreFormatter = new Intl.NumberFormat('fr-FR');

const labelClass = 'font-mono text-xs uppercase tracking-[0.16em] text-vellum/60';
const linkClass =
  'inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.14em] text-brass transition-colors duration-150 hover:text-brass-pale';

interface Notice {
  tone: 'success' | 'error';
  message: string;
  detail?: string;
}

const EMPTY_GROUPS: readonly CraftGroup[] = [];

function groupHeadingId(key: string): string {
  return `atelier-group-${key.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
}

function pendingKeyOf(input: CraftInput | undefined): string | null {
  return input ? `${input.category}:${input.refCode}:${input.rarity}` : null;
}

export const Route = createFileRoute('/atelier')({
  component: AtelierPage,
});

function AtelierPage() {
  const session = useSessionState();

  return (
    <section>
      <RoomHeader
        room="atelier"
        eyebrow={ATELIER.eyebrow}
        title={ATELIER.title}
        subtitle={ATELIER.subtitle}
      />

      <div className="mt-8">
        {session.status === 'loading' ? (
          <p className="text-sm text-vellum/70">{ATELIER.loadingSession}</p>
        ) : session.status === 'unavailable' ? (
          <SessionUnavailable onRetry={session.retry} />
        ) : session.status === 'anonymous' ? (
          <Navigate to="/login" />
        ) : (
          <AtelierBody />
        )}
      </div>
    </section>
  );
}

function RulePanel() {
  return (
    <section
      aria-labelledby="atelier-rule"
      className="rounded-sheet border border-veil bg-cabinet-raised p-5"
    >
      <h2 id="atelier-rule" className="font-display text-lg tracking-tight text-vellum">
        {ATELIER_RULE.title}
      </h2>
      <div className="brass-rule mt-3 w-16" />
      <p className="mt-3 text-[15px] leading-relaxed text-vellum/75">{ATELIER_RULE.threshold}</p>
      <p className="mt-2 font-mono text-[11px] tabular-nums leading-relaxed text-brass">
        {ATELIER_RULE.ladder}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-vellum/70">{ATELIER_RULE.bonus}</p>
      <p className="mt-2 text-sm leading-relaxed text-vellum/70">{ATELIER_RULE.ceiling}</p>
      <p className="mt-2 text-sm leading-relaxed text-vellum/60">{ATELIER_RULE.free}</p>
    </section>
  );
}

function AtelierBody() {
  const queryClient = useQueryClient();
  const atelierQuery = useQuery(atelierQueryOptions);
  const [confirmingKey, setConfirmingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const craft = useMutation({
    mutationFn: craftCards,
    onSuccess: (result) => {
      setConfirmingKey(null);
      const detail = tableauxUpdateMessage(readCraftedTableaux(result));
      setNotice({
        tone: 'success',
        message: craftSuccessMessage({
          nom: result.craftedCard.nom,
          rarity: result.craftedCard.rarity,
          score: result.craftedCard.score,
          bonus: result.bonus,
        }),
        ...(detail ? { detail } : {}),
      });
      void queryClient.invalidateQueries({ queryKey: atelierQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionStatsQueryKey });
    },
    onError: (error) => {
      setNotice({ tone: 'error', message: atelierErrorMessage(error) });
    },
  });

  const craftPending = craft.isPending;
  const pendingKey = craftPending ? pendingKeyOf(craft.variables) : null;
  const groups = atelierQuery.data?.groups ?? EMPTY_GROUPS;

  function startCraft(group: CraftGroup) {
    setNotice(null);
    craft.mutate({ category: group.category, refCode: group.refCode, rarity: group.rarity });
  }

  function requestConfirm(group: CraftGroup) {
    setNotice(null);
    setConfirmingKey(group.key);
  }

  function cancelConfirm() {
    setConfirmingKey(null);
  }

  return (
    <div className="space-y-8">
      <RulePanel />
      <CraftNotice notice={notice} />
      <AtelierGroups
        groups={groups}
        isPending={atelierQuery.isPending}
        isError={atelierQuery.isError}
        pendingKey={pendingKey}
        confirmingKey={confirmingKey}
        craftPending={craftPending}
        onRetry={() => void atelierQuery.refetch()}
        onStartCraft={startCraft}
        onRequestConfirm={requestConfirm}
        onCancel={cancelConfirm}
      />
      <MeltPanel />
    </div>
  );
}

interface CraftNoticeProps {
  notice: Notice | null;
}

function CraftNotice({ notice }: CraftNoticeProps) {
  if (!notice) return null;

  if (notice.tone === 'error') {
    return (
      <p
        role="alert"
        className="rounded-sheet border border-oxide/50 bg-cabinet-raised px-4 py-3 text-sm leading-relaxed text-oxide-text"
      >
        {notice.message}
      </p>
    );
  }

  return (
    <div
      role="status"
      className="rounded-sheet border border-brass/40 bg-cabinet-raised px-4 py-3 text-sm leading-relaxed text-vellum"
    >
      <p>{notice.message}</p>
      {notice.detail ? (
        <p className="mt-1 font-mono text-[11px] tabular-nums text-brass">{notice.detail}</p>
      ) : null}
    </div>
  );
}

interface CraftHoldLinksProps {
  blocked: CraftGroup['blocked'];
}

function CraftHoldLinks({ blocked }: CraftHoldLinksProps) {
  const keys = CRAFT_HOLD_KEYS.filter((key) => blocked[key] > 0);

  return (
    <ul className="flex flex-wrap gap-x-4">
      {keys.map((key) => {
        const hold = CRAFT_HOLDS[key];
        return (
          <li key={key}>
            {'search' in hold ? (
              <Link to={hold.to} search={hold.search} className={linkClass}>
                Voir {hold.room}
              </Link>
            ) : (
              <Link to={hold.to} className={linkClass}>
                Voir {hold.room}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

interface ConfirmCraftButtonsProps {
  group: CraftGroup;
  busy: boolean;
  craftPending: boolean;
  onStartCraft: (group: CraftGroup) => void;
  onCancel: () => void;
}

function ConfirmCraftButtons({
  group,
  busy,
  craftPending,
  onStartCraft,
  onCancel,
}: ConfirmCraftButtonsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className={primaryButtonClass}
        aria-label={confirmActionLabel(group.nom, RARITY_LABELS[group.targetRarity])}
        disabled={craftPending}
        onClick={() => onStartCraft(group)}
      >
        {busy ? ATELIER_ACTIONS.crafting : ATELIER_ACTIONS.confirm}
      </button>
      <button
        type="button"
        className={outlineButtonClass}
        disabled={craftPending}
        onClick={onCancel}
      >
        {ATELIER_ACTIONS.cancel}
      </button>
    </div>
  );
}

interface StartCraftButtonProps {
  group: CraftGroup;
  craftPending: boolean;
  onRequestConfirm: (group: CraftGroup) => void;
}

function StartCraftButton({ group, craftPending, onRequestConfirm }: StartCraftButtonProps) {
  return (
    <button
      type="button"
      className={primaryButtonClass}
      aria-label={craftActionLabel(group.nom)}
      disabled={craftPending}
      onClick={() => onRequestConfirm(group)}
    >
      {ATELIER_ACTIONS.craft}
    </button>
  );
}

interface BlockedCraftPanelProps {
  group: CraftGroup;
}

function BlockedCraftPanel({ group }: BlockedCraftPanelProps) {
  return (
    <div className="space-y-2">
      <p className="text-sm leading-relaxed text-vellum/75">
        {blockedReasonLabel(group.blocked, group.missing)}
      </p>
      <CraftHoldLinks blocked={group.blocked} />
    </div>
  );
}

interface CraftGroupActionsProps {
  group: CraftGroup;
  busy: boolean;
  confirming: boolean;
  craftPending: boolean;
  onStartCraft: (group: CraftGroup) => void;
  onRequestConfirm: (group: CraftGroup) => void;
  onCancel: () => void;
}

function CraftGroupActions({
  group,
  busy,
  confirming,
  craftPending,
  onStartCraft,
  onRequestConfirm,
  onCancel,
}: CraftGroupActionsProps) {
  return (
    <div className="min-w-[200px] flex-1 space-y-3">
      {group.status === 'READY' ? (
        confirming ? (
          <ConfirmCraftButtons
            group={group}
            busy={busy}
            craftPending={craftPending}
            onStartCraft={onStartCraft}
            onCancel={onCancel}
          />
        ) : (
          <StartCraftButton
            group={group}
            craftPending={craftPending}
            onRequestConfirm={onRequestConfirm}
          />
        )
      ) : group.status === 'NEAR' ? (
        <p className="text-sm leading-relaxed text-vellum/70">{missingLabel(group.missing)}</p>
      ) : (
        <BlockedCraftPanel group={group} />
      )}
      {group.blocked.tabled > 0 ? (
        <p className="text-sm leading-relaxed text-vellum/70">
          {elevatedLabel(group.blocked.tabled)}
        </p>
      ) : null}
    </div>
  );
}

interface CraftGroupCardProps {
  group: CraftGroup;
  busy: boolean;
  confirming: boolean;
  craftPending: boolean;
  onStartCraft: (group: CraftGroup) => void;
  onRequestConfirm: (group: CraftGroup) => void;
  onCancel: () => void;
}

function CraftGroupCard({
  group,
  busy,
  confirming,
  craftPending,
  onStartCraft,
  onRequestConfirm,
  onCancel,
}: CraftGroupCardProps) {
  const headingId = groupHeadingId(group.key);

  return (
    <li>
      <section
        aria-labelledby={headingId}
        aria-busy={busy}
        className="rounded-sheet border border-veil bg-cabinet-sunk p-4 md:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={labelClass}>
              {CRAFT_STATUS_LABELS[group.status]} · {categoryLabelOf(group.category)}
            </p>
            <h3 id={headingId} className="mt-1 font-display text-xl tracking-tight text-vellum">
              {group.nom}
            </h3>
          </div>
          <p className="font-mono text-sm tabular-nums text-brass">
            {exemplairesMark(group.total)}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-start gap-4">
          <Card
            type={group.category}
            rarity={group.rarity}
            name={group.nom}
            score={group.score}
            refCode={group.refCode}
            blasonUrl={group.blasonUrl}
            blasonCredit={group.blasonCredit}
            variant="compact"
            className="w-[120px] shrink-0 md:w-[140px]"
          />

          <div className="shrink-0">
            <p className={labelClass}>{ATELIER.previewLabel}</p>
            <Card
              type={group.category}
              rarity={group.targetRarity}
              name={group.nom}
              score={group.targetScore}
              refCode={group.refCode}
              blasonUrl={group.blasonUrl}
              blasonCredit={group.blasonCredit}
              variant="compact"
              source="CRAFT"
              className="mt-2 w-[120px] md:w-[140px]"
            />
            <p className="mt-2 font-mono text-[11px] tabular-nums text-brass">
              {scoreFormatter.format(group.targetScore)} pts
            </p>
            <p className="font-mono text-[11px] tabular-nums text-vellum/60">
              dont {scoreFormatter.format(group.bonus)} de fusion
            </p>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
              {RARITY_LABELS[group.targetRarity]}
            </p>
          </div>

          <CraftGroupActions
            group={group}
            busy={busy}
            confirming={confirming}
            craftPending={craftPending}
            onStartCraft={onStartCraft}
            onRequestConfirm={onRequestConfirm}
            onCancel={onCancel}
          />
        </div>
      </section>
    </li>
  );
}

interface AtelierGroupsProps {
  groups: readonly CraftGroup[];
  isPending: boolean;
  isError: boolean;
  pendingKey: string | null;
  confirmingKey: string | null;
  craftPending: boolean;
  onRetry: () => void;
  onStartCraft: (group: CraftGroup) => void;
  onRequestConfirm: (group: CraftGroup) => void;
  onCancel: () => void;
}

function AtelierGroups({
  groups,
  isPending,
  isError,
  pendingKey,
  confirmingKey,
  craftPending,
  onRetry,
  onStartCraft,
  onRequestConfirm,
  onCancel,
}: AtelierGroupsProps) {
  if (isPending) {
    return <p className="text-sm text-vellum/70">{ATELIER.loading}</p>;
  }

  if (isError) {
    return (
      <div className="rounded-sheet border border-oxide/40 bg-cabinet-raised p-6">
        <p className="text-sm text-vellum/75">{ATELIER.errorTitle}</p>
        <button type="button" className={`${outlineButtonClass} mt-4`} onClick={onRetry}>
          {ATELIER.retry}
        </button>
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <section className="rounded-sheet border border-dashed border-veil bg-cabinet-sunk p-6">
        <h2 className="font-display text-lg tracking-tight text-vellum">{ATELIER_EMPTY.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-vellum/70">{ATELIER_EMPTY.description}</p>
        <p className="mt-2 text-sm leading-relaxed text-vellum/60">{ATELIER_EMPTY.hint}</p>
        <Link to="/collection" className={`${outlineButtonClass} mt-4`}>
          {ATELIER_EMPTY.action}
        </Link>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className={labelClass}>{ATELIER.groupsTitle}</h2>
      <ul className="space-y-4">
        {groups.map((group) => (
          <CraftGroupCard
            key={group.key}
            group={group}
            busy={pendingKey === group.key}
            confirming={confirmingKey === group.key}
            craftPending={craftPending}
            onStartCraft={onStartCraft}
            onRequestConfirm={onRequestConfirm}
            onCancel={onCancel}
          />
        ))}
      </ul>
    </div>
  );
}

/* ── Fonte des doublons (P1.4) ───────────────────────────────────────────── */

interface MeltRarityRowProps {
  entry: MeltRarityState;
  state: MeltState;
  confirming: boolean;
  busy: boolean;
  meltPending: boolean;
  onRequestConfirm: (rarity: Rarity) => void;
  onStartMelt: (rarity: Rarity) => void;
  onCancel: () => void;
}

function MeltRarityRow({
  entry,
  state,
  confirming,
  busy,
  meltPending,
  onRequestConfirm,
  onStartMelt,
  onCancel,
}: MeltRarityRowProps) {
  const rarityLabel = RARITY_LABELS[entry.rarity];
  const headingId = `atelier-melt-${entry.rarity.toLowerCase()}`;
  const capReached = state.remainingToday === 0;
  const insufficient = entry.eligible < entry.required;
  const disabled = meltPending || capReached || !entry.canMelt || !state.enabled;

  return (
    <li>
      <section
        aria-labelledby={headingId}
        aria-busy={busy}
        className="rounded-sheet border border-veil bg-cabinet-sunk p-4 md:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h3 id={headingId} className="font-display text-lg tracking-tight text-vellum">
              {rarityLabel}
            </h3>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-brass">
              {meltEligibleLabel(entry.eligible, entry.required)}
            </p>
          </div>
          {!insufficient && !capReached ? null : (
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
              {capReached
                ? ATELIER_MELT.capReached
                : meltMissingLabel(entry.eligible, entry.required)}
            </p>
          )}
        </div>

        <div className="mt-4">
          {confirming ? (
            <fieldset className="space-y-3">
              <legend className="text-sm leading-relaxed text-vellum">
                {meltConfirmMessage(rarityLabel)}
              </legend>
              <p className="text-sm leading-relaxed text-vellum/60">{ATELIER_MELT.confirmNote}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={primaryButtonClass}
                  aria-label={meltConfirmLabel(rarityLabel)}
                  disabled={meltPending}
                  onClick={() => onStartMelt(entry.rarity)}
                >
                  {busy ? ATELIER_MELT.melting : ATELIER_MELT.confirm}
                </button>
                <button
                  type="button"
                  className={outlineButtonClass}
                  disabled={meltPending}
                  onClick={onCancel}
                >
                  {ATELIER_MELT.cancel}
                </button>
              </div>
            </fieldset>
          ) : (
            <button
              type="button"
              className={primaryButtonClass}
              aria-label={meltActionLabel(rarityLabel)}
              aria-disabled={disabled}
              disabled={disabled}
              onClick={() => onRequestConfirm(entry.rarity)}
            >
              {MELT_ACTIONS.melt}
            </button>
          )}
        </div>
      </section>
    </li>
  );
}

function MeltPanel() {
  const meltQuery = useQuery(meltQueryOptions);
  const melt = useMeltDuplicatesMutation();
  const [confirmingRarity, setConfirmingRarity] = useState<Rarity | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const meltPending = melt.isPending;
  const pendingRarity = meltPending ? (melt.variables?.rarity ?? null) : null;
  const state = meltQuery.data ?? null;

  function requestConfirm(rarity: Rarity) {
    setNotice(null);
    setConfirmingRarity(rarity);
  }

  function cancelConfirm() {
    setConfirmingRarity(null);
  }

  function startMelt(rarity: Rarity) {
    setNotice(null);
    melt.mutate(
      { rarity },
      {
        onSuccess: (result) => {
          setConfirmingRarity(null);
          setNotice({
            tone: 'success',
            message: meltSuccessMessage(
              RARITY_LABELS[result.rarity],
              result.melted,
              result.chargesGranted,
            ),
          });
        },
        onError: (error) => {
          setConfirmingRarity(null);
          setNotice({ tone: 'error', message: meltErrorMessage(error) });
        },
      },
    );
  }

  return (
    <section
      aria-labelledby="atelier-melt"
      className="rounded-sheet border border-veil bg-cabinet-raised p-5"
    >
      <h2 id="atelier-melt" className="font-display text-2xl tracking-tight text-vellum">
        {ATELIER_MELT.title}
      </h2>
      <div className="brass-rule mt-3 w-16" />
      <p className="mt-3 text-[15px] leading-relaxed text-vellum/75">{ATELIER_MELT.rule}</p>

      <div className="mt-5 space-y-4">
        <CraftNotice notice={notice} />
        {meltQuery.isPending ? (
          <p className="text-sm text-vellum/70">{ATELIER_MELT.loading}</p>
        ) : meltQuery.isError ? (
          <div className="rounded-sheet border border-oxide/40 bg-cabinet-sunk p-5">
            <p className="text-sm text-vellum/75">{ATELIER_MELT.errorTitle}</p>
            <button
              type="button"
              className={`${outlineButtonClass} mt-4`}
              onClick={() => void meltQuery.refetch()}
            >
              {ATELIER_MELT.retry}
            </button>
          </div>
        ) : state === null || !state.enabled ? (
          <div className="rounded-sheet border border-dashed border-veil bg-cabinet-sunk p-5">
            <h3 className="font-display text-lg tracking-tight text-vellum">
              {ATELIER_MELT.disabledTitle}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-vellum/70">
              {ATELIER_MELT.disabledDescription}
            </p>
          </div>
        ) : (
          <>
            <ul className="space-y-3">
              {state.rarities.map((entry) => (
                <MeltRarityRow
                  key={entry.rarity}
                  entry={entry}
                  state={state}
                  confirming={confirmingRarity === entry.rarity}
                  busy={pendingRarity === entry.rarity}
                  meltPending={meltPending}
                  onRequestConfirm={requestConfirm}
                  onStartMelt={startMelt}
                  onCancel={cancelConfirm}
                />
              ))}
            </ul>
            <p className="font-mono text-[11px] tabular-nums text-brass">
              {meltDailyCounter(state.usedToday, state.dailyCap)}
            </p>
            <p className="text-sm leading-relaxed text-vellum/60">{ATELIER_MELT.exclusions}</p>
          </>
        )}
      </div>
    </section>
  );
}
