import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { InMemoryProductRepository } from '../../../infrastructure/persistence/in-memory/in-memory-product.repository';
import { InMemoryTransactionRepository } from '../../../infrastructure/persistence/in-memory/in-memory-transaction.repository';
import { ok } from '../../../shared/result';
import { aPendingTransaction, aProduct } from '../../../testing/fixtures';
import { createTestApp } from '../../../testing/http-test-app';
import { aPaymentGatewayStub } from '../../../testing/payment-gateway.stub';
import { unwrap } from '../../../testing/unwrap';

const KEY = '0b7c6f4e-1d2a-4c3b-9e8f-7a6b5c4d3e2f';

const validBody = () => ({
  productId: 'product-1',
  quantity: 1,
  customer: { fullName: 'Jane Doe', email: 'jane@example.com', phone: '3001234567' },
  delivery: { addressLine: 'Calle 10 # 20-30', city: 'Bogotá', region: 'Cundinamarca' },
  payment: {
    cardToken: 'tok_test_card',
    installments: 1,
    acceptanceToken: 'policy-token',
    acceptPersonalAuth: 'personal-token',
  },
});

describe('TransactionsController (HTTP)', () => {
  let app: INestApplication;
  let products: InMemoryProductRepository;
  let gateway: ReturnType<typeof aPaymentGatewayStub>;

  beforeEach(async () => {
    products = new InMemoryProductRepository([aProduct({ id: 'product-1', stock: 5 })]);
    gateway = aPaymentGatewayStub({
      createCardTransaction: jest
        .fn()
        .mockResolvedValue(ok({ status: 'PENDING', providerTransactionId: 'prov-1' })),
      getTransactionStatus: jest
        .fn()
        .mockResolvedValue(ok({ status: 'APPROVED', providerTransactionId: 'prov-1' })),
    });
    app = await createTestApp({ products, paymentGateway: gateway });
  });

  afterEach(() => app.close());

  /** key: null envía la petición sin el header Idempotency-Key. */
  const post = (body: object, key: string | null = KEY) => {
    const req = request(app.getHttpServer()).post('/api/v1/transactions');
    return (key === null ? req : req.set('Idempotency-Key', key)).send(body);
  };

  describe('POST /api/v1/transactions', () => {
    it('creates a PENDING transaction with backend amounts and answers 201', async () => {
      const response = await post(validBody()).expect(201);

      expect(response.body).toMatchObject({
        id: KEY,
        status: 'PENDING',
        productId: 'product-1',
        quantity: 1,
        productAmountInCents: 25_000_000,
        baseFeeInCents: 300_000,
        deliveryFeeInCents: 1_000_000,
        totalInCents: 26_300_000,
        currency: 'COP',
      });
      expect(unwrap(await products.findById('product-1')).stock).toBe(4);
    });

    it('returns the delivery id so the front can fetch the delivery', async () => {
      const created = await post(validBody()).expect(201);

      const delivery = await request(app.getHttpServer())
        .get(`/api/v1/deliveries/${created.body.deliveryId}`)
        .expect(200);

      expect(created.body.deliveryId).toBe(KEY);
      expect(delivery.body).toMatchObject({ transactionId: KEY, status: 'PENDING' });
    });

    it('answers 200 with the same transaction on a retry and does not charge twice', async () => {
      await post(validBody()).expect(201);

      const retry = await post(validBody()).expect(200);

      expect(retry.body.id).toBe(KEY);
      expect(gateway.createCardTransaction).toHaveBeenCalledTimes(1);
      expect(unwrap(await products.findById('product-1')).stock).toBe(4);
    });

    it.each([
      ['missing', null],
      ['not a UUID', 'abc'],
      ['a UUID that is not v4', '0b7c6f4e-1d2a-1c3b-9e8f-7a6b5c4d3e2f'],
    ])('answers 400 when the Idempotency-Key is %s', async (_, key) => {
      const response = await post(validBody(), key).expect(400);

      expect(response.body.error).toBe('INVALID_IDEMPOTENCY_KEY');
    });

    it.each([
      ['an amount sent by the client', { ...validBody(), totalInCents: 1 }],
      [
        'card data sent to the backend',
        { ...validBody(), payment: { ...validBody().payment, number: '4242424242424242' } },
      ],
      [
        'an invalid email',
        { ...validBody(), customer: { ...validBody().customer, email: 'nope' } },
      ],
      ['a missing delivery', { ...validBody(), delivery: undefined }],
      [
        'too many installments',
        { ...validBody(), payment: { ...validBody().payment, installments: 37 } },
      ],
    ])('answers 400 VALIDATION_ERROR for %s', async (_, body) => {
      const response = await post(body).expect(400);

      expect(response.body.error).toBe('VALIDATION_ERROR');
    });

    it('answers 400 with the domain code when a business rule fails', async () => {
      const body = { ...validBody(), customer: { ...validBody().customer, phone: 'abc' } };

      const response = await post(body).expect(400);

      expect(response.body.error).toBe('INVALID_PHONE');
    });

    it('answers 409 when there is not enough stock', async () => {
      const response = await post({ ...validBody(), quantity: 6 }).expect(409);

      expect(response.body.error).toBe('OUT_OF_STOCK');
    });

    it('answers 404 for an unknown product', async () => {
      const response = await post({ ...validBody(), productId: 'missing' }).expect(404);

      expect(response.body.error).toBe('PRODUCT_NOT_FOUND');
    });
  });

  describe('GET /api/v1/transactions/:id', () => {
    it('syncs a PENDING transaction with the provider', async () => {
      await post(validBody()).expect(201);

      const response = await request(app.getHttpServer())
        .get(`/api/v1/transactions/${KEY}`)
        .expect(200);

      expect(response.body).toMatchObject({ id: KEY, status: 'APPROVED' });
    });

    it('answers 404 for an unknown transaction', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/transactions/missing')
        .expect(404);

      expect(response.body.error).toBe('TRANSACTION_NOT_FOUND');
    });

    it('returns a final transaction without calling the provider', async () => {
      await app.close();
      const declined = unwrap(
        aPendingTransaction({ id: 'tx-final' }).resolve(
          { status: 'DECLINED', message: 'Rechazada' },
          new Date(),
        ),
      );
      app = await createTestApp({
        transactions: new InMemoryTransactionRepository([declined]),
        paymentGateway: gateway,
      });

      const response = await request(app.getHttpServer())
        .get('/api/v1/transactions/tx-final')
        .expect(200);

      expect(response.body).toMatchObject({ status: 'DECLINED', statusMessage: 'Rechazada' });
      expect(gateway.getTransactionStatus).not.toHaveBeenCalled();
    });
  });
});
