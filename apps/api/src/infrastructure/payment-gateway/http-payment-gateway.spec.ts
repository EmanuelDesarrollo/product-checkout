import type { CardChargeRequest } from '../../domain/ports/payment-gateway';
import { Email } from '../../domain/value-objects/email';
import { money } from '../../testing/fixtures';
import { unwrap, unwrapError } from '../../testing/unwrap';
import { HttpPaymentGateway } from './http-payment-gateway';
import { integritySignature } from './integrity-signature';

const config = {
  baseUrl: 'https://payment-provider.test/v1/',
  publicKey: 'pub_test_key',
  privateKey: 'prv_test_key',
  integritySecret: 'test_integrity_secret',
};

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const setup = (response: Response | Error) => {
  const fetchFn = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
  if (response instanceof Error) fetchFn.mockRejectedValue(response);
  else fetchFn.mockResolvedValue(response);
  return { fetchFn, gateway: new HttpPaymentGateway(config, fetchFn as unknown as typeof fetch) };
};

const merchantBody = {
  data: {
    presigned_acceptance: {
      acceptance_token: 'policy-token',
      permalink: 'https://terms.test/policy.pdf',
    },
    presigned_personal_data_auth: {
      acceptance_token: 'personal-token',
      permalink: 'https://terms.test/personal.pdf',
    },
  },
};

const chargeRequest = (): CardChargeRequest => ({
  reference: 'tx-1',
  amount: money(3_000_000),
  customerEmail: unwrap(Email.create('buyer@example.com')),
  cardToken: 'tok_test_card',
  installments: 1,
  acceptanceToken: 'policy-token',
  personalAuthToken: 'personal-token',
});

describe('HttpPaymentGateway', () => {
  describe('getAcceptanceTokens', () => {
    it('reads both acceptance tokens and permalinks from the merchant endpoint', async () => {
      const { gateway, fetchFn } = setup(jsonResponse(merchantBody));

      const tokens = unwrap(await gateway.getAcceptanceTokens());

      expect(tokens).toEqual({
        endUserPolicy: { token: 'policy-token', permalink: 'https://terms.test/policy.pdf' },
        personalDataAuth: { token: 'personal-token', permalink: 'https://terms.test/personal.pdf' },
      });
      expect(fetchFn.mock.calls[0][0]).toBe(
        'https://payment-provider.test/v1/merchants/pub_test_key',
      );
    });

    it('fails when the response lacks a token', async () => {
      const body = { data: { ...merchantBody.data, presigned_personal_data_auth: {} } };
      const { gateway } = setup(jsonResponse(body));

      expect(unwrapError(await gateway.getAcceptanceTokens())).toBe('PAYMENT_PROVIDER_ERROR');
    });

    it('fails when the response has no data', async () => {
      const { gateway } = setup(jsonResponse({ meta: {} }));

      expect(unwrapError(await gateway.getAcceptanceTokens())).toBe('PAYMENT_PROVIDER_ERROR');
    });
  });

  describe('createCardTransaction', () => {
    it('sends a signed charge with the private key and maps the result', async () => {
      const { gateway, fetchFn } = setup(
        jsonResponse({ data: { id: 'prov-1', status: 'PENDING' } }, 201),
      );

      const result = unwrap(await gateway.createCardTransaction(chargeRequest()));

      expect(result).toEqual({
        providerTransactionId: 'prov-1',
        status: 'PENDING',
        message: undefined,
      });
      const [url, init] = fetchFn.mock.calls[0];
      expect(url).toBe('https://payment-provider.test/v1/transactions');
      expect(init?.method).toBe('POST');
      expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer prv_test_key');
      expect(JSON.parse(init?.body as string)).toEqual({
        acceptance_token: 'policy-token',
        accept_personal_auth: 'personal-token',
        amount_in_cents: 3_000_000,
        currency: 'COP',
        signature: integritySignature({
          reference: 'tx-1',
          amountInCents: 3_000_000,
          currency: 'COP',
          integritySecret: 'test_integrity_secret',
        }),
        customer_email: 'buyer@example.com',
        reference: 'tx-1',
        payment_method: { type: 'CARD', token: 'tok_test_card', installments: 1 },
      });
    });

    it('keeps the provider status message when present', async () => {
      const { gateway } = setup(
        jsonResponse({
          data: { id: 'prov-1', status: 'DECLINED', status_message: 'Fondos insuficientes' },
        }),
      );

      const result = unwrap(await gateway.createCardTransaction(chargeRequest()));

      expect(result).toMatchObject({ status: 'DECLINED', message: 'Fondos insuficientes' });
    });

    it('fails when the provider rejects the request', async () => {
      const { gateway } = setup(jsonResponse({ error: { type: 'INPUT_VALIDATION_ERROR' } }, 422));

      expect(unwrapError(await gateway.createCardTransaction(chargeRequest()))).toBe(
        'PAYMENT_PROVIDER_ERROR',
      );
    });

    it('fails when the response has no transaction id', async () => {
      const { gateway } = setup(jsonResponse({ data: { status: 'PENDING' } }));

      expect(unwrapError(await gateway.createCardTransaction(chargeRequest()))).toBe(
        'PAYMENT_PROVIDER_ERROR',
      );
    });
  });

  describe('getTransactionStatus', () => {
    it('maps the provider status of the transaction', async () => {
      const { gateway, fetchFn } = setup(
        jsonResponse({ data: { id: 'prov-1', status: 'APPROVED' } }),
      );

      const outcome = unwrap(await gateway.getTransactionStatus('prov-1'));

      expect(outcome).toEqual({
        providerTransactionId: 'prov-1',
        status: 'APPROVED',
        message: undefined,
      });
      expect(fetchFn.mock.calls[0][0]).toBe('https://payment-provider.test/v1/transactions/prov-1');
    });

    it('treats a null status message as no message', async () => {
      const { gateway } = setup(
        jsonResponse({ data: { id: 'prov-1', status: 'PENDING', status_message: null } }),
      );

      const outcome = unwrap(await gateway.getTransactionStatus('prov-1'));

      expect(outcome.message).toBeUndefined();
    });

    it('fails on a not found response', async () => {
      const { gateway } = setup(jsonResponse({ error: { type: 'NOT_FOUND_ERROR' } }, 404));

      expect(unwrapError(await gateway.getTransactionStatus('missing'))).toBe(
        'PAYMENT_PROVIDER_ERROR',
      );
    });

    it('fails when the response body is malformed', async () => {
      const { gateway } = setup(jsonResponse(['not', 'an', 'object']));

      expect(unwrapError(await gateway.getTransactionStatus('prov-1'))).toBe(
        'PAYMENT_PROVIDER_ERROR',
      );
    });

    it('fails instead of throwing when the network is down', async () => {
      const { gateway } = setup(new TypeError('fetch failed'));

      expect(unwrapError(await gateway.getTransactionStatus('prov-1'))).toBe(
        'PAYMENT_PROVIDER_ERROR',
      );
    });

    it('fails when the body is not valid JSON', async () => {
      const { gateway } = setup(new Response('<html>oops</html>', { status: 200 }));

      expect(unwrapError(await gateway.getTransactionStatus('prov-1'))).toBe(
        'PAYMENT_PROVIDER_ERROR',
      );
    });
  });
});
