import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../app.module';
import type { PaymentGateway } from '../domain/ports/payment-gateway';
import type { ProductRepository } from '../domain/ports/product-repository';
import { parseConfig } from '../infrastructure/config/app-config';
import { PAYMENT_GATEWAY, PRODUCT_REPOSITORY } from '../infrastructure/injection-tokens';
import { InMemoryProductRepository } from '../infrastructure/persistence/in-memory/in-memory-product.repository';
import { configureApp } from '../presentation/http/configure-app';
import { aPaymentGatewayStub } from './payment-gateway.stub';
import { unwrap } from './unwrap';

/** Config válida para tests: valores ficticios, tarifas de 3.000 y 10.000 COP por defecto. */
export const testConfig = unwrap(
  parseConfig({
    NODE_ENV: 'test',
    PAYMENT_PROVIDER_BASE_URL: 'https://payment-provider.test/v1',
    PAYMENT_PROVIDER_PUBLIC_KEY: 'pub_test',
    PAYMENT_PROVIDER_PRIVATE_KEY: 'prv_test',
    PAYMENT_PROVIDER_INTEGRITY_SECRET: 'integrity_test',
  }),
);

export interface TestAppPorts {
  products?: ProductRepository;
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
    .overrideProvider(PAYMENT_GATEWAY)
    .useValue(ports.paymentGateway ?? aPaymentGatewayStub())
    .compile();

  return configureApp(moduleRef.createNestApplication()).init();
};
