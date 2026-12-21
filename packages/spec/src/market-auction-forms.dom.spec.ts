import { afterAll, afterEach, beforeAll, describe, expect, it, mock } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { AUCTIONS_MINE, MARKET_MINE } from '../../../apps/web/src/content/market';
import type { CollectionCard } from '../../../apps/web/src/lib/collection';
import { installDomAppMocks } from './helpers/dom-app-mocks';

// E41 — le comportement réel des formulaires d'enchère et de vente :
// l'enchère écarte en amont les cartes utilisées dans un tableau, sans
// dialogue ni note d'avertissement, tandis que la vente conserve l'avertissement
// et sa confirmation explicite.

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

interface CollectionQueryState {
  readonly data: { readonly items: CollectionCard[]; readonly total: number };
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly error: unknown;
  readonly refetch: () => Promise<void>;
}

interface MarketFormsHarness {
  readonly act: (callback: () => void | Promise<void>) => Promise<void>;
  readonly createElement: typeof import('react').createElement;
  readonly createRoot: typeof import('react-dom/client').createRoot;
  readonly CreateAuctionForm: typeof import('../../../apps/web/src/components/market/auction-form').CreateAuctionForm;
  readonly SellForm: typeof import('../../../apps/web/src/components/market/sell-form').SellForm;
}

let harness: MarketFormsHarness;
const roots: Root[] = [];
const containers: HTMLElement[] = [];
let collectionQueryState: CollectionQueryState = emptyQueryState();
let mutationCalls: MutationCall[] = [];

function emptyQueryState(): CollectionQueryState {
  return {
    data: { items: [], total: 0 },
    isPending: false,
    isError: false,
    error: null,
    refetch: async () => undefined,
  };
}

function collectionData(items: CollectionCard[]): CollectionQueryState {
  return {
    data: { items, total: items.length },
    isPending: false,
    isError: false,
    error: null,
    refetch: async () => undefined,
  };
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
    useQuery: () => collectionQueryState,
    useMutation: () => mutationStub(),
    useQueryClient: () => queryClientStub,
  }));

  // Le sélecteur virtuel dépend de mesures de défilement absentes de happy-dom :
  // un sélecteur simple expose les cartes et déclenche le même `onChange`.
  mock.module('../../../apps/web/src/components/card-picker', () => ({
    CardPicker: (props: {
      cards: readonly CollectionCard[];
      value: string;
      onChange: (cardId: string) => void;
    }) =>
      react.createElement(
        'div',
        { 'data-testid': 'card-picker' },
        props.cards.map((item) =>
          react.createElement(
            'button',
            {
              key: item.id,
              type: 'button',
              'aria-pressed': item.id === props.value,
              onClick: () => props.onChange(item.id),
            },
            item.nom,
          ),
        ),
      ),
  }));

  const auctionFormPath = '../../../apps/web/src/components/market/auction-form';
  const sellFormPath = '../../../apps/web/src/components/market/sell-form';
  const auctionForm = (await import(auctionFormPath)) as {
    CreateAuctionForm: typeof import('../../../apps/web/src/components/market/auction-form').CreateAuctionForm;
  };
  const sellForm = (await import(sellFormPath)) as {
    SellForm: typeof import('../../../apps/web/src/components/market/sell-form').SellForm;
  };

  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
    CreateAuctionForm: auctionForm.CreateAuctionForm,
    SellForm: sellForm.SellForm,
  };
});

afterEach(async () => {
  mutationCalls = [];
  collectionQueryState = emptyQueryState();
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
  it('ne propose que les cartes éligibles aux enchères, sans avertissement de tableau', async () => {
    collectionQueryState = collectionData([
      card('libre-1', 'Bordeaux', '33063'),
      card('libre-2', 'Bordeaux', '33063'),
      card('tableau-1', 'Paris', '75056', { usedInTableaux: true, engaged: true }),
      card('tableau-2', 'Paris', '75056', { usedInTableaux: true, engaged: true }),
    ]);

    const container = await render(harness.createElement(harness.CreateAuctionForm, null));

    const pickerButtons = Array.from(
      container.querySelectorAll<HTMLButtonElement>('fieldset button'),
    );
    expect(pickerButtons).toHaveLength(1);
    expect(pickerButtons[0]?.textContent).toContain('Bordeaux');
    expect(container.textContent).not.toContain('Paris');
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(container.textContent).not.toContain(MARKET_MINE.tableauWarningTitle);
    expect(container.textContent).not.toContain(MARKET_MINE.tableauWarningInline);

    await harness.act(() => {
      pickerButtons[0]?.click();
    });
    await harness.act(() => {
      setInputValue(queryInput(container, 'auction-start-price'), '100');
      setInputValue(queryInput(container, 'auction-min-increment'), '10');
      setInputValue(queryInput(container, 'auction-duration-hours'), '24');
    });

    const submit = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    expect(submit?.disabled).toBe(false);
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
    const pickerAfter = container.querySelector<HTMLButtonElement>('fieldset button');
    expect(pickerAfter?.getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('n’affiche ni formulaire ni avertissement quand seules des cartes de tableau sont possédées', async () => {
    collectionQueryState = collectionData([
      card('tableau-1', 'Paris', '75056', { usedInTableaux: true, engaged: true }),
      card('tableau-2', 'Paris', '75056', { usedInTableaux: true, engaged: true }),
    ]);

    const container = await render(harness.createElement(harness.CreateAuctionForm, null));

    expect(container.textContent).toContain(AUCTIONS_MINE.eligibleEmpty);
    expect(container.querySelector('form')).toBeNull();
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(container.textContent).not.toContain(MARKET_MINE.tableauWarningTitle);
  });

  it('conserve l’avertissement de tableau et sa confirmation pour la vente', async () => {
    collectionQueryState = collectionData([
      card('vente-tableau', 'Paris', '75056', { usedInTableaux: true, engaged: true }),
    ]);

    const container = await render(harness.createElement(harness.SellForm, null));
    const pickerButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="card-picker"] button',
    );
    expect(pickerButton?.textContent).toBe('Paris');

    await harness.act(() => {
      pickerButton?.click();
    });
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      MARKET_MINE.tableauWarningInline,
    );

    await harness.act(() => {
      setInputValue(queryInput(container, 'sell-price'), '250');
    });
    const submit = buttonByText(container, MARKET_MINE.sellSubmit);
    expect(submit).not.toBeNull();
    expect(submit?.disabled).toBe(false);

    await harness.act(() => {
      submit?.click();
    });
    expect(mutationCalls).toHaveLength(0);

    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain(MARKET_MINE.tableauWarningTitle);
    expect(dialog?.textContent).toContain('Paris');
    const confirm = buttonByText(dialog ?? document, MARKET_MINE.tableauWarningConfirm);
    expect(confirm).not.toBeNull();

    await harness.act(() => {
      confirm?.click();
    });
    expect(mutationCalls).toHaveLength(1);
    expect(mutationCalls[0]?.variables).toEqual({ userCardId: 'vente-tableau', price: 250 });
  });
});
