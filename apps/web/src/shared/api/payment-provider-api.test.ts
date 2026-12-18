import { ApiError } from './http-client';
import {
  createPaymentProviderApi,
  isPaymentProviderConfigured,
  paymentProviderApi,
} from './payment-provider-api';

const CONFIG = { baseUrl: 'https://payment-provider.test/v1', publicKey: 'pub_key' };

const CARD = {
  number: '4242 4242 4242 4242',
  expiry: '07/29',
  cvc: '123',
  holder: '  Pedro   Pérez ',
};

describe('createPaymentProviderApi', () => {
  it('tokenizes with the public key and returns only non-sensitive data', async () => {
    const http = jest.fn().mockResolvedValue({ status: 'CREATED', data: { id: 'tok_1' } });
    const api = createPaymentProviderApi(http, CONFIG);

    await expect(api.tokenizeCard(CARD)).resolves.toEqual({
      token: 'tok_1',
      brand: 'VISA',
      last4: '4242',
    });
    expect(http).toHaveBeenCalledWith('/tokens/cards', {
      method: 'POST',
      headers: { Authorization: 'Bearer pub_key' },
      body: {
        number: '4242424242424242',
        cvc: '123',
        exp_month: '07',
        exp_year: '29',
        card_holder: 'Pedro Pérez',
      },
    });
  });

  it('refuses to send invalid card data', async () => {
    const http = jest.fn();
    const api = createPaymentProviderApi(http, CONFIG);

    await expect(api.tokenizeCard({ ...CARD, expiry: '99/99' })).rejects.toMatchObject({
      code: 'INVALID_CARD_DATA',
    });
    await expect(api.tokenizeCard({ ...CARD, number: '378282246310005' })).rejects.toMatchObject({
      code: 'INVALID_CARD_DATA',
    });
    expect(http).not.toHaveBeenCalled();
  });

  it('reports a 422 from the provider as rejected card data', async () => {
    const http = jest.fn().mockRejectedValue(new ApiError(422, 'HTTP_422', 'unprocessable'));
    const api = createPaymentProviderApi(http, CONFIG);

    await expect(api.tokenizeCard(CARD)).rejects.toEqual(
      new ApiError(422, 'INVALID_CARD_DATA', 'The card data was rejected'),
    );
  });

  it('passes other errors through', async () => {
    const network = new ApiError(0, 'NETWORK_ERROR', 'offline');
    const api = createPaymentProviderApi(jest.fn().mockRejectedValue(network), CONFIG);

    await expect(api.tokenizeCard(CARD)).rejects.toBe(network);
  });

  it.each([{ status: 'ERROR', data: { id: 'tok_1' } }, { status: 'CREATED', data: {} }, null])(
    'rejects the unexpected response %p',
    async (response) => {
      const api = createPaymentProviderApi(jest.fn().mockResolvedValue(response), CONFIG);

      await expect(api.tokenizeCard(CARD)).rejects.toMatchObject({
        code: 'PAYMENT_PROVIDER_ERROR',
      });
    },
  );
});

describe('isPaymentProviderConfigured', () => {
  it('accepts an absolute URL and a public key', () => {
    expect(isPaymentProviderConfigured(CONFIG)).toBe(true);
  });

  it.each([
    { baseUrl: '<payment-provider-sandbox-url>', publicKey: 'pub_key' },
    { baseUrl: '', publicKey: 'pub_key' },
    { baseUrl: '/relative', publicKey: 'pub_key' },
    { baseUrl: 'https://payment-provider.test/v1', publicKey: '<public-key>' },
    { baseUrl: 'https://payment-provider.test/v1', publicKey: '' },
  ])('rejects %p', (config) => expect(isPaymentProviderConfigured(config)).toBe(false));
});

describe('createPaymentProviderApi without configuration', () => {
  it('fails with a clear error and never calls the network', async () => {
    const http = jest.fn();
    const api = createPaymentProviderApi(http, {
      ...CONFIG,
      baseUrl: '<payment-provider-sandbox-url>',
    });

    await expect(api.tokenizeCard(CARD)).rejects.toMatchObject({
      code: 'PAYMENT_PROVIDER_NOT_CONFIGURED',
    });
    expect(http).not.toHaveBeenCalled();
  });
});

describe('paymentProviderApi', () => {
  it('is wired to the configured provider URL and public key', async () => {
    const fetchSpy = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ status: 'CREATED', data: { id: 'tok_1' } }),
    });
    globalThis.fetch = fetchSpy;

    await paymentProviderApi.tokenizeCard(CARD);

    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://payment-provider.test/v1/tokens/cards');
    expect(init.headers.Authorization).toBe('Bearer pub_test');
  });
});
