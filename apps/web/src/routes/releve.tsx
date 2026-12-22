import { type Category, FRANCE_COMMUNE_COUNT_LABEL, type Rarity } from '@hexamap/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Button } from '../components/button';
import { ChargesMeter } from '../components/charges-meter';
import { FormError } from '../components/form-error';
import { Card } from '../components/ui/Card';
import { PlayerName } from '../components/ui/player-name';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import { WelcomeGiftDialog } from '../components/welcome-gift-dialog';
import { COLLECTION } from '../content/collection';
import { QUETES_ROOM } from '../content/quetes';
import { SESSION } from '../content/session';
import { CHARGES, scrapesLabel, TICKET } from '../content/tickets';
import { accountProfileQueryOptions } from '../lib/account';
import { chargesQueryKey, chargesQueryOptions } from '../lib/charges';
import { questsQueryOptions } from '../lib/quests';
import { useSessionState } from '../lib/session';
import {
  createTicket,
  currentTicketQueryOptions,
  TicketApiError,
  ticketErrorMessage,
  ticketQueryKey,
} from '../lib/tickets';
import { useChargeCountdown } from '../lib/use-charge-countdown';
import { dismissWelcomeGift, isWelcomeGiftDismissed, welcomeQueryOptions } from '../lib/welcome';

export const Route = createFileRoute('/releve')({
  component: DashboardPage,
});

const plateLinkClass =
  'inline-flex min-h-11 items-center justify-center rounded-sheet bg-brass px-5 font-mono text-xs uppercase tracking-[0.14em] text-cabinet shadow-brass transition-colors duration-150 hover:bg-brass-pale';

interface PlatePreview {
  type: Category;
  rarity: Rarity;
  name: string;
  score: number;
  refCode: string;
  offsetClass: string;
}

const PLATE_PREVIEWS: PlatePreview[] = [
  {
    type: 'REGION',
    rarity: 'RARE',
    name: 'Bretagne',
    score: 750,
    refCode: '53',
    offsetClass: 'sm:-translate-y-2',
  },
  {
    type: 'DEPARTEMENT',
    rarity: 'EPIQUE',
    name: 'Finistère',
    score: 1250,
    refCode: '29',
    offsetClass: 'sm:translate-y-2',
  },
  {
    type: 'COMMUNE',
    rarity: 'MYTHIQUE',
    name: 'Lyon',
    score: 3600,
    refCode: '69123',
    offsetClass: 'sm:-translate-y-2',
  },
  {
    type: 'RUE',
    rarity: 'RARE',
    name: 'Rue des Lices',
    score: 1000,
    refCode: '—',
    offsetClass: 'sm:translate-y-2',
  },
];

const CABINET_FACTS: { label: string; value: string }[] = [
  { label: 'Régions', value: '18' },
  { label: 'Départements', value: '101' },
  { label: 'Communes', value: FRANCE_COMMUNE_COUNT_LABEL },
];

function DashboardPage() {
  const session = useSessionState();
  // La même requête que la salle du Compte et le rail : la clé est partagée, et
  // elle ne part qu'une fois la session établie.
  const profileQuery = useQuery({
    ...accountProfileQueryOptions(),
    enabled: session.status === 'authenticated',
  });
  // Le compteur de quêtes réclamables se dérive de la seule réponse serveur.
  const questsQuery = useQuery({
    ...questsQueryOptions(),
    enabled: session.status === 'authenticated',
  });
  // Le carnet de bienvenue : une requête qui échoue ne bloque jamais le Relevé,
  // elle laisse simplement la modale absente.
  const welcomeQuery = useQuery({
    ...welcomeQueryOptions,
    enabled: session.status === 'authenticated',
  });
  const [welcomeDismissed, setWelcomeDismissed] = useState(isWelcomeGiftDismissed);
  const [welcomeClaimed, setWelcomeClaimed] = useState(false);

  if (session.status === 'loading') {
    return (
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/65">
        {SESSION.loading}
      </p>
    );
  }

  if (session.status === 'unavailable') {
    return <SessionUnavailable onRetry={session.retry} />;
  }

  if (session.status === 'anonymous') {
    return <Navigate to="/login" />;
  }

  const user = session.user;
  const questsView = questsQuery.data;
  const claimableQuests = questsView?.enabled
    ? questsView.quests.filter((quest) => !quest.claimed && quest.progress >= quest.target).length
    : 0;
  const welcomeGift =
    welcomeQuery.data?.enabled === true &&
    !welcomeDismissed &&
    (welcomeQuery.data.eligible || welcomeClaimed)
      ? welcomeQuery.data
      : null;

  return (
    <section className="space-y-12">
      <header>
        <p className="salon-eyebrow">SALLE I · LE RELEVÉ</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
          {TICKET.title}
        </h1>
        <div className="brass-rule mt-5 w-24" />
      </header>

      <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <h2
            aria-label={`Bienvenue, ${user.pseudo ?? user.name}.`}
            className="font-display text-lg italic text-vellum/80"
          >
            Bienvenue,{' '}
            <PlayerName
              pseudo={user.pseudo ?? user.name}
              title={profileQuery.data?.title ?? null}
            />
            .
          </h2>
          <div className="mt-7">
            <CurrentTicketCta />
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <Link
              to="/collection"
              className="inline-flex min-h-11 items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-vellum/65 transition-colors duration-150 hover:text-brass"
            >
              {COLLECTION.title}
            </Link>
            <Link
              to="/atlas"
              search={{}}
              className="inline-flex min-h-11 items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-vellum/65 transition-colors duration-150 hover:text-brass"
            >
              {TICKET.atlasLink}
            </Link>
            <Link
              to="/quetes"
              className="inline-flex min-h-11 items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-vellum/65 transition-colors duration-150 hover:text-brass"
            >
              {claimableQuests > 0
                ? QUETES_ROOM.releveLink.withCount(claimableQuests)
                : QUETES_ROOM.releveLink.label}
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 justify-items-center gap-4">
          {PLATE_PREVIEWS.map((plate) => (
            <div
              key={`${plate.type}-${plate.name}`}
              className={`w-full max-w-[240px] transition-transform duration-150 ${plate.offsetClass}`}
            >
              <Card
                type={plate.type}
                rarity={plate.rarity}
                name={plate.name}
                score={plate.score}
                refCode={plate.refCode}
              />
            </div>
          ))}
        </div>
      </div>

      <dl className="grid divide-y divide-veil overflow-hidden rounded-sheet border border-veil bg-cabinet-raised sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {CABINET_FACTS.map((fact) => (
          <div key={fact.label} className="p-6">
            <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
              {fact.label}
            </dt>
            <dd className="mt-2 font-display text-3xl font-semibold tabular-nums text-vellum">
              {fact.value}
            </dd>
          </div>
        ))}
      </dl>

      {welcomeGift ? (
        <WelcomeGiftDialog
          ecus={welcomeGift.ecus}
          bonusCharges={welcomeGift.bonusCharges}
          onClaimed={() => setWelcomeClaimed(true)}
          onClose={() => setWelcomeClaimed(false)}
          onDismiss={() => {
            dismissWelcomeGift();
            setWelcomeDismissed(true);
          }}
        />
      ) : null}
    </section>
  );
}

interface ActiveTicketPanelProps {
  ticket: { id: string; scrapesRemaining: number };
}

function ActiveTicketPanel({ ticket }: ActiveTicketPanelProps) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-[15px] leading-relaxed text-vellum/75">Votre ticket est en cours.</p>
        <p className="mt-1 font-mono text-[11px] tabular-nums text-vellum/65">
          {scrapesLabel(ticket.scrapesRemaining)}
        </p>
      </div>
      <Link
        to="/tickets/$ticketId"
        params={{ ticketId: ticket.id }}
        className={`${plateLinkClass} w-full sm:w-auto sm:self-start`}
      >
        Reprendre mon ticket
      </Link>
    </div>
  );
}

interface TicketErrorPanelProps {
  error: unknown;
  onRetry: () => void;
}

function TicketErrorPanel({ error, onRetry }: TicketErrorPanelProps) {
  return (
    <div className="rounded-sheet border border-veil bg-cabinet-raised p-5">
      <FormError message={ticketErrorMessage(error)} />
      <Button variant="secondary" className="mt-4" onClick={onRetry}>
        {TICKET.retry}
      </Button>
    </div>
  );
}

interface NoActiveTicketPanelProps {
  charges: { charges: number; bonusCharges: number; cap: number } | null;
  countdown: ReturnType<typeof useChargeCountdown>;
  error: { message: string } | null;
  isPending: boolean;
  noCharge: boolean;
  onCreate: () => void;
}

function NoActiveTicketPanel({
  charges,
  countdown,
  error,
  isPending,
  noCharge,
  onCreate,
}: NoActiveTicketPanelProps) {
  return (
    <div className="flex flex-col gap-4">
      {charges === null ? null : (
        <ChargesMeter
          charges={countdown.charges}
          bonusCharges={charges.bonusCharges}
          cap={charges.cap}
          nextChargeAt={countdown.nextChargeAt}
        />
      )}
      <div>
        <p className="text-[15px] leading-relaxed text-vellum/75">{TICKET.emptyTitle}</p>
        <p className="mt-1 font-mono text-[11px] text-vellum/65">{TICKET.emptyDescription}</p>
        {error ? (
          <div className="mt-3">
            <FormError message={error.message} />
          </div>
        ) : null}
      </div>
      <Button
        className="w-full sm:w-auto sm:self-start"
        isPending={isPending}
        disabled={noCharge}
        aria-label={noCharge ? `${TICKET.getTicket} — ${CHARGES.empty}` : undefined}
        onClick={onCreate}
      >
        {TICKET.getTicket}
      </Button>
      {noCharge ? (
        <p className="font-mono text-[11px] text-oxide-text">{CHARGES.disabledReason}</p>
      ) : null}
    </div>
  );
}

function CurrentTicketCta() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const ticketQuery = useQuery(currentTicketQueryOptions);
  const chargesQuery = useQuery(chargesQueryOptions);
  const charges = chargesQuery.data ?? null;
  // Un seul tic pour la salle : le carnet et le bouton lisent le même solde dérivé.
  const countdown = useChargeCountdown(
    charges?.charges ?? 0,
    charges?.nextChargeAt ?? null,
    charges?.cap ?? 0,
    charges?.regenMs ?? 0,
  );

  const createMutation = useMutation({
    mutationFn: () => createTicket(),
    onSuccess: (ticket) => {
      queryClient.setQueryData(ticketQueryKey, ticket);
      void queryClient.invalidateQueries({ queryKey: chargesQueryKey });
      void navigate({ to: '/tickets/$ticketId', params: { ticketId: ticket.id } });
    },
    onError: (error) => {
      // La seule resynchronisation du carnet : la mutation, en succès comme en échec.
      void queryClient.invalidateQueries({ queryKey: chargesQueryKey });
      if (error instanceof TicketApiError && error.code === 'TICKET_ALREADY_ACTIVE') {
        void queryClient.invalidateQueries({ queryKey: ticketQueryKey });
      }
    },
  });

  if (ticketQuery.isPending) {
    return (
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/65">
        Chargement de votre ticket…
      </p>
    );
  }

  const ticket = ticketQuery.data ?? null;
  // Un bordereau soldé reste en cache quelques secondes après la dernière case :
  // il n'est plus « en cours », et annoncer « 0 grattages restants » mentirait.
  const activeTicket = ticket && ticket.status === 'ACTIVE' ? ticket : null;

  if (activeTicket) {
    return <ActiveTicketPanel ticket={activeTicket} />;
  }

  if (ticketQuery.isError) {
    return (
      <TicketErrorPanel error={ticketQuery.error} onRetry={() => void ticketQuery.refetch()} />
    );
  }

  const noCharge = charges !== null && countdown.charges === 0 && charges.bonusCharges === 0;

  return (
    <NoActiveTicketPanel
      charges={charges}
      countdown={countdown}
      error={createMutation.error}
      isPending={createMutation.isPending}
      noCharge={noCharge}
      onCreate={() => createMutation.mutate()}
    />
  );
}
