import { persistStore } from 'redux-persist';
import {
  checkoutStarted,
  initialCheckoutState,
  PERSISTED_CHECKOUT_FIELDS,
} from '../features/checkout/checkout.slice';
import { localStorageAdapter, makeStore, reconcileWhitelisted } from './store';
import type { CheckoutApi } from '../shared/api/checkout-api';

const PERSIST_KEY = 'persist:checkout';

/** Lee lo que redux-persist escribió en localStorage (cada campo va serializado aparte). */
const readPersisted = (): Record<string, unknown> => {
  const raw = JSON.parse(localStorage.getItem(PERSIST_KEY) ?? '{}') as Record<string, string>;
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, JSON.parse(value)]));
};

describe('store', () => {
  beforeEach(() => localStorage.clear());

  it('injects the API into thunks as the extra argument', async () => {
    const api = { getProducts: jest.fn().mockResolvedValue([]) } as unknown as CheckoutApi;
    const store = makeStore({ api });

    const result = await store.dispatch((_dispatch, _getState, extra) => extra.api.getProducts());

    expect(result).toEqual([]);
    expect(api.getProducts).toHaveBeenCalled();
  });

  it('persists the checkout progress but never the card token', async () => {
    const store = makeStore();
    let persistor!: ReturnType<typeof persistStore>;
    // Se espera a que redux-persist termine de rehidratar antes de cambiar el estado.
    await new Promise<void>((resolve) => {
      persistor = persistStore(store, null, resolve);
    });
    store.dispatch(checkoutStarted({ productId: 'p-1', quantity: 2 }));

    await persistor.flush();
    const persisted = readPersisted();

    expect(persisted).toMatchObject({ step: 'payment', productId: 'p-1', quantity: 2 });
    // Exactamente la lista blanca (más la metadata de redux-persist): cardToken queda fuera
    // aunque exista en el estado.
    expect(Object.keys(persisted).sort()).toEqual(
      [...PERSISTED_CHECKOUT_FIELDS, '_persist'].sort(),
    );
    expect(store.getState().checkout).toHaveProperty('cardToken');
  });

  it('restores the persisted progress but ignores a card token found in storage', async () => {
    localStorage.setItem(
      PERSIST_KEY,
      JSON.stringify({
        step: JSON.stringify('summary'),
        productId: JSON.stringify('p-9'),
        quantity: JSON.stringify(3),
        cardToken: JSON.stringify('tok_should_be_ignored'),
        _persist: JSON.stringify({ version: 1, rehydrated: true }),
      }),
    );
    const store = makeStore();

    await new Promise<void>((resolve) => persistStore(store, null, resolve));

    expect(store.getState().checkout).toMatchObject({
      ...initialCheckoutState,
      step: 'summary',
      productId: 'p-9',
      quantity: 3,
      cardToken: null,
    });
  });

  describe('reconcileWhitelisted', () => {
    const original = initialCheckoutState;

    it('keeps the reduced state when nothing was stored', () => {
      expect(reconcileWhitelisted(undefined, original, original)).toBe(original);
    });

    it('does not overwrite a field the reducer changed before rehydrating', () => {
      const reduced = { ...original, quantity: 5 };

      const result = reconcileWhitelisted({ quantity: 2, productId: 'p-1' }, original, reduced);

      expect(result).toMatchObject({ quantity: 5, productId: 'p-1' });
    });
  });

  it('reads, writes and removes through localStorage', async () => {
    await localStorageAdapter.setItem('k', 'v');
    await expect(localStorageAdapter.getItem('k')).resolves.toBe('v');

    await localStorageAdapter.removeItem('k');
    await expect(localStorageAdapter.getItem('k')).resolves.toBeNull();
  });
});
