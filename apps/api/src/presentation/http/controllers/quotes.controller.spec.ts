import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { InMemoryProductRepository } from '../../../infrastructure/persistence/in-memory/in-memory-product.repository';
import { aProduct } from '../../../testing/fixtures';
import { createTestApp } from '../../../testing/http-test-app';

describe('QuotesController (HTTP)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    app = await createTestApp({
      products: new InMemoryProductRepository([aProduct({ id: 'p-1', stock: 2 })]),
    });
  });

  afterEach(() => app.close());

  const quote = (query: Record<string, string>) =>
    request(app.getHttpServer()).get('/api/v1/quotes').query(query);

  it('returns the amounts calculated by the backend', async () => {
    const response = await quote({ productId: 'p-1', quantity: '2' }).expect(200);

    expect(response.body).toEqual({
      productId: 'p-1',
      quantity: 2,
      productAmountInCents: 50_000_000,
      baseFeeInCents: 300_000,
      deliveryFeeInCents: 1_000_000,
      totalInCents: 51_300_000,
      currency: 'COP',
    });
  });

  it.each([
    ['a missing quantity', { productId: 'p-1' }],
    ['a decimal quantity', { productId: 'p-1', quantity: '1.5' }],
    ['a zero quantity', { productId: 'p-1', quantity: '0' }],
    ['a quantity over the limit', { productId: 'p-1', quantity: '11' }],
    ['a missing product id', { quantity: '1' }],
    ['an unknown query param', { productId: 'p-1', quantity: '1', amount: '1' }],
  ])('answers 400 for %s', async (_, query) => {
    const response = await quote(query).expect(400);

    expect(response.body).toMatchObject({ statusCode: 400, error: 'VALIDATION_ERROR' });
    expect(response.body.message).toEqual(expect.any(String));
  });

  it('answers 404 for an unknown product', async () => {
    const response = await quote({ productId: 'missing', quantity: '1' }).expect(404);

    expect(response.body.error).toBe('PRODUCT_NOT_FOUND');
  });

  it('answers 409 when there is not enough stock', async () => {
    const response = await quote({ productId: 'p-1', quantity: '3' }).expect(409);

    expect(response.body.error).toBe('OUT_OF_STOCK');
  });
});
