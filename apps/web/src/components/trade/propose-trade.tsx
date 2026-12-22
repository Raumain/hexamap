import { type DisplayCategory, type Rarity, requiresTableauWarning } from '@hexamap/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ComponentProps, useEffect, useId, useMemo, useState } from 'react';
import { TROC } from '../../content/trade';
import { cardDetailQueryKey } from '../../lib/card-detail';
import { collectionQueryKey, collectionQueryOptions } from '../../lib/collection';
import {
  friendTradeCardsQueryOptions,
  proposeTrade,
  type TradeOffer,
  tradeErrorMessage,
  tradeOffersQueryKey,
  tradeOffersQueryOptions,
} from '../../lib/trade';
import {
  EMPTY_TRADE_PICKER,
  filterTradeCards,
  sortTradeCards,
  type TradePickerState,
} from '../../lib/trade-picker';
import { FormError } from '../form-error';
import { outlineButtonClass, primaryButtonClass } from '../ui/button-classes';
import { PlayerNameInText } from '../ui/player-name';
import { Sheet } from '../ui/sheet';
import {
  TableauWarningDialog,
  TableauWarningNote,
  tableauWarningCards,
} from '../ui/tableau-warning-dialog';
import { CardChoiceList } from './card-choice-list';
import { CardPickerToolbar } from './card-picker-toolbar';

interface ChosenCard {
  id: string;
  nom: string;
  usedInTableaux?: boolean;
}

interface ProposeTradeProps {
  requestedCardId: string;
  requestedCardName: string;
  requestedCardUsedInTableaux?: boolean;
}

/** Le troc est un flux de jeu : il exclut les monuments et les lignes incomplètes. */
function tradeableCards<
  T extends { category: string; rarity: Rarity | string | null; score: number | null },
>(cards: readonly T[]): Array<T & { category: DisplayCategory; rarity: Rarity; score: number }> {
  const result: Array<T & { category: DisplayCategory; rarity: Rarity; score: number }> = [];
  for (const card of cards) {
    if (card.category === 'MONUMENT' || card.rarity === null || card.score === null) continue;
    result.push(card as T & { category: DisplayCategory; rarity: Rarity; score: number });
  }
  return result;
}

/**
 * Le point d'entrée du Cartel : la carte demandée est celle de la page, donc le
 * dialogue s'ouvre directement sur le choix de la carte offerte.
 */
export function ProposeTrade({
  requestedCardId,
  requestedCardName,
  requestedCardUsedInTableaux = false,
}: ProposeTradeProps) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => {
          setNotice(null);
          setOpen(true);
        }}
        className={outlineButtonClass}
      >
        {TROC.propose}
      </button>
      <p className="max-w-prose text-sm leading-relaxed text-ink-soft">{TROC.proposeHint}</p>
      <p
        aria-live="polite"
        className="min-h-[18px] font-mono text-[11px] uppercase tracking-[0.14em] text-brass"
      >
        {notice ?? ''}
      </p>

      {open ? (
        <ProposeTradeDialog
          open={open}
          onOpenChange={setOpen}
          requested={{
            id: requestedCardId,
            nom: requestedCardName,
            usedInTableaux: requestedCardUsedInTableaux,
          }}
          onProposed={() => setNotice(TROC.sent)}
        />
      ) : null}
    </div>
  );
}

export interface ProposeTradeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  requested?: ChosenCard | null;
  friend?: { id: string; pseudo: string; title: string | null } | null;
  onProposed?: () => void;
}

type Step = 'requested' | 'offered';

/** Les planches d'un camp, dans la forme que `CardChoiceList` sait rendre. */
type CartesDuChoix = ComponentProps<typeof CardChoiceList>['cards'];

/** Le clic sur une planche, dans la forme que `CardChoiceList` remonte. */
type ChoixDeCarte = ComponentProps<typeof CardChoiceList>['onChange'];

/** L'ami d'un troc, tel que le dialogue le reçoit. */
type AmiDuTroc = NonNullable<ProposeTradeDialogProps['friend']>;

/** Le même état de chargement, au bas des deux étapes. */
function LigneDeChargement() {
  return (
    <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
      {TROC.loading}
    </p>
  );
}

/** La même boîte d'échec, aux deux étapes : le message, puis la relance. */
function EchecDeEtape({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="space-y-2">
      <FormError message={message} />
      <button type="button" onClick={onRetry} className={outlineButtonClass}>
        {TROC.retry}
      </button>
    </div>
  );
}

interface PanneauDeChoixProps {
  picker: TradePickerState;
  onPickerChange: (next: TradePickerState) => void;
  cards: CartesDuChoix;
  total: number;
  label: string;
  value: string | null;
  onChange: ChoixDeCarte;
  empty: string;
  listClass: string;
  listKey: string;
}

/**
 * La recherche et la liste, indissociables : la liste est le seul défileur du
 * corps et `listKey` la remonte quand le camp change.
 */
function PanneauDeChoix({
  picker,
  onPickerChange,
  cards,
  total,
  label,
  value,
  onChange,
  empty,
  listClass,
  listKey,
}: PanneauDeChoixProps) {
  return (
    <>
      <CardPickerToolbar
        state={picker}
        onChange={onPickerChange}
        shown={cards.length}
        total={total}
        label={label}
      />
      <CardChoiceList
        key={listKey}
        cards={cards}
        value={value}
        onChange={onChange}
        empty={empty}
        className={listClass}
      />
    </>
  );
}

interface EtapeDemandeeProps {
  friend: AmiDuTroc;
  picker: TradePickerState;
  onPickerChange: (next: TradePickerState) => void;
  cards: CartesDuChoix;
  total: number;
  onChoose: ChoixDeCarte;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  listClass: string;
  listKey: string;
}

/** L'étape « la carte de l'ami » : on choisit ce que l'on demande. */
function EtapeDemandee({
  friend,
  picker,
  onPickerChange,
  cards,
  total,
  onChoose,
  isPending,
  isError,
  error,
  onRetry,
  listClass,
  listKey,
}: EtapeDemandeeProps) {
  return (
    <>
      <p className="shrink-0 text-sm leading-relaxed text-vellum/70">
        <PlayerNameInText
          render={TROC.friend.requestStepTitle}
          pseudo={friend.pseudo}
          title={friend.title}
        />
      </p>
      {isPending ? (
        <LigneDeChargement />
      ) : isError ? (
        <EchecDeEtape message={tradeErrorMessage(error)} onRetry={onRetry} />
      ) : (
        <PanneauDeChoix
          picker={picker}
          onPickerChange={onPickerChange}
          cards={cards}
          total={total}
          label={TROC.picker.searchLabel}
          value={null}
          onChange={onChoose}
          empty={cards.length === 0 && total > 0 ? TROC.picker.noMatch : TROC.friend.empty}
          listClass={listClass}
          listKey={listKey}
        />
      )}
    </>
  );
}

interface EtapeOfferteProps {
  chosenRequested: ChosenCard | null;
  friend: AmiDuTroc | null;
  picker: TradePickerState;
  onPickerChange: (next: TradePickerState) => void;
  cards: CartesDuChoix;
  total: number;
  chosenId: string | null;
  onChoose: ChoixDeCarte;
  onChangeRequested: () => void;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  listClass: string;
}

/** L'étape « ma carte » : la demande rappelée, puis ce que l'on offre. */
function EtapeOfferte({
  chosenRequested,
  friend,
  picker,
  onPickerChange,
  cards,
  total,
  chosenId,
  onChoose,
  onChangeRequested,
  isPending,
  isError,
  error,
  onRetry,
  listClass,
}: EtapeOfferteProps) {
  return (
    <>
      <p className="shrink-0 text-sm leading-relaxed text-vellum/70">
        {TROC.friend.offerStepTitle}
      </p>
      {chosenRequested ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <p className="font-display text-[13px] text-brass">
            {TROC.offerLine(chosenRequested.nom)}
          </p>
          {friend ? (
            <button type="button" onClick={onChangeRequested} className={outlineButtonClass}>
              {TROC.changeRequested}
            </button>
          ) : null}
        </div>
      ) : null}
      {isPending ? (
        <LigneDeChargement />
      ) : isError ? (
        <EchecDeEtape message={tradeErrorMessage(error)} onRetry={onRetry} />
      ) : (
        <PanneauDeChoix
          picker={picker}
          onPickerChange={onPickerChange}
          cards={cards}
          total={total}
          label={TROC.picker.ownSearchLabel}
          value={chosenId}
          onChange={onChoose}
          empty={cards.length === 0 && total > 0 ? TROC.picker.noMatch : TROC.noFreeCard}
          listClass={listClass}
          listKey="own"
        />
      )}
    </>
  );
}

interface PiedDuDialogueProps {
  chosenRequested: ChosenCard | null;
  offeredCard: ChosenCard | null;
  error: string | null;
  tableauWarning: string | null;
  isPending: boolean;
  canSubmit: boolean;
}

/** Le pied : le résumé du troc, l'échec de l'envoi, la soumission. */
function PiedDuDialogue({
  chosenRequested,
  offeredCard,
  error,
  tableauWarning,
  isPending,
  canSubmit,
}: PiedDuDialogueProps) {
  return (
    <div className="mt-3 shrink-0 border-t border-veil pt-3">
      <p
        aria-live="polite"
        className="min-h-[18px] font-display text-[13px] leading-snug text-vellum/80"
      >
        {chosenRequested && offeredCard ? TROC.summary(chosenRequested.nom, offeredCard.nom) : ''}
      </p>
      <div className={tableauWarning ? 'mb-2' : undefined}>
        <TableauWarningNote show={tableauWarning !== null} message={tableauWarning} />
      </div>
      <FormError message={error} />
      <button type="submit" disabled={!canSubmit} className={`${primaryButtonClass} mt-2`}>
        {isPending ? TROC.submitting : TROC.submit}
      </button>
    </div>
  );
}

/** La soumission n'attend plus que les deux cartes et la fin de l'envoi. */
function peutSoumettre(
  chosenRequested: ChosenCard | null,
  offeredCard: ChosenCard | null,
  isPending: boolean,
) {
  return chosenRequested !== null && offeredCard !== null && !isPending;
}

/**
 * La carte demandée telle qu'elle entre dans le brouillon, si elle est complète.
 * Elle se lit sur les deux champs et non sur `requested` : l'objet prop est
 * reconstruit à chaque rendu du parent, l'effet de remise à zéro doit donc
 * dépendre des valeurs, pas de son identité.
 */
function carteDemandeeInitiale(
  id: string | null | undefined,
  nom: string | null | undefined,
  usedInTableaux: boolean,
): ChosenCard | null {
  if (!id || !nom) return null;
  return { id, nom, usedInTableaux };
}

interface ProposeTradeWarningState {
  cards: Array<Pick<ChosenCard, 'id' | 'nom'>>;
  inline: string | null;
  description: string;
}

function proposeTradeWarningState(
  chosenRequested: ChosenCard | null,
  offeredCard: ChosenCard | null,
): ProposeTradeWarningState {
  const selected: ChosenCard[] = [];
  if (chosenRequested) selected.push(chosenRequested);
  if (offeredCard) {
    selected.push({
      id: offeredCard.id,
      nom: offeredCard.nom,
      usedInTableaux: offeredCard.usedInTableaux,
    });
  }
  const cards = tableauWarningCards(selected);
  return {
    cards,
    inline: cards.length > 0 ? TROC.tableauWarning.proposeInline(cards.length) : null,
    description:
      cards.length > 1 ? TROC.tableauWarning.proposeMultiple : TROC.tableauWarning.proposeSingle,
  };
}

/** Les cartes déjà engagées dans une offre en attente, des deux côtés. */
function pendingOfferCardIds(
  ...lists: ReadonlyArray<readonly TradeOffer[] | undefined>
): Set<string> {
  const ids = new Set<string>();
  for (const offers of lists) {
    for (const offer of offers ?? []) {
      if (offer.status !== 'PENDING') continue;
      ids.add(offer.offeredCard.id);
      ids.add(offer.requestedCard.id);
    }
  }
  return ids;
}

/** Les cartes propres disponibles pour l'offre : ni verrouillées ni déjà engagées. */
function ownTradeCards<T extends { id: string; locked: boolean }>(
  items: readonly T[],
  engagedCardIds: ReadonlySet<string>,
): T[] {
  return items.filter((card) => !card.locked && !engagedCardIds.has(card.id));
}

function proposeTradePayload(
  chosenRequested: ChosenCard | null,
  offeredCard: ChosenCard | null,
): { offeredCardId: string; requestedCardId: string; needsWarning: boolean } | null {
  if (!chosenRequested || !offeredCard) return null;
  return {
    offeredCardId: offeredCard.id,
    requestedCardId: chosenRequested.id,
    needsWarning: requiresTableauWarning([offeredCard, chosenRequested]),
  };
}

/**
 * Une seule modale, deux temps, et les deux se choisissent en cliquant une
 * planche : d'abord la carte de l'ami à demander (quand la proposition part de
 * La salle des Amis), puis la sienne. Aucun sélecteur natif.
 */
export function ProposeTradeDialog({
  open,
  onOpenChange,
  requested = null,
  friend = null,
  onProposed,
}: ProposeTradeDialogProps) {
  const titleId = useId();
  const queryClient = useQueryClient();
  const friendId = friend?.id ?? null;
  const requestedId = requested?.id ?? null;
  const requestedNom = requested?.nom ?? null;
  const requestedUsedInTableaux = requested?.usedInTableaux ?? false;

  const [step, setStep] = useState<Step>(requestedId ? 'offered' : 'requested');
  const [chosenRequested, setChosenRequested] = useState<ChosenCard | null>(() =>
    carteDemandeeInitiale(requestedId, requestedNom, requestedUsedInTableaux),
  );
  const [offeredCardId, setOfferedCardId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warningOpen, setWarningOpen] = useState(false);
  // Une recherche et un tri par camp : deux listes indépendantes, et l'état
  // repart de zéro à chaque ouverture du dialogue.
  const [friendPicker, setFriendPicker] = useState<TradePickerState>(EMPTY_TRADE_PICKER);
  const [ownPicker, setOwnPicker] = useState<TradePickerState>(EMPTY_TRADE_PICKER);

  useEffect(() => {
    if (!open) return;
    // `friendId` ne sert pas au calcul mais doit relancer la remise à zéro :
    // changer d'ami pendant que le dialogue est ouvert repart d'un brouillon vide.
    void friendId;
    setStep(requestedId ? 'offered' : 'requested');
    setChosenRequested(carteDemandeeInitiale(requestedId, requestedNom, requestedUsedInTableaux));
    setOfferedCardId(null);
    setError(null);
    setWarningOpen(false);
    setFriendPicker(EMPTY_TRADE_PICKER);
    setOwnPicker(EMPTY_TRADE_PICKER);
  }, [open, requestedId, requestedNom, requestedUsedInTableaux, friendId]);

  const friendCards = useQuery({
    ...friendTradeCardsQueryOptions(friendId ?? ''),
    enabled: open && step === 'requested' && friendId !== null,
  });

  const choosingOffered = open && step === 'offered';

  const collection = useQuery({
    ...collectionQueryOptions,
    enabled: choosingOffered,
  });

  const receivedOffers = useQuery({
    ...tradeOffersQueryOptions('received'),
    enabled: choosingOffered,
  });
  const sentOffers = useQuery({
    ...tradeOffersQueryOptions('sent'),
    enabled: choosingOffered,
  });

  const engagedCardIds = pendingOfferCardIds(receivedOffers.data, sentOffers.data);

  const mutation = useMutation({
    mutationFn: proposeTrade,
    onSuccess: () => {
      setWarningOpen(false);
      void queryClient.invalidateQueries({ queryKey: collectionQueryKey });
      void queryClient.invalidateQueries({ queryKey: tradeOffersQueryKey('sent') });
      void queryClient.invalidateQueries({ queryKey: tradeOffersQueryKey('received') });
      if (chosenRequested) {
        void queryClient.invalidateQueries({ queryKey: cardDetailQueryKey(chosenRequested.id) });
      }
      onOpenChange(false);
      onProposed?.();
    },
    onError: (failure) => setError(tradeErrorMessage(failure)),
  });

  const friendCardsAll = useMemo(
    () => tradeableCards(friendCards.data?.cards ?? []),
    [friendCards.data],
  );
  const friendTotal = friendCards.data?.total ?? 0;
  const visibleFriendCards = useMemo(
    () => sortTradeCards(filterTradeCards(friendCardsAll, friendPicker), friendPicker.sort),
    [friendCardsAll, friendPicker],
  );

  const ownCardsAll = useMemo(
    () => tradeableCards(ownTradeCards(collection.data?.items ?? [], engagedCardIds)),
    // `engagedCardIds` est recalculé à chaque rendu : la liste reste petite.
    [collection.data, engagedCardIds],
  );
  const visibleOwnCards = useMemo(
    () => sortTradeCards(filterTradeCards(ownCardsAll, ownPicker), ownPicker.sort),
    [ownCardsAll, ownPicker],
  );

  if (!open) return null;

  const offeredCard = ownCardsAll.find((card) => card.id === offeredCardId) ?? null;
  const canSubmit = peutSoumettre(chosenRequested, offeredCard, mutation.isPending);

  const warningState = proposeTradeWarningState(chosenRequested, offeredCard);

  function submitProposal(): void {
    const payload = proposeTradePayload(chosenRequested, offeredCard);
    if (!payload) return;
    setError(null);
    if (payload.needsWarning) {
      setWarningOpen(true);
      return;
    }
    mutation.mutate({
      offeredCardId: payload.offeredCardId,
      requestedCardId: payload.requestedCardId,
    });
  }

  function confirmProposal(): void {
    const payload = proposeTradePayload(chosenRequested, offeredCard);
    if (payload) {
      setError(null);
      mutation.mutate({
        offeredCardId: payload.offeredCardId,
        requestedCardId: payload.requestedCardId,
      });
    }
  }

  function onWarningOpenChange(nextOpen: boolean): void {
    if (nextOpen || mutation.isPending) return;
    setWarningOpen(false);
    setError(null);
  }

  // La liste est le seul défileur vertical : elle prend la place restante du
  // corps borné et ne peut pas être rognée par le bas de la feuille, même quand
  // le panneau de filtres est ouvert. Sur bureau elle garde sa hauteur d'origine.
  const listClass =
    'flex-1 min-h-[5rem] rounded-[2px] border border-veil bg-cabinet-sunk/30 p-1 md:h-[min(22rem,45vh)] md:flex-none';

  return (
    <>
      <Sheet
        onClose={() => onOpenChange(false)}
        labelledBy={titleId}
        motion="rise-mobile"
        grip
        locked={warningOpen}
        containerClassName="fixed inset-0 z-50"
        panelClassName="fixed inset-x-0 bottom-0 z-50 flex h-[85vh] max-h-[85vh] flex-col overflow-hidden rounded-t-panel border-t border-brass/30 bg-cabinet-raised p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-lifted md:inset-x-auto md:bottom-auto md:top-1/2 md:left-1/2 md:h-auto md:w-[min(44rem,94vw)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-sheet md:border"
        header={(close) => (
          <div className="flex shrink-0 items-start justify-between gap-4">
            <h2 id={titleId} className="font-display text-xl text-vellum">
              {TROC.dialogTitle}
            </h2>
            <button type="button" onClick={close} className={outlineButtonClass}>
              {TROC.close}
            </button>
          </div>
        )}
      >
        <form
          className="mt-3 flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            submitProposal();
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
            {step === 'requested' && friend ? (
              <EtapeDemandee
                friend={friend}
                picker={friendPicker}
                onPickerChange={setFriendPicker}
                cards={visibleFriendCards}
                total={friendTotal}
                onChoose={(card) => {
                  setChosenRequested({
                    id: card.id,
                    nom: card.nom,
                    usedInTableaux: card.usedInTableaux === true,
                  });
                  setOfferedCardId(null);
                  setError(null);
                  setStep('offered');
                }}
                isPending={friendCards.isPending}
                isError={friendCards.isError}
                error={friendCards.error}
                onRetry={() => void friendCards.refetch()}
                listClass={listClass}
                listKey={`friend-${friendId ?? ''}`}
              />
            ) : (
              <EtapeOfferte
                chosenRequested={chosenRequested}
                friend={friend}
                picker={ownPicker}
                onPickerChange={setOwnPicker}
                cards={visibleOwnCards}
                total={ownCardsAll.length}
                chosenId={offeredCardId}
                onChoose={(card) => {
                  setOfferedCardId(card.id);
                  setError(null);
                }}
                onChangeRequested={() => {
                  setOfferedCardId(null);
                  setError(null);
                  setStep('requested');
                }}
                isPending={collection.isPending}
                isError={collection.isError}
                error={collection.error}
                onRetry={() => void collection.refetch()}
                listClass={listClass}
              />
            )}
          </div>

          <PiedDuDialogue
            chosenRequested={chosenRequested}
            offeredCard={offeredCard}
            error={error}
            tableauWarning={warningState.inline}
            isPending={mutation.isPending}
            canSubmit={canSubmit}
          />
        </form>
      </Sheet>
      <TableauWarningDialog
        open={warningOpen}
        title={TROC.tableauWarning.title}
        description={warningState.description}
        cards={warningState.cards}
        cardsLabel={TROC.tableauWarning.cardsLabel(warningState.cards.length)}
        confirmLabel={TROC.tableauWarning.proposeConfirm}
        pendingLabel={TROC.tableauWarning.proposePending}
        cancelLabel={TROC.tableauWarning.cancel}
        pending={mutation.isPending}
        error={warningOpen ? error : null}
        onConfirm={confirmProposal}
        onOpenChange={onWarningOpenChange}
      />
    </>
  );
}
