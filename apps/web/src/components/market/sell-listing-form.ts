import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { collectionQueryKey } from '../../lib/collection';
import {
  createListing,
  marketErrorMessage,
  marketListingsQueryKey,
  myListingsQueryKey,
} from '../../lib/market';
import { readSellPrice, resolveSellSubmission, type SellListingCard } from '../../lib/sell-listing';
import { collectionStatsQueryKey } from '../../lib/tickets';
import { type TableauWarningCard, tableauWarningCards } from '../ui/tableau-warning-dialog';

export interface SellListingFormOptions {
  selected: SellListingCard | null;
  onListed?: () => void;
  invalidateExtra?: (queryClient: QueryClient, listedCardId: string) => void;
}

export interface SellListingFormState {
  price: string;
  priceError: string | null;
  formValid: boolean;
  isPending: boolean;
  error: unknown;
  dialogError: string | null;
  warningOpen: boolean;
  warningCards: Array<Pick<TableauWarningCard, 'id' | 'nom'>>;
  onPriceChange: (value: string) => void;
  submit: () => void;
  confirm: () => void;
  onWarningOpenChange: (nextOpen: boolean) => void;
}

/**
 * État, validation, mutation et invalidations d'une mise en vente, partagés
 * par le Comptoir et la fiche carte. Le sélecteur d'exemplaire, les libellés et
 * les invalidations propres à la fiche restent chez l'appelant.
 */
export function useSellListingForm({
  selected,
  onListed,
  invalidateExtra,
}: SellListingFormOptions): SellListingFormState {
  const queryClient = useQueryClient();
  const [price, setPrice] = useState('');
  const [warningOpen, setWarningOpen] = useState(false);

  const { parsedPrice, priceValid, priceError } = readSellPrice(price);
  const formValid = selected !== null && priceValid;

  const createMutation = useMutation({
    mutationFn: createListing,
    onSuccess: (_data, variables) => {
      setWarningOpen(false);
      setPrice('');
      onListed?.();
      void queryClient.invalidateQueries({ queryKey: myListingsQueryKey });
      void queryClient.invalidateQueries({ queryKey: marketListingsQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionStatsQueryKey });
      invalidateExtra?.(queryClient, variables.userCardId);
    },
  });

  function submit(): void {
    const decision = resolveSellSubmission({ selected, priceValid });
    if (decision === 'skip') return;
    if (decision === 'warn') {
      createMutation.reset();
      setWarningOpen(true);
      return;
    }
    if (selected === null) return;
    createMutation.mutate({ userCardId: selected.id, price: parsedPrice });
  }

  function confirm(): void {
    if (selected === null || !formValid) return;
    createMutation.mutate({ userCardId: selected.id, price: parsedPrice });
  }

  function onWarningOpenChange(nextOpen: boolean): void {
    if (nextOpen || createMutation.isPending) return;
    setWarningOpen(false);
    createMutation.reset();
  }

  const warningCards = selected === null ? [] : tableauWarningCards([selected]);

  return {
    price,
    priceError,
    formValid,
    isPending: createMutation.isPending,
    error: createMutation.error,
    dialogError: createMutation.error ? marketErrorMessage(createMutation.error) : null,
    warningOpen,
    warningCards,
    onPriceChange: setPrice,
    submit,
    confirm,
    onWarningOpenChange,
  };
}

export interface SellWarningDialogLabels {
  title: string;
  description: string;
  cardsLabel: string;
  confirmLabel: string;
  pendingLabel: string;
  cancelLabel: string;
}

/** Props du dialogue d'avertissement de tableau, communes aux deux ventes. */
export function sellWarningDialogProps(
  form: SellListingFormState,
  labels: SellWarningDialogLabels,
) {
  return {
    open: form.warningOpen,
    title: labels.title,
    description: labels.description,
    cards: form.warningCards,
    cardsLabel: labels.cardsLabel,
    confirmLabel: labels.confirmLabel,
    pendingLabel: labels.pendingLabel,
    cancelLabel: labels.cancelLabel,
    pending: form.isPending,
    error: form.dialogError,
    onConfirm: form.confirm,
    onOpenChange: form.onWarningOpenChange,
  };
}
