import { makeStore } from '../../app/store';
import type { CheckoutApi } from '../../shared/api/checkout-api';
import { ApiError } from '../../shared/api/http-client';
import type { PaymentConfig, Quote, Transaction } from '../../shared/api/types';
import { checkoutStarted, paymentDetailsSubmitted } from './checkout.slice';
import {
  fetchPaymentConfig,
  fetchQuote,
  fetchTransaction,
  pay,
  payTransaction,
} from './checkout.thunks';

const QUOTE: Quote = {
  productId: 'p-1',
  quantity: 2,
  productAmountInCents: 50_000_000,
  baseFeeInCents: 300_000,
  deliveryFeeInCents: 1_000_000,
  totalInCents: 51_300_000,
  currency: 'COP',
};

const CONFIG: PaymentConfig = {
  endUserPolicy: { acceptanceToken: 'acc_end_user', permalink: 'https://terms.test/user.pdf' },
  personalDataAuth: { acceptanceToken: 'acc_personal', permalink: 'https://terms.test/data.pdf' },
};

const TRANSACTION = { id: 'tx-1', status: 'PENDING' } as Transaction;

const CUSTOMER = { fullName: 'Pedro Pérez', email: 'pedro@example.com', phone: '3001234567' };
const DELIVERY = { addressLine: 'Calle 1 # 2-3', city: 'Bogotá', region: 'Cundinamarca' };

/** Store con un checkout en el paso de resumen (tarjeta ya tokenizada). */
const setup = (api: Partial<CheckoutApi>, { withToken = true } = {}) => {
  const store = makeStore({ api: api as CheckoutApi });
  store.dispatch(checkoutStarted({ productId: 'p-1', quantity: 2 }));
  if (withToken) {
    store.dispatch(
      paymentDetailsSubmitted({
        customer: CUSTOMER,
        delivery: DELIVERY,
        card: { brand: 'VISA', last4: '4242' },
        cardToken: 'tok_1',
      }),
    );
  }
  return store;
};

describe('fetchQuote', () => {
  it('asks the backend for the amounts of the selected product and quantity', async () => {
    const getQuote = jest.fn().mockResolvedValue(QUOTE);
    const store = setup({ getQuote });

    const pending = store.dispatch(fetchQuote());
    expect(store.getState().checkout.summary.quoteStatus).toBe('loading');
    await pending;

    expect(getQuote).toHaveBeenCalledWith('p-1', 2);
    expect(store.getState().checkout.summary).toMatchObject({
      quote: QUOTE,
      quoteStatus: 'succeeded',
    });
  });

  it('stores the error when the quote fails', async () => {
    const store = setup({
      getQuote: jest.fn().mockRejectedValue(new ApiError(409, 'OUT_OF_STOCK', 'no stock')),
    });

    await store.dispatch(fetchQuote());

    expect(store.getState().checkout.summary).toMatchObject({
      quoteStatus: 'failed',
      quoteError: { code: 'OUT_OF_STOCK' },
    });
  });

  it('fails without a selected product', async () => {
    const getQuote = jest.fn();
    const store = makeStore({ api: { getQuote } as unknown as CheckoutApi });

    await store.dispatch(fetchQuote());

    expect(getQuote).not.toHaveBeenCalled();
    expect(store.getState().checkout.summary.quoteError?.code).toBe('PRODUCT_NOT_FOUND');
  });
});

describe('fetchPaymentConfig', () => {
  it('stores the acceptance tokens and terms links', async () => {
    const store = setup({ getPaymentConfig: jest.fn().mockResolvedValue(CONFIG) });

    const pending = store.dispatch(fetchPaymentConfig());
    expect(store.getState().checkout.summary.paymentConfigStatus).toBe('loading');
    await pending;

    expect(store.getState().checkout.summary).toMatchObject({
      paymentConfig: CONFIG,
      paymentConfigStatus: 'succeeded',
    });
  });

  it('stores the error when the provider is down', async () => {
    const store = setup({
      getPaymentConfig: jest
        .fn()
        .mockRejectedValue(new ApiError(502, 'PAYMENT_PROVIDER_ERROR', 'down')),
    });

    await store.dispatch(fetchPaymentConfig());

    expect(store.getState().checkout.summary).toMatchObject({
      paymentConfigStatus: 'failed',
      paymentConfigError: { code: 'PAYMENT_PROVIDER_ERROR' },
    });
  });
});

describe('pay', () => {
  const ready = async (createTransaction: jest.Mock, options?: { withToken?: boolean }) => {
    const store = setup(
      { getPaymentConfig: jest.fn().mockResolvedValue(CONFIG), createTransaction },
      options,
    );
    await store.dispatch(fetchPaymentConfig());
    return store;
  };

  it('creates the transaction without sending any amount and moves to the status', async () => {
    const createTransaction = jest.fn().mockResolvedValue(TRANSACTION);
    const store = await ready(createTransaction);

    await store.dispatch(pay());

    const [key, request] = createTransaction.mock.calls[0];
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(request).toEqual({
      productId: 'p-1',
      quantity: 2,
      customer: CUSTOMER,
      delivery: DELIVERY,
      payment: {
        cardToken: 'tok_1',
        installments: 1,
        acceptanceToken: 'acc_end_user',
        acceptPersonalAuth: 'acc_personal',
      },
    });
    expect(JSON.stringify(request)).not.toMatch(/InCents/);
    expect(store.getState().checkout).toMatchObject({
      step: 'status',
      idempotencyKey: key,
      transactionId: 'tx-1',
      transactionStatus: 'PENDING',
      cardToken: null,
      summary: { payStatus: 'succeeded' },
    });
  });

  it('reuses the same Idempotency-Key when retrying after a failure', async () => {
    const createTransaction = jest
      .fn()
      .mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'offline'))
      .mockResolvedValueOnce(TRANSACTION);
    const store = await ready(createTransaction);

    await store.dispatch(pay());
    expect(store.getState().checkout.summary).toMatchObject({
      payStatus: 'failed',
      payError: { code: 'NETWORK_ERROR' },
    });
    await store.dispatch(pay());

    const [firstKey] = createTransaction.mock.calls[0];
    const [secondKey] = createTransaction.mock.calls[1];
    expect(secondKey).toBe(firstKey);
  });

  it('saves the key before the request goes out', async () => {
    let keyWhileSending: string | null = null;
    const store = await ready(
      jest.fn(async () => {
        keyWhileSending = store.getState().checkout.idempotencyKey;
        return TRANSACTION;
      }),
    );

    await store.dispatch(payTransaction('key-123'));

    expect(keyWhileSending).toBe('key-123');
  });

  it('sends the user back to the card form when the token is gone', async () => {
    const createTransaction = jest.fn();
    const store = await ready(createTransaction, { withToken: false });

    await store.dispatch(pay());

    expect(createTransaction).not.toHaveBeenCalled();
    expect(store.getState().checkout).toMatchObject({
      step: 'payment',
      summary: { payStatus: 'failed', payError: { code: 'CARD_TOKEN_MISSING' } },
    });
  });

  it('refuses to pay without the acceptance tokens', async () => {
    const createTransaction = jest.fn();
    const store = setup({ createTransaction });

    await store.dispatch(pay());

    expect(createTransaction).not.toHaveBeenCalled();
    expect(store.getState().checkout.summary.payError?.code).toBe('CHECKOUT_INCOMPLETE');
    expect(store.getState().checkout.step).toBe('summary');
  });

  it('keeps the summary open when the backend rejects the purchase', async () => {
    const store = await ready(
      jest.fn().mockRejectedValue(new ApiError(409, 'OUT_OF_STOCK', 'no stock')),
    );

    await store.dispatch(pay());

    expect(store.getState().checkout).toMatchObject({
      step: 'summary',
      cardToken: 'tok_1',
      summary: { payStatus: 'failed', payError: { status: 409, code: 'OUT_OF_STOCK' } },
    });
  });
});

describe('fetchTransaction', () => {
  it('asks the API for the checkout transaction and stores its status', async () => {
    const approved = { ...TRANSACTION, status: 'APPROVED' } as Transaction;
    const getTransaction = jest.fn().mockResolvedValue(approved);
    const store = setup({ getTransaction });
    store.dispatch(payTransaction.fulfilled(TRANSACTION, 'req-1', 'key-1'));

    await store.dispatch(fetchTransaction());

    expect(getTransaction).toHaveBeenCalledWith('tx-1');
    expect(store.getState().checkout).toMatchObject({
      transactionStatus: 'APPROVED',
      statusCheck: { transaction: approved, requestStatus: 'succeeded', error: null },
    });
  });

  it('fails without a transaction in the checkout', async () => {
    const getTransaction = jest.fn();
    const store = setup({ getTransaction });

    const result = await store.dispatch(fetchTransaction());

    expect(result.payload).toMatchObject({ code: 'TRANSACTION_NOT_FOUND' });
    expect(getTransaction).not.toHaveBeenCalled();
    expect(store.getState().checkout.statusCheck).toMatchObject({
      requestStatus: 'failed',
      error: { code: 'TRANSACTION_NOT_FOUND' },
    });
  });

  it('keeps the last known status when the API fails', async () => {
    const store = setup({
      getTransaction: jest.fn().mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'offline')),
    });
    store.dispatch(payTransaction.fulfilled(TRANSACTION, 'req-1', 'key-1'));

    await store.dispatch(fetchTransaction());

    expect(store.getState().checkout.transactionStatus).toBe('PENDING');
    expect(store.getState().checkout.statusCheck.error).toMatchObject({ code: 'NETWORK_ERROR' });
  });
});
