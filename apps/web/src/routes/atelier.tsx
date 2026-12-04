import { RARITY_LABELS } from '@hexamap/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate } from '@tanstack/react-router';
import { useState } from 'react';
import { outlineButtonClass, primaryButtonClass } from '../components/ui/button-classes';
import { Card } from '../components/ui/Card';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import {
  ATELIER,
  ATELIER_ACTIONS,
  ATELIER_EMPTY,
  ATELIER_RULE,
  blockedReasonLabel,
  CRAFT_HOLD_KEYS,
  CRAFT_HOLDS,
  CRAFT_STATUS_LABELS,
  confirmActionLabel,
  craftActionLabel,
  craftSuccessMessage,
  elevatedLabel,
  missingLabel,
  readCraftedTableaux,
  tableauxUpdateMessage,
} from '../content/atelier';
import { exemplairesMark } from '../content/collection';
import { CATEGORY_LABELS } from '../content/tickets';
import {
  atelierErrorMessage,
  atelierQueryKey,
  atelierQueryOptions,
  type CraftGroup,
  type CraftInput,
  craftCards,
} from '../lib/atelier';
import { collectionQueryKey } from '../lib/collection';
import { useSessionState } from '../lib/session';
import { collectionStatsQueryKey } from '../lib/tickets';

const scoreFormatter = new Intl.NumberFormat('fr-FR');

const labelClass = 'font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60';
const linkClass =
  'inline-flex min-h-11 items-center font-mono text-[10px] uppercase tracking-[0.14em] text-brass transition-colors duration-150 hover:text-brass-pale';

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
      <header>
        <p className="salon-eyebrow">{ATELIER.eyebrow}</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
          {ATELIER.title}
        </h1>
        <div className="brass-rule mt-5 w-24" />
        <p className="mt-4 text-[15px] leading-relaxed text-vellum/70">{ATELIER.subtitle}</p>
      </header>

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

  const pendingKey = craft.isPending ? pendingKeyOf(craft.variables) : null;

  function startCraft(group: CraftGroup) {
    setNotice(null);
    craft.mutate({ category: group.category, refCode: group.refCode, rarity: group.rarity });
  }

  const groups = atelierQuery.data?.groups ?? EMPTY_GROUPS;

  return (
    <div className="space-y-8">
      <RulePanel />

      {notice ? (
        notice.tone === 'success' ? (
          <div
            role="status"
            className="rounded-sheet border border-brass/40 bg-cabinet-raised px-4 py-3 text-sm leading-relaxed text-vellum"
          >
            <p>{notice.message}</p>
            {notice.detail ? (
              <p className="mt-1 font-mono text-[11px] tabular-nums text-brass">{notice.detail}</p>
            ) : null}
          </div>
        ) : (
          <p
            role="alert"
            className="rounded-sheet border border-oxide/50 bg-cabinet-raised px-4 py-3 text-sm leading-relaxed text-oxide"
          >
            {notice.message}
          </p>
        )
      ) : null}

      {atelierQuery.isPending ? (
        <p className="text-sm text-vellum/70">{ATELIER.loading}</p>
      ) : atelierQuery.isError ? (
        <div className="rounded-sheet border border-oxide/40 bg-cabinet-raised p-6">
          <p className="text-sm text-vellum/75">{ATELIER.errorTitle}</p>
          <button
            type="button"
            className={`${outlineButtonClass} mt-4`}
            onClick={() => void atelierQuery.refetch()}
          >
            {ATELIER.retry}
          </button>
        </div>
      ) : groups.length === 0 ? (
        <section className="rounded-sheet border border-dashed border-veil bg-cabinet-sunk p-6">
          <h2 className="font-display text-lg tracking-tight text-vellum">{ATELIER_EMPTY.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-vellum/70">{ATELIER_EMPTY.description}</p>
          <p className="mt-2 text-sm leading-relaxed text-vellum/60">{ATELIER_EMPTY.hint}</p>
          <Link to="/collection" className={`${outlineButtonClass} mt-4`}>
            {ATELIER_EMPTY.action}
          </Link>
        </section>
      ) : (
        <div className="space-y-4">
          <h2 className={labelClass}>{ATELIER.groupsTitle}</h2>
          {atelierQuery.data?.truncated ? (
            <p className="text-sm text-vellum/60">{ATELIER.truncated}</p>
          ) : null}
          <ul className="space-y-4">
            {groups.map((group) => {
              const headingId = groupHeadingId(group.key);
              const busy = pendingKey === group.key;
              const confirming = confirmingKey === group.key;

              return (
                <li key={group.key}>
                  <section
                    aria-labelledby={headingId}
                    aria-busy={busy}
                    className="rounded-sheet border border-veil bg-cabinet-sunk p-4 md:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className={labelClass}>
                          {CRAFT_STATUS_LABELS[group.status]} · {CATEGORY_LABELS[group.category]}
                        </p>
                        <h3
                          id={headingId}
                          className="mt-1 font-display text-xl tracking-tight text-vellum"
                        >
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
                        <p className="font-mono text-[10px] tabular-nums text-vellum/60">
                          dont {scoreFormatter.format(group.bonus)} de fonte
                        </p>
                        <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/60">
                          {RARITY_LABELS[group.targetRarity]}
                        </p>
                      </div>

                      <div className="min-w-[200px] flex-1 space-y-3">
                        {group.status === 'READY' ? (
                          confirming ? (
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                className={primaryButtonClass}
                                aria-label={confirmActionLabel(
                                  group.nom,
                                  RARITY_LABELS[group.targetRarity],
                                )}
                                disabled={craft.isPending}
                                onClick={() => startCraft(group)}
                              >
                                {busy ? ATELIER_ACTIONS.crafting : ATELIER_ACTIONS.confirm}
                              </button>
                              <button
                                type="button"
                                className={outlineButtonClass}
                                disabled={craft.isPending}
                                onClick={() => setConfirmingKey(null)}
                              >
                                {ATELIER_ACTIONS.cancel}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className={primaryButtonClass}
                              aria-label={craftActionLabel(group.nom)}
                              disabled={craft.isPending}
                              onClick={() => {
                                setNotice(null);
                                setConfirmingKey(group.key);
                              }}
                            >
                              {ATELIER_ACTIONS.craft}
                            </button>
                          )
                        ) : group.status === 'NEAR' ? (
                          <p className="text-sm leading-relaxed text-vellum/70">
                            {missingLabel(group.missing)}
                          </p>
                        ) : (
                          <div className="space-y-2">
                            <p className="text-sm leading-relaxed text-vellum/75">
                              {blockedReasonLabel(group.blocked, group.missing)}
                            </p>
                            <ul className="flex flex-wrap gap-x-4">
                              {CRAFT_HOLD_KEYS.filter((key) => group.blocked[key] > 0).map(
                                (key) => (
                                  <li key={key}>
                                    <Link to={CRAFT_HOLDS[key].to} className={linkClass}>
                                      Voir {CRAFT_HOLDS[key].room}
                                    </Link>
                                  </li>
                                ),
                              )}
                            </ul>
                          </div>
                        )}
                        {group.blocked.tabled > 0 ? (
                          <p className="text-sm leading-relaxed text-vellum/70">
                            {elevatedLabel(group.blocked.tabled)}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </section>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
