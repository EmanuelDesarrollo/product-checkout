import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { ProductRepository } from '../../../domain/ports/product-repository';
import { InMemoryProductRepository } from '../../../infrastructure/persistence/in-memory/in-memory-product.repository';
import { aProduct } from '../../../testing/fixtures';
import { createTestApp } from '../../../testing/http-test-app';
import { fail } from '../../../shared/result';

describe('ProductsController (HTTP)', () => {
  let app: INestApplication;

  afterEach(() => app.close());

  describe('GET /api/v1/products', () => {
    it('lists every product, including sold out ones', async () => {
      app = await createTestApp({
        products: new InMemoryProductRepository([
          aProduct({ id: 'p-1' }),
          aProduct({ id: 'p-2', stock: 0 }),
        ]),
      });

      const response = await request(app.getHttpServer()).get('/api/v1/products').expect(200);

      expect(response.body).toEqual([
        {
          id: 'p-1',
          name: 'Wireless Headphones',
          description: 'Noise cancelling headphones',
          priceInCents: 25_000_000,
          currency: 'COP',
          stock: 5,
          imageUrl: 'https://cdn.example.com/headphones.webp',
        },
        expect.objectContaining({ id: 'p-2', stock: 0 }),
      ]);
    });

    it('answers 500 without internal details when persistence fails', async () => {
      const broken = {
        findAll: async () => fail('PERSISTENCE_ERROR' as const),
      } as unknown as ProductRepository;
      app = await createTestApp({ products: broken });

      const response = await request(app.getHttpServer()).get('/api/v1/products').expect(500);

      expect(response.body).toEqual({
        statusCode: 500,
        error: 'PERSISTENCE_ERROR',
        message: 'Unexpected error, try again later',
      });
    });
  });

  describe('GET /api/v1/products/:id', () => {
    it('returns the product', async () => {
      app = await createTestApp({
        products: new InMemoryProductRepository([aProduct({ id: 'p-1' })]),
      });

      const response = await request(app.getHttpServer()).get('/api/v1/products/p-1').expect(200);

      expect(response.body).toMatchObject({ id: 'p-1', stock: 5 });
    });

    it('answers 404 when the product does not exist', async () => {
      app = await createTestApp();

      const response = await request(app.getHttpServer())
        .get('/api/v1/products/missing')
        .expect(404);

      expect(response.body.error).toBe('PRODUCT_NOT_FOUND');
    });
  });
});
