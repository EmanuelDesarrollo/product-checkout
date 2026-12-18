import { fail, ok } from '../shared/result';
import { aPaymentGatewayStub } from './payment-gateway.stub';

describe('aPaymentGatewayStub', () => {
  it('fails every call by default so each test declares what it needs', async () => {
    const gateway = aPaymentGatewayStub();

    expect(await gateway.getAcceptanceTokens()).toEqual(fail('PAYMENT_PROVIDER_ERROR'));
    expect(await gateway.getTransactionStatus('p-1')).toEqual(fail('PAYMENT_PROVIDER_ERROR'));
  });

  it('uses the overrides given by the test', async () => {
    const gateway = aPaymentGatewayStub({
      getTransactionStatus: jest.fn().mockResolvedValue(ok({ status: 'APPROVED' })),
    });

    expect(await gateway.getTransactionStatus('p-1')).toEqual(ok({ status: 'APPROVED' }));
  });
});
