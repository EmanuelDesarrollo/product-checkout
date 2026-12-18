import { checkoutApi, createCheckoutApi } from './checkout-api';
import type { CreateTransactionRequest } from './types';

describe('createCheckoutApi', () => {
  const http = jest.fn().mockResolvedValue({ ok: true });
  const api = createCheckoutApi(http);

  beforeEach(() => http.mockClear());

  it.each([
    ['getProducts', () => api.getProducts(), '/products'],
    ['getProduct', () => api.getProduct('p 1'), '/products/p%201'],
    ['getQuote', () => api.getQuote('p-1', 2), '/quotes?productId=p-1&quantity=2'],
    ['getPaymentConfig', () => api.getPaymentConfig(), '/payment-config'],
    ['getTransaction', () => api.getTransaction('tx-1'), '/transactions/tx-1'],
  ])('%s calls GET %s', async (_, call, path) => {
    await call();

    expect(http).toHaveBeenCalledWith(path);
  });

  it('createTransaction POSTs the body with the Idempotency-Key header', async () => {
    const request = { productId: 'p-1', quantity: 1 } as CreateTransactionRequest;

    await api.createTransaction('key-1', request);

    expect(http).toHaveBeenCalledWith('/transactions', {
      method: 'POST',
      body: request,
      headers: { 'Idempotency-Key': 'key-1' },
    });
  });
});

describe('checkoutApi', () => {
  it('is wired to the configured API base URL', async () => {
    const fetchSpy = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => [] });
    globalThis.fetch = fetchSpy;

    await checkoutApi.getProducts();

    expect(fetchSpy.mock.calls[0][0]).toBe('https://api.test/api/v1/products');
  });
});
