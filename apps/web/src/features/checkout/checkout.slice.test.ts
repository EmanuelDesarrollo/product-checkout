import {
  checkoutReducer,
  checkoutReset,
  checkoutStarted,
  initialCheckoutState,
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
