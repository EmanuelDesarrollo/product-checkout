import type { AcceptanceTokens, PaymentGateway } from '../../domain/ports/payment-gateway';
import { fail, ok } from '../../shared/result';
import { GetPaymentConfigUseCase } from './get-payment-config.use-case';

const tokens: AcceptanceTokens = {
  endUserPolicy: { token: 'policy-token', permalink: 'https://example.com/policy.pdf' },
  personalDataAuth: { token: 'personal-token', permalink: 'https://example.com/personal.pdf' },
};

const gatewayReturning = (result: unknown) =>
  ({ getAcceptanceTokens: jest.fn().mockResolvedValue(result) }) as unknown as PaymentGateway;

describe('GetPaymentConfigUseCase', () => {
  it('returns the acceptance tokens and permalinks', async () => {
    const useCase = new GetPaymentConfigUseCase(gatewayReturning(ok(tokens)));

    expect(await useCase.execute()).toEqual(ok(tokens));
  });

  it('propagates a payment provider failure', async () => {
    const useCase = new GetPaymentConfigUseCase(gatewayReturning(fail('PAYMENT_PROVIDER_ERROR')));

    expect(await useCase.execute()).toEqual(fail('PAYMENT_PROVIDER_ERROR'));
  });
});
