import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { InMemoryCustomerRepository } from '../../../infrastructure/persistence/in-memory/in-memory-customer.repository';
import { InMemoryDeliveryRepository } from '../../../infrastructure/persistence/in-memory/in-memory-delivery.repository';
import { aCustomer, aPendingDelivery } from '../../../testing/fixtures';
import { createTestApp } from '../../../testing/http-test-app';
import { maskPhone } from '../dto/customer-delivery.response';

describe('CustomersController and DeliveriesController (HTTP)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    app = await createTestApp({
      customers: new InMemoryCustomerRepository([aCustomer()]),
      deliveries: new InMemoryDeliveryRepository([aPendingDelivery()]),
    });
  });

  afterEach(() => app.close());

  describe('GET /api/v1/customers/:id', () => {
    it('returns the customer with masked email and phone', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/customers/customer-1')
        .expect(200);

      expect(response.body).toEqual({
        id: 'customer-1',
        fullName: 'Jane Doe',
        email: 'j***@example.com',
        phone: '******4567',
      });
    });

    it('answers 404 for an unknown customer', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/customers/missing')
        .expect(404);

      expect(response.body.error).toBe('CUSTOMER_NOT_FOUND');
    });
  });

  describe('GET /api/v1/deliveries/:id', () => {
    it('returns the delivery with its address and status', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/deliveries/delivery-1')
        .expect(200);

      expect(response.body).toEqual({
        id: 'delivery-1',
        transactionId: 'transaction-1',
        productId: 'product-1',
        quantity: 1,
        recipientName: 'Jane Doe',
        phone: '******4567',
        addressLine: 'Calle 10 # 20-30',
        city: 'Bogotá',
        region: 'Bogotá D.C.',
        postalCode: '110111',
        status: 'PENDING',
      });
    });

    it('answers 404 for an unknown delivery', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/deliveries/missing')
        .expect(404);

      expect(response.body.error).toBe('DELIVERY_NOT_FOUND');
    });
  });
});

describe('maskPhone', () => {
  it('keeps only the last four digits', () => {
    expect(maskPhone('+573001234567')).toBe('*********4567');
  });

  it('hides short values completely', () => {
    expect(maskPhone('123')).toBe('****');
  });
});
