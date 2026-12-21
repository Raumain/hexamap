import { afterAll, afterEach, beforeAll, describe, expect, it, mock } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import type { CollectionCard } from '../../../apps/web/src/lib/collection';
import { installDomAppMocks } from './helpers/dom-app-mocks';

// E41 — le comportement réel du formulaire d'enchère encore porté par la fiche
// carte (champs, brouillon, mutation, réinitialisation) et de l'avertissement de
// tableau conservé pour la mise en vente depuis la fiche carte.

GlobalRegistrator.register({ url: 'http://localhost/market' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

type ModuleRecord = Record<string, unknown>;

interface MutationCallbacks {
  readonly onSuccess?: (data: unknown, variables: unknown) => void;
}

interface MutationCall {
  readonly variables: unknown;
  readonly callbacks: MutationCallbacks | undefined;
}

interface MarketFormsHarness {
  readonly act: (callback: () => void | Promise<void>) => Promise<void>;
  readonly createElement: typeof import('react').createElement;
  readonly createRoot: typeof import('react-dom/client').createRoot;
  readonly AuctionCreationForm: typeof import('../../../apps/web/src/components/market/auction-form').AuctionCreationForm;
  readonly SaleWarningHarness: (props: { card: CollectionCard }) => ReactNode;
}

const TABLEAU_INLINE =
  "Cette carte est utilisée dans un tableau : elle y reste tant que la vente n'est pas conclue.";
const TABLEAU_TITLE = 'Carte utilisée dans un tableau';

let harness: MarketFormsHarness;
let reactRuntime: typeof import('react');
let saleFormHook: typeof import('../../../apps/web/src/components/market/sell-listing-form').useSellListingForm;
let saleDialogProps: typeof import('../../../apps/web/src/components/market/sell-listing-form').sellWarningDialogProps;
let TableauNote: typeof import('../../../apps/web/src/components/ui/tableau-warning-dialog').TableauWarningNote;
let TableauDialog: typeof import('../../../apps/web/src/components/ui/tableau-warning-dialog').TableauWarningDialog;
const roots: Root[] = [];
const containers: HTMLElement[] = [];
let mutationCalls: MutationCall[] = [];

function SaleWarningHarness({ card: target }: { card: CollectionCard }): ReactNode {
  const sell = saleFormHook({ selected: target });
  return reactRuntime.createElement(
    'div',
    null,
    reactRuntime.createElement(TableauNote, {
      show: target.usedInTableaux === true,
      message: TABLEAU_INLINE,
    }),
    reactRuntime.createElement('input', {
      id: 'sell-price',
      type: 'number',
      value: sell.price,
      onChange: (event: { target: { value: string } }) => sell.onPriceChange(event.target.value),
    }),
    reactRuntime.createElement(
      'button',
      { type: 'button', onClick: () => sell.submit() },
      'Mettre en vente',
    ),
    reactRuntime.createElement(
      TableauDialog,
      saleDialogProps(sell, {
        title: TABLEAU_TITLE,
        description: 'La carte reste dans le tableau tant que la vente n’est pas conclue.',
        cardsLabel: 'Carte concernée',
        confirmLabel: 'Confirmer',
        pendingLabel: 'En cours…',
        cancelLabel: 'Annuler',
      }),
    ),
  );
}

function mutationStub() {
  return {
    isPending: false,
    isError: false,
    error: null,
    variables: undefined,
    mutate: (variables: unknown, callbacks?: MutationCallbacks) => {
      mutationCalls.push({ variables, callbacks });
    },
    mutateAsync: async (variables: unknown) => variables,
    reset: () => undefined,
  };
}

const baseCard: Omit<CollectionCard, 'id' | 'nom' | 'category' | 'refCode'> = {
  codePostal: null,
  blasonUrl: null,
  blasonCredit: null,
  rarity: null,
  score: null,
  acquiredAt: '2026-01-01T00:00:00.000Z',
  source: 'TICKET',
  kind: 'BASE',
  locked: false,
  usedInTableaux: false,
  engaged: false,
  badge: null,
};

function card(
  id: string,
  nom: string,
  refCode: string,
  overrides: Partial<CollectionCard> = {},
): CollectionCard {
  return {
    ...baseCard,
    id,
    nom,
    category: 'COMMUNE',
    refCode,
    ...overrides,
  };
}

beforeAll(async () => {
  await installDomAppMocks();

  const react = await import('react');
  const reactDomClient = await import('react-dom/client');
  const webNodeModules = new URL('../../../apps/web/node_modules/', import.meta.url).href;
  const actualQuery = (await import(`${webNodeModules}@tanstack/react-query`)) as ModuleRecord;
  const queryClientStub = {
    invalidateQueries: async () => undefined,
  };

  mock.module('@tanstack/react-query', () => ({
    ...actualQuery,
    useMutation: () => mutationStub(),
    useQueryClient: () => queryClientStub,
  }));

  const auctionFormPath = '../../../apps/web/src/components/market/auction-form';
  const sellListingFormPath = '../../../apps/web/src/components/market/sell-listing-form';
  const tableauDialogPath = '../../../apps/web/src/components/ui/tableau-warning-dialog';
  const auctionForm = (await import(auctionFormPath)) as {
    AuctionCreationForm: typeof import('../../../apps/web/src/components/market/auction-form').AuctionCreationForm;
  };
  const sellListingForm = (await import(sellListingFormPath)) as {
    useSellListingForm: typeof import('../../../apps/web/src/components/market/sell-listing-form').useSellListingForm;
    sellWarningDialogProps: typeof import('../../../apps/web/src/components/market/sell-listing-form').sellWarningDialogProps;
  };
  const tableauDialog = (await import(tableauDialogPath)) as {
    TableauWarningNote: typeof import('../../../apps/web/src/components/ui/tableau-warning-dialog').TableauWarningNote;
    TableauWarningDialog: typeof import('../../../apps/web/src/components/ui/tableau-warning-dialog').TableauWarningDialog;
  };

  reactRuntime = react;
  saleFormHook = sellListingForm.useSellListingForm;
  saleDialogProps = sellListingForm.sellWarningDialogProps;
  TableauNote = tableauDialog.TableauWarningNote;
  TableauDialog = tableauDialog.TableauWarningDialog;

  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
    AuctionCreationForm: auctionForm.AuctionCreationForm,
    SaleWarningHarness,
  };
});

afterEach(async () => {
  mutationCalls = [];
  for (const root of roots.splice(0)) {
    await harness.act(() => root.unmount());
  }
  for (const container of containers.splice(0)) container.remove();
});

afterAll(() => {
  GlobalRegistrator.unregister();
});

async function render(element: ReactNode): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  containers.push(container);
  const root = harness.createRoot(container);
  roots.push(root);
  await harness.act(() => {
    root.render(element);
  });
  return container;
}

function setInputValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function queryInput(container: HTMLElement, id: string): HTMLInputElement {
  const input = container.querySelector<HTMLInputElement>(`#${id}`);
  if (!input) throw new Error(`Champ #${id} introuvable`);
  return input;
}

function buttonByText(root: ParentNode, text: string): HTMLButtonElement | null {
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
  return buttons.find((button) => button.textContent?.trim() === text) ?? null;
}

describe('E41 — formulaires d’enchère et de vente', () => {
  it('valide les champs, crée l’enchère puis réinitialise le formulaire', async () => {
    let created = 0;
    const container = await render(
      harness.createElement(harness.AuctionCreationForm, {
        title: 'Mettre aux enchères',
        selected: { id: 'libre-1', nom: 'Bordeaux' },
        selector: harness.createElement('p', null, 'Sélecteur d’exemplaire'),
        onCreated: () => {
          created += 1;
        },
      }),
    );

    const submit = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    expect(submit?.disabled).toBe(true);

    await harness.act(() => {
      setInputValue(queryInput(container, 'auction-start-price'), '100');
      setInputValue(queryInput(container, 'auction-min-increment'), '10');
      setInputValue(queryInput(container, 'auction-duration-hours'), '24');
    });

    expect(submit?.disabled).toBe(false);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(container.textContent).not.toContain(TABLEAU_TITLE);
    const form = container.querySelector('form');
    expect(form).not.toBeNull();
    if (!form) return;

    await harness.act(() => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(mutationCalls).toHaveLength(1);
    expect(mutationCalls[0]?.variables).toEqual({
      userCardId: 'libre-1',
      startPrice: 100,
      minIncrement: 10,
      durationHours: 24,
    });

    await harness.act(() => {
      mutationCalls[0]?.callbacks?.onSuccess?.(undefined, mutationCalls[0]?.variables);
    });
    expect(queryInput(container, 'auction-start-price').value).toBe('');
    expect(queryInput(container, 'auction-min-increment').value).toBe('');
    expect(queryInput(container, 'auction-duration-hours').value).toBe('');
    expect(created).toBe(1);
  });

  it('garde le bouton désactivé sans exemplaire sélectionné', async () => {
    const container = await render(
      harness.createElement(harness.AuctionCreationForm, {
        title: 'Mettre aux enchères',
        selected: null,
        selector: harness.createElement('p', null, 'Sélecteur d’exemplaire'),
        onCreated: () => undefined,
      }),
    );

    await harness.act(() => {
      setInputValue(queryInput(container, 'auction-start-price'), '100');
      setInputValue(queryInput(container, 'auction-min-increment'), '10');
      setInputValue(queryInput(container, 'auction-duration-hours'), '24');
    });
    const form = container.querySelector('form');
    expect(form).not.toBeNull();
    if (!form) return;

    await harness.act(() => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(container.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(
      true,
    );
    expect(mutationCalls).toHaveLength(0);
  });

  it('conserve l’avertissement de tableau et sa confirmation pour la vente', async () => {
    const container = await render(
      harness.createElement(harness.SaleWarningHarness, {
        card: card('vente-tableau', 'Paris', '75056', { usedInTableaux: true, engaged: true }),
      }),
    );

    expect(container.querySelector('[role="status"]')?.textContent).toBe(TABLEAU_INLINE);

    await harness.act(() => {
      setInputValue(queryInput(container, 'sell-price'), '250');
    });
    const submit = buttonByText(container, 'Mettre en vente');
    expect(submit).not.toBeNull();
    expect(submit?.disabled).toBe(false);

    await harness.act(() => {
      submit?.click();
    });
    expect(mutationCalls).toHaveLength(0);

    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain(TABLEAU_TITLE);
    expect(dialog?.textContent).toContain('Paris');
    const confirm = buttonByText(dialog ?? document, 'Confirmer');
    expect(confirm).not.toBeNull();

    await harness.act(() => {
      confirm?.click();
    });
    expect(mutationCalls).toHaveLength(1);
    expect(mutationCalls[0]?.variables).toEqual({ userCardId: 'vente-tableau', price: 250 });
  });
});
