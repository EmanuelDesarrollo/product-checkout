import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ok } from '../../../shared/result';
import { createTestApp } from '../../../testing/http-test-app';
import { aPaymentGatewayStub } from '../../../testing/payment-gateway.stub';

describe('PaymentConfigController (HTTP)', () => {
  let app: INestApplication;

  afterEach(() => app.close());

  it('returns both acceptance documents', async () => {
    const gateway = aPaymentGatewayStub({
      getAcceptanceTokens: jest.fn().mockResolvedValue(
        ok({
          endUserPolicy: { token: 'policy-token', permalink: 'https://terms.test/policy.pdf' },
          personalDataAuth: { token: 'personal-token', permalink: 'https://terms.test/data.pdf' },
        }),
      ),
    });
    app = await createTestApp({ paymentGateway: gateway });

    const response = await request(app.getHttpServer()).get('/api/v1/payment-config').expect(200);

    expect(response.body).toEqual({
      endUserPolicy: {
        acceptanceToken: 'policy-token',
        permalink: 'https://terms.test/policy.pdf',
      },
      personalDataAuth: {
        acceptanceToken: 'personal-token',
        permalink: 'https://terms.test/data.pdf',
      },
    });
  });

  it('answers 502 when the payment provider fails', async () => {
    // El stub falla por defecto con PAYMENT_PROVIDER_ERROR.
    app = await createTestApp();

    const response = await request(app.getHttpServer()).get('/api/v1/payment-config').expect(502);

    expect(response.body.error).toBe('PAYMENT_PROVIDER_ERROR');
  });
});
