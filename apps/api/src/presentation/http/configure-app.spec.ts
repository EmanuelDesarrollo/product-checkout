import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from '../../testing/http-test-app';

describe('configureApp (HTTP)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(() => app.close());

  const server = () => app.getHttpServer();

  describe('security headers', () => {
    it('sends the helmet headers', async () => {
      const response = await request(server()).get('/api/v1/health').expect(200);

      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['strict-transport-security']).toContain('max-age=');
      expect(response.headers['x-frame-options']).toBe('SAMEORIGIN');
      expect(response.headers['content-security-policy']).toContain("default-src 'self'");
      expect(response.headers['x-powered-by']).toBeUndefined();
    });
  });

  describe('CORS', () => {
    it('allows the configured origin', async () => {
      const response = await request(server())
        .get('/api/v1/health')
        .set('Origin', 'https://shop.test');

      expect(response.headers['access-control-allow-origin']).toBe('https://shop.test');
    });

    it('does not allow other origins', async () => {
      const response = await request(server())
        .get('/api/v1/health')
        .set('Origin', 'https://evil.test');

      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('accepts the Idempotency-Key header in preflight requests', async () => {
      const response = await request(server())
        .options('/api/v1/transactions')
        .set('Origin', 'https://shop.test')
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'content-type,idempotency-key')
        .expect(204);

      expect(response.headers['access-control-allow-headers']).toContain('Idempotency-Key');
    });
  });

  describe('Swagger', () => {
    it('serves the OpenAPI document with every endpoint', async () => {
      const response = await request(server()).get('/docs-json').expect(200);

      expect(Object.keys(response.body.paths)).toEqual(
        expect.arrayContaining([
          '/api/v1/products',
          '/api/v1/products/{id}',
          '/api/v1/quotes',
          '/api/v1/payment-config',
          '/api/v1/transactions',
          '/api/v1/transactions/{id}',
          '/api/v1/customers/{id}',
          '/api/v1/deliveries/{id}',
        ]),
      );
    });

    it('serves the Swagger UI', async () => {
      const response = await request(server()).get('/docs').expect(200);

      expect(response.text).toContain('swagger-ui');
    });
  });

  describe('error format', () => {
    it('answers unknown routes with the API error format', async () => {
      const response = await request(server()).get('/api/v1/nope').expect(404);

      expect(response.body).toEqual({
        statusCode: 404,
        error: 'NOT_FOUND',
        message: expect.any(String),
      });
    });

    it('answers malformed JSON with 400 in the API error format', async () => {
      const response = await request(server())
        .post('/api/v1/transactions')
        .set('Content-Type', 'application/json')
        .set('Idempotency-Key', '0b7c6f4e-1d2a-4c3b-9e8f-7a6b5c4d3e2f')
        .send('{ not json')
        .expect(400);

      expect(response.body).toMatchObject({ statusCode: 400, error: 'BAD_REQUEST' });
    });
  });
});
