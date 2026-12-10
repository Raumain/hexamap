import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, notFound, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { BOUTIQUE_SUCCESS, SHOP_ENABLED } from '../content/boutique';
import { priceLabel } from '../content/market';
import { sessionQueryOptions } from '../lib/session';
import { checkoutErrorMessage, shopOrderQueryOptions } from '../lib/shop';

const outlineButtonClass =
  'mt-4 inline-flex min-h-11 touch-manipulation items-center justify-center rounded-[2px] border border-brass/50 px-4 font-mono text-[10px] uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:border-brass hover:text-brass-pale disabled:cursor-not-allowed disabled:opacity-40';

const REDIRECT_SECONDS = 5;

export const Route = createFileRoute('/boutique/succes')({
  validateSearch: (search: Record<string, unknown>) => ({
    session_id: typeof search.session_id === 'string' ? search.session_id : undefined,
  }),
  component: BoutiqueSuccessPage,
});

function BoutiqueSuccessPage() {
  if (!SHOP_ENABLED) throw notFound();

  const { session_id: sessionId } = Route.useSearch();
  const navigate = useNavigate();

  // Cinq relectures à deux secondes : le webhook a le temps d'arriver, puis la
  // page cesse d'interroger d'elle-même. Aucun crédit n'est écrit côté client.
  const order = useQuery({
    ...shopOrderQueryOptions(sessionId ?? ''),
    enabled: Boolean(sessionId),
    refetchInterval: (query) => {
      // Un échec de relecture n'incrémente pas `dataUpdateCount` : compter les
      // deux empêche une charge utile `PENDING` périmée d'interroger sans fin.
      const attempts = query.state.dataUpdateCount + query.state.errorUpdateCount;
      return query.state.data?.status === 'PENDING' && attempts < 6 ? 2_000 : false;
    },
  });

  // Le solde se relit quand le crédit est confirmé : l'observateur s'active à
  // cet instant, sans `useEffect` ni écriture locale.
  const session = useQuery({
    ...sessionQueryOptions,
    enabled: order.data?.status === 'CREDITED',
    staleTime: 0,
  });

  const remaining = useRedirectionBoutique(order.data?.status, navigate);

  return (
    <section>
      <header>
        <p className="salon-eyebrow">{BOUTIQUE_SUCCESS.eyebrow}</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
          {BOUTIQUE_SUCCESS.title}
        </h1>
        <div className="brass-rule mt-5 w-24" />
      </header>

      <OrderStatusPanel
        sessionId={sessionId}
        isPending={order.isPending}
        isError={order.isError}
        error={order.error}
        status={order.data?.status}
        ecus={order.data?.ecus}
        account={session.data?.user}
        remaining={remaining}
        onRefresh={() => void order.refetch()}
      />
    </section>
  );
}

type NaviguerBoutique = ReturnType<typeof useNavigate>;

function useRedirectionBoutique(status: string | undefined, navigate: NaviguerBoutique): number {
  const [remaining, setRemaining] = useState(REDIRECT_SECONDS);

  useEffect(() => {
    if (status !== 'CREDITED') {
      setRemaining(REDIRECT_SECONDS);
      return;
    }

    setRemaining(REDIRECT_SECONDS);
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      const next = Math.max(0, REDIRECT_SECONDS - elapsed);
      setRemaining(next);
      if (next === 0) {
        window.clearInterval(timer);
        void navigate({ to: '/boutique', search: { session_id: undefined } });
      }
    }, 250);

    return () => window.clearInterval(timer);
  }, [status, navigate]);

  return remaining;
}

interface CompteBoutique {
  readonly currency?: number | null;
}

interface OrderOutcomeProps {
  sessionId: string | undefined;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  status: string | undefined;
  ecus: number | null | undefined;
  account: CompteBoutique | undefined;
  remaining: number;
}

function OrderOutcome({
  sessionId,
  isPending,
  isError,
  error,
  status,
  ecus,
  account,
  remaining,
}: OrderOutcomeProps) {
  if (!sessionId) {
    return (
      <p role="status" className="text-sm text-vellum/80">
        {BOUTIQUE_SUCCESS.missingSession}
      </p>
    );
  }

  if (isPending) {
    return <p className="text-sm text-vellum/70">{BOUTIQUE_SUCCESS.loading}</p>;
  }

  if (isError) {
    return (
      <p role="alert" className="text-sm text-danger">
        {checkoutErrorMessage(error)}
      </p>
    );
  }

  if (status === 'CREDITED') {
    return <CreditedOrderPanel ecus={ecus} account={account} remaining={remaining} />;
  }

  return <PendingOrderPanel />;
}

interface CreditedOrderPanelProps {
  ecus: number | null | undefined;
  account: CompteBoutique | undefined;
  remaining: number;
}

function CreditedOrderPanel({ ecus, account, remaining }: CreditedOrderPanelProps) {
  return (
    <>
      <p role="status" className="font-mono text-[10px] uppercase tracking-[0.16em] text-ok">
        {BOUTIQUE_SUCCESS.credited}
      </p>
      <p className="mt-2 font-display text-3xl tabular-nums text-brass">{priceLabel(ecus ?? 0)}</p>
      <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/55">
        {BOUTIQUE_SUCCESS.newBalance}
      </p>
      {account ? (
        <p className="mt-1 font-display text-xl tabular-nums text-vellum/80">
          {priceLabel(account.currency ?? 0)}
        </p>
      ) : (
        <p className="mt-1 text-[13px] leading-relaxed text-vellum/60">
          {BOUTIQUE_SUCCESS.balanceLoading}
        </p>
      )}
      <p
        role="status"
        aria-live="polite"
        className="mt-6 font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/55"
      >
        {BOUTIQUE_SUCCESS.redirectIn(remaining)}
      </p>
    </>
  );
}

function PendingOrderPanel() {
  return (
    <>
      <p role="status" className="text-sm text-vellum/80">
        {BOUTIQUE_SUCCESS.pending}
      </p>
      <p className="mt-2 text-[13px] leading-relaxed text-vellum/60">
        {BOUTIQUE_SUCCESS.pendingDetail}
      </p>
    </>
  );
}

interface OrderStatusPanelProps extends OrderOutcomeProps {
  onRefresh: () => void;
}

function OrderStatusPanel({
  sessionId,
  isPending,
  isError,
  error,
  status,
  ecus,
  account,
  remaining,
  onRefresh,
}: OrderStatusPanelProps) {
  return (
    <div className="mt-8 rounded-sheet border border-veil bg-cabinet-raised p-6">
      <OrderOutcome
        sessionId={sessionId}
        isPending={isPending}
        isError={isError}
        error={error}
        status={status}
        ecus={ecus}
        account={account}
        remaining={remaining}
      />

      {sessionId && (isError || status === 'PENDING') ? (
        <button type="button" onClick={onRefresh} className={outlineButtonClass}>
          {BOUTIQUE_SUCCESS.refresh}
        </button>
      ) : null}

      {status !== 'CREDITED' ? (
        <div>
          <Link to="/boutique" search={{ session_id: undefined }} className={outlineButtonClass}>
            {BOUTIQUE_SUCCESS.backToShop}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
