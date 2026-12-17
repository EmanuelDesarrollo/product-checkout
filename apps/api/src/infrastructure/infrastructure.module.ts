import { type DynamicModule, Module } from '@nestjs/common';
import type { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { Clock } from '../domain/ports/clock';
import type { AppConfig } from './config/app-config';
import {
  CLOCK,
  CUSTOMER_REPOSITORY,
  DELIVERY_REPOSITORY,
  ID_GENERATOR,
  PAYMENT_GATEWAY,
  PRODUCT_REPOSITORY,
  TRANSACTION_REPOSITORY,
} from './injection-tokens';
import { HttpPaymentGateway } from './payment-gateway/http-payment-gateway';
import { createDocumentClient } from './persistence/dynamodb/dynamodb-client';
import { DynamoDbCustomerRepository } from './persistence/dynamodb/dynamodb-customer.repository';
import { DynamoDbDeliveryRepository } from './persistence/dynamodb/dynamodb-delivery.repository';
import { DynamoDbProductRepository } from './persistence/dynamodb/dynamodb-product.repository';
import { DynamoDbTransactionRepository } from './persistence/dynamodb/dynamodb-transaction.repository';
import { SystemClock } from './system/system-clock';
import { UuidIdGenerator } from './system/uuid-id-generator';

const DOCUMENT_CLIENT = Symbol('DynamoDBDocumentClient');

const PORT_TOKENS = [
  PRODUCT_REPOSITORY,
  CUSTOMER_REPOSITORY,
  TRANSACTION_REPOSITORY,
  DELIVERY_REPOSITORY,
  PAYMENT_GATEWAY,
  ID_GENERATOR,
  CLOCK,
];

/**
 * Registra los adaptadores reales detrás de cada puerto. Es el único lugar que
 * decide qué implementación usa la app; los tests pueden reemplazar cualquier
 * token con overrideProvider sin tocar casos de uso ni controllers.
 */
@Module({})
export class InfrastructureModule {
  static forRoot(config: AppConfig): DynamicModule {
    const { tables } = config;
    return {
      module: InfrastructureModule,
      global: true,
      providers: [
        {
          provide: DOCUMENT_CLIENT,
          useFactory: () =>
            createDocumentClient({ region: config.awsRegion, endpoint: config.dynamodbEndpoint }),
        },
        { provide: CLOCK, useClass: SystemClock },
        { provide: ID_GENERATOR, useClass: UuidIdGenerator },
        {
          provide: PRODUCT_REPOSITORY,
          useFactory: (client: DynamoDBDocumentClient, clock: Clock) =>
            new DynamoDbProductRepository(client, tables.products, clock),
          inject: [DOCUMENT_CLIENT, CLOCK],
        },
        {
          provide: CUSTOMER_REPOSITORY,
          useFactory: (client: DynamoDBDocumentClient) =>
            new DynamoDbCustomerRepository(client, tables.customers),
          inject: [DOCUMENT_CLIENT],
        },
        {
          provide: TRANSACTION_REPOSITORY,
          useFactory: (client: DynamoDBDocumentClient) =>
            new DynamoDbTransactionRepository(client, tables.transactions),
          inject: [DOCUMENT_CLIENT],
        },
        {
          provide: DELIVERY_REPOSITORY,
          useFactory: (client: DynamoDBDocumentClient) =>
            new DynamoDbDeliveryRepository(client, tables.deliveries),
          inject: [DOCUMENT_CLIENT],
        },
        {
          provide: PAYMENT_GATEWAY,
          useFactory: () => new HttpPaymentGateway(config.paymentProvider),
        },
      ],
      exports: PORT_TOKENS,
    };
  }
}
