import { requiresTableauWarning } from '@hexamap/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { TROC } from '../../content/trade';
import { collectionQueryKey } from '../../lib/collection';
import {
  acceptTrade,
  cancelTrade,
  declineTrade,
  friendTradeCardsPrefixKey,
  type TradeBox,
  type TradeOffer,
  tradeErrorMessage,
  tradeOffersQueryKey,
  tradeOffersQueryOptions,
} from '../../lib/trade';
import { FormError } from '../form-error';
import { outlineButtonClass, primaryButtonClass } from '../ui/button-classes';
import { Card } from '../ui/Card';
import { PlayerNameInText } from '../ui/player-name';
import {
  TableauWarningDialog,
  TableauWarningNote,
  tableauWarningCards,
} from '../ui/tableau-warning-dialog';

const DATE_FORMAT = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' });

/** La largeur des planches du Cadastre, pour que l'offre parle le même vocabulaire. */
const PLATE_WIDTH = 'w-[120px] shrink-0 md:w-[140px]';

function offerTableauCards(offer: TradeOffer) {
  return tableauWarningCards([offer.offeredCard, offer.requestedCard]);
}

function offerHasTableauCard(offer: TradeOffer): boolean {
  return requiresTableauWarning([offer.offeredCard, offer.requestedCard]);
}

function offerWarningCards(offer: TradeOffer | null) {
  return offer ? offerTableauCards(offer) : [];
}

function offerWarningDescription(count: number): string {
  return count > 1 ? TROC.tableauWarning.acceptMultiple : TROC.tableauWarning.acceptSingle;
}

/**
 * La planche d'une carte d'offre : elle porte son nom, son score et son sceau de
 * rareté, là où l'offre n'affichait qu'un nom.
 */
function OfferPlate({ card }: { card: TradeOffer['offeredCard'] }) {
  return (
    <Card
      type={card.category}
      rarity={card.rarity}
      name={card.nom}
      score={card.score}
      refCode={card.refCode}
      blasonUrl={card.blasonUrl}
      blasonCredit={card.blasonCredit}
      variant="compact"
      className={PLATE_WIDTH}
    />
  );
}

/**
 * Les offres du Troc dans Le Guichet. Le Guichet porte déjà les événements :
 * le troc n'ouvre pas de salle à lui seul, il ajoute ce panneau.
 */
export function TradeOffersPanel() {
  const queryClient = useQueryClient();
  const titleId = useId();
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [warningOffer, setWarningOffer] = useState<TradeOffer | null>(null);

  const received = useQuery(tradeOffersQueryOptions('received'));
  const sent = useQuery(tradeOffersQueryOptions('sent'));

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: tradeOffersQueryKey('received') });
    void queryClient.invalidateQueries({ queryKey: tradeOffersQueryKey('sent') });
    void queryClient.invalidateQueries({ queryKey: friendTradeCardsPrefixKey });
    void queryClient.invalidateQueries({ queryKey: collectionQueryKey });
  };

  const accept = useMutation({
    mutationFn: acceptTrade,
    onSuccess: () => {
      setWarningOffer(null);
      setNotice({ tone: 'success', message: TROC.accepted });
    },
    onError: (error) => setNotice({ tone: 'error', message: tradeErrorMessage(error) }),
    onSettled: invalidate,
  });

  const decline = useMutation({
    mutationFn: declineTrade,
    onSuccess: () => setNotice({ tone: 'success', message: TROC.declined }),
    onError: (error) => setNotice({ tone: 'error', message: tradeErrorMessage(error) }),
    onSettled: invalidate,
  });

  const withdraw = useMutation({
    mutationFn: cancelTrade,
    onSuccess: () => setNotice({ tone: 'success', message: TROC.cancelled }),
    onError: (error) => setNotice({ tone: 'error', message: tradeErrorMessage(error) }),
    onSettled: invalidate,
  });

  const busy = accept.isPending || decline.isPending || withdraw.isPending;
  const receivedOffers = received.data ?? [];
  const sentOffers = sent.data ?? [];
  const failure = received.error ?? sent.error;

  const warningCards = offerWarningCards(warningOffer);

  function requestAccept(offer: TradeOffer): void {
    if (offerHasTableauCard(offer)) {
      accept.reset();
      setNotice(null);
      setWarningOffer(offer);
      return;
    }
    accept.mutate(offer.id);
  }

  function confirmAccept(): void {
    if (!warningOffer) return;
    accept.mutate(warningOffer.id);
  }

  function onWarningOpenChange(nextOpen: boolean): void {
    if (nextOpen || accept.isPending) return;
    setWarningOffer(null);
    accept.reset();
  }

  return (
    <>
      <section
        aria-labelledby={titleId}
        className="rounded-sheet border border-veil bg-cabinet-raised p-5"
      >
        <h2 id={titleId} className="font-display text-lg text-vellum">
          {TROC.sectionTitle}
        </h2>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-vellum/60">
          {TROC.sectionBody}
        </p>

        <p
          aria-live="polite"
          className={`mt-3 min-h-[18px] font-mono text-[11px] uppercase tracking-[0.14em] ${
            notice?.tone === 'error' ? 'text-oxide-text' : 'text-brass'
          }`}
        >
          {notice?.message ?? ''}
        </p>

        {failure ? <FormError message={tradeErrorMessage(failure)} /> : null}

        <div className="mt-4 space-y-6">
          <OfferList
            box="received"
            title={TROC.receivedTitle}
            offers={receivedOffers}
            busy={busy}
            onAccept={requestAccept}
            onDecline={(id) => decline.mutate(id)}
          />
          <OfferList
            box="sent"
            title={TROC.sentTitle}
            offers={sentOffers}
            busy={busy}
            onWithdraw={(id) => withdraw.mutate(id)}
          />
        </div>
      </section>
      <TableauWarningDialog
        open={warningOffer !== null}
        title={TROC.tableauWarning.title}
        description={offerWarningDescription(warningCards.length)}
        cards={warningCards}
        cardsLabel={TROC.tableauWarning.cardsLabel(warningCards.length)}
        confirmLabel={TROC.tableauWarning.acceptConfirm}
        pendingLabel={TROC.tableauWarning.acceptPending}
        cancelLabel={TROC.tableauWarning.cancel}
        pending={accept.isPending}
        error={warningOffer && accept.error ? tradeErrorMessage(accept.error) : null}
        onConfirm={confirmAccept}
        onOpenChange={onWarningOpenChange}
      />
    </>
  );
}

interface OfferListProps {
  box: TradeBox;
  title: string;
  offers: readonly TradeOffer[];
  busy: boolean;
  onAccept?: (offer: TradeOffer) => void;
  onDecline?: (id: string) => void;
  onWithdraw?: (id: string) => void;
}

function OfferList({ box, title, offers, busy, onAccept, onDecline, onWithdraw }: OfferListProps) {
  return (
    <div>
      <h3 className="font-mono text-[11px] uppercase tracking-[0.18em] text-vellum/55">
        {`${title} · ${offers.length}`}
      </h3>
      {offers.length === 0 ? (
        <p className="mt-2 text-sm leading-relaxed text-vellum/65">{TROC.empty}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {offers.map((offer) => (
            <OfferRow
              key={offer.id}
              box={box}
              offer={offer}
              busy={busy}
              onAccept={onAccept}
              onDecline={onDecline}
              onWithdraw={onWithdraw}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

interface OfferRowProps {
  box: TradeBox;
  offer: TradeOffer;
  busy: boolean;
  onAccept?: (offer: TradeOffer) => void;
  onDecline?: (id: string) => void;
  onWithdraw?: (id: string) => void;
}

function OfferRow({ box, offer, busy, onAccept, onDecline, onWithdraw }: OfferRowProps) {
  const pending = offer.status === 'PENDING';
  const counterpart = box === 'received' ? offer.proposer : offer.receiver;
  const tableauCards = offerTableauCards(offer);

  return (
    <li className="rounded-sheet border border-veil bg-cabinet-sunk p-3">
      <div className="flex flex-wrap items-start gap-4">
        <figure className="m-0">
          <figcaption className="mb-1 font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
            {TROC.offerLabel[box]}
          </figcaption>
          <OfferPlate card={offer.offeredCard} />
        </figure>
        <figure className="m-0">
          <figcaption className="mb-1 font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
            {TROC.requestLabel[box]}
          </figcaption>
          <OfferPlate card={offer.requestedCard} />
        </figure>
      </div>
      <div className="mt-2">
        <TableauWarningNote
          show={tableauCards.length > 0}
          message={TROC.tableauWarning.offerInline(tableauCards.length)}
        />
      </div>
      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
        <PlayerNameInText
          render={(name) => (box === 'received' ? TROC.from : TROC.to)(name)}
          pseudo={counterpart.pseudo ?? 'un joueur'}
          title={counterpart.title}
        />
        <span aria-hidden="true">·</span>
        <span>
          {TROC.status[offer.status]}
          {pending ? ` · ${TROC.expires(DATE_FORMAT.format(new Date(offer.expiresAt)))}` : ''}
        </span>
      </p>

      {pending ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {box === 'received' && onAccept && onDecline ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => onAccept(offer)}
                className={primaryButtonClass}
              >
                {TROC.accept}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onDecline(offer.id)}
                className={outlineButtonClass}
              >
                {TROC.decline}
              </button>
            </>
          ) : null}
          {box === 'sent' && onWithdraw ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onWithdraw(offer.id)}
              className={outlineButtonClass}
            >
              {TROC.withdraw}
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
