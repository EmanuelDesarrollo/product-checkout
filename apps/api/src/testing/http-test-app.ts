import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../app.module';
import type { CustomerRepository } from '../domain/ports/customer-repository';
import type { DeliveryRepository } from '../domain/ports/delivery-repository';
import type { PaymentGateway } from '../domain/ports/payment-gateway';
import type { ProductRepository } from '../domain/ports/product-repository';
import type { TransactionRepository } from '../domain/ports/transaction-repository';
import { parseConfig } from '../infrastructure/config/app-config';
import {
  CLOCK,
  CUSTOMER_REPOSITORY,
  DELIVERY_REPOSITORY,
  ID_GENERATOR,
  PAYMENT_GATEWAY,
  PRODUCT_REPOSITORY,
  TRANSACTION_REPOSITORY,
} from '../infrastructure/injection-tokens';
import { InMemoryCustomerRepository } from '../infrastructure/persistence/in-memory/in-memory-customer.repository';
import { InMemoryDeliveryRepository } from '../infrastructure/persistence/in-memory/in-memory-delivery.repository';
import { InMemoryProductRepository } from '../infrastructure/persistence/in-memory/in-memory-product.repository';
import { InMemoryTransactionRepository } from '../infrastructure/persistence/in-memory/in-memory-transaction.repository';
import { FixedClock } from './fixed-clock';
import { SequentialIdGenerator } from './sequential-id-generator';
import { configureApp } from '../presentation/http/configure-app';
import { aPaymentGatewayStub } from './payment-gateway.stub';
import { unwrap } from './unwrap';

/** Config válida para tests: valores ficticios, tarifas de 3.000 y 10.000 COP por defecto. */
export const testConfig = unwrap(
  parseConfig({
    NODE_ENV: 'test',
    CORS_ALLOWED_ORIGINS: 'https://shop.test',
    PAYMENT_PROVIDER_BASE_URL: 'https://payment-provider.test/v1',
    PAYMENT_PROVIDER_PUBLIC_KEY: 'pub_test',
    PAYMENT_PROVIDER_PRIVATE_KEY: 'prv_test',
    PAYMENT_PROVIDER_INTEGRITY_SECRET: 'integrity_test',
  }),
);

export interface TestAppPorts {
  products?: ProductRepository;
  customers?: CustomerRepository;
  transactions?: TransactionRepository;
  deliveries?: DeliveryRepository;
  paymentGateway?: PaymentGateway;
}

/**
 * Levanta la app completa (wiring real, ValidationPipe, prefijo) reemplazando los
 * adaptadores externos por dobles en memoria: se prueba HTTP sin DynamoDB ni red.
 */
export const createTestApp = async (ports: TestAppPorts = {}): Promise<INestApplication> => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(testConfig)] })
    .overrideProvider(PRODUCT_REPOSITORY)
    .useValue(ports.products ?? new InMemoryProductRepository())
    .overrideProvider(CUSTOMER_REPOSITORY)
    .useValue(ports.customers ?? new InMemoryCustomerRepository())
    .overrideProvider(TRANSACTION_REPOSITORY)
    .useValue(ports.transactions ?? new InMemoryTransactionRepository())
    .overrideProvider(DELIVERY_REPOSITORY)
    .useValue(ports.deliveries ?? new InMemoryDeliveryRepository())
    .overrideProvider(PAYMENT_GATEWAY)
    .useValue(ports.paymentGateway ?? aPaymentGatewayStub())
    .overrideProvider(ID_GENERATOR)
    .useValue(new SequentialIdGenerator())
    .overrideProvider(CLOCK)
    .useValue(new FixedClock())
    .compile();

  return configureApp(moduleRef.createNestApplication(), testConfig).init();
};
