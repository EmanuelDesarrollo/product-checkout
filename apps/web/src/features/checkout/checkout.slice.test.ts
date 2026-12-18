import { configureStore, type Middleware, type UnknownAction } from '@reduxjs/toolkit';
import { makeStore, rootReducer, type ThunkExtra } from '../../app/store';
import { ApiError } from '../../shared/api/http-client';
import type { PaymentProviderApi } from '../../shared/api/payment-provider-api';
import {
  checkoutReducer,
  paymentDetailsCancelled,
  submitPaymentDetails,
  checkoutReset,
  checkoutStarted,
  initialCheckoutState,
  isFinalStatus,
  PERSISTED_CHECKOUT_FIELDS,
  stepChanged,
} from './checkout.slice';

describe('checkout slice', () => {
  it('starts on the product step with one unit', () => {
    expect(checkoutReducer(undefined, { type: '@@init' })).toEqual(initialCheckoutState);
    expect(initialCheckoutState).toMatchObject({ step: 'product', quantity: 1 });
  });

  it('starts a fresh checkout and moves to the payment step', () => {
    const previous = { ...initialCheckoutState, cardToken: 'tok_old', transactionId: 'tx-old' };

    const state = checkoutReducer(previous, checkoutStarted({ productId: 'p-1', quantity: 2 }));

    expect(state).toEqual({
      ...initialCheckoutState,
      productId: 'p-1',
      quantity: 2,
      step: 'payment',
    });
  });

  it('changes the current step', () => {
    expect(checkoutReducer(initialCheckoutState, stepChanged('summary')).step).toBe('summary');
  });

  it('resets everything, including the in-memory card token', () => {
    const state = { ...initialCheckoutState, step: 'status' as const, cardToken: 'tok_1' };

    expect(checkoutReducer(state, checkoutReset())).toEqual(initialCheckoutState);
  });

  it('never lists the card token as a persisted field', () => {
    expect(PERSISTED_CHECKOUT_FIELDS).not.toContain('cardToken');
  });
});

describe('submitPaymentDetails', () => {
  const input = {
    customer: { fullName: 'Pedro Pérez', email: 'pedro@example.com', phone: '3001234567' },
    delivery: { addressLine: 'Calle 1 # 2-3', city: 'Bogotá', region: 'Cundinamarca' },
    card: { number: '4242 4242 4242 4242', expiry: '12/29', cvc: '789', holder: 'Pedro Pérez' },
  };

  /** Store real con un middleware que registra cada acción despachada. */
  const setup = (tokenizeCard: PaymentProviderApi['tokenizeCard']) => {
    const actions: UnknownAction[] = [];
    const recorder: Middleware = () => (next) => (action) => {
      actions.push(action as UnknownAction);
      return next(action);
    };
    const extra = { api: {}, paymentProvider: { tokenizeCard } } as unknown as ThunkExtra;
    const store = configureStore({
      reducer: rootReducer,
      middleware: (getDefault) =>
        getDefault({ thunk: { extraArgument: extra }, serializableCheck: false }).concat(recorder),
    });
    store.dispatch(checkoutStarted({ productId: 'p-1', quantity: 1 }));
    return { store, actions };
  };

  it('stores only the brand, last four and token, then moves to the summary', async () => {
    const tokenizeCard = jest
      .fn()
      .mockResolvedValue({ token: 'tok_1', brand: 'VISA', last4: '4242' });
    const { store } = setup(tokenizeCard);

    const promise = store.dispatch(submitPaymentDetails(input));
    expect(store.getState().checkout.paymentDetails.status).toBe('submitting');

    await expect(promise).resolves.toBe(true);
    expect(tokenizeCard).toHaveBeenCalledWith(input.card);
    expect(store.getState().checkout).toMatchObject({
      step: 'summary',
      customer: input.customer,
      delivery: input.delivery,
      card: { brand: 'VISA', last4: '4242' },
      cardToken: 'tok_1',
      paymentDetails: { status: 'idle', error: null },
    });
  });

  it('never puts the card number or CVC inside a Redux action', async () => {
    const { store, actions } = setup(
      jest.fn().mockResolvedValue({ token: 'tok_1', brand: 'VISA', last4: '4242' }),
    );

    await store.dispatch(submitPaymentDetails(input));

    const serialized = JSON.stringify(actions);
    expect(serialized).not.toContain('4242424242424242');
    expect(serialized).not.toContain('4242 4242 4242 4242');
    expect(serialized).not.toContain('789');
    expect(serialized).not.toContain('12/29');
  });

  it('keeps the user on the form when tokenization fails', async () => {
    const { store } = setup(
      jest.fn().mockRejectedValue(new ApiError(422, 'INVALID_CARD_DATA', 'rejected')),
    );

    await expect(store.dispatch(submitPaymentDetails(input))).resolves.toBe(false);

    expect(store.getState().checkout).toMatchObject({
      step: 'payment',
      cardToken: null,
      card: null,
      paymentDetails: {
        status: 'failed',
        error: { status: 422, code: 'INVALID_CARD_DATA', message: 'rejected' },
      },
    });
  });

  it('uses the payment provider injected into the store', async () => {
    const tokenizeCard = jest
      .fn()
      .mockResolvedValue({ token: 'tok_2', brand: 'MASTERCARD', last4: '4444' });
    const store = makeStore({ paymentProvider: { tokenizeCard } });

    await store.dispatch(submitPaymentDetails(input));

    expect(store.getState().checkout.card).toEqual({ brand: 'MASTERCARD', last4: '4444' });
  });
});

describe('paymentDetailsCancelled', () => {
  it('goes back to the product keeping what was typed', () => {
    const state = {
      ...initialCheckoutState,
      step: 'payment' as const,
      productId: 'p-1',
      customer: { fullName: 'Ana', email: 'a@b.co', phone: '3001234567' },
      paymentDetails: { status: 'failed' as const, error: null },
    };

    expect(checkoutReducer(state, paymentDetailsCancelled())).toEqual({
      ...state,
      step: 'product',
      paymentDetails: { status: 'idle', error: null },
    });
  });
});

describe('isFinalStatus', () => {
  it.each(['APPROVED', 'DECLINED', 'VOIDED', 'ERROR'] as const)('%s is final', (status) =>
    expect(isFinalStatus(status)).toBe(true),
  );

  it.each(['PENDING', null] as const)('%p is not final', (status) =>
    expect(isFinalStatus(status)).toBe(false),
  );
});
