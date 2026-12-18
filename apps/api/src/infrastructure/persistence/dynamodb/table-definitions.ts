import type { CreateTableCommandInput } from '@aws-sdk/client-dynamodb';
import type { DatabaseConfig } from '../../config/app-config';
import { CUSTOMER_EMAIL_INDEX } from './dynamodb-customer.repository';
import { DELIVERY_TRANSACTION_INDEX } from './dynamodb-delivery.repository';

/** Tabla con PK id (string) y, opcionalmente, un GSI por un atributo string con proyección completa. */
const tableWithId = (
  tableName: string,
  index?: { name: string; attribute: string },
): CreateTableCommandInput => ({
  TableName: tableName,
  BillingMode: 'PAY_PER_REQUEST',
  KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }],
  AttributeDefinitions: [
    { AttributeName: 'id', AttributeType: 'S' },
    ...(index ? [{ AttributeName: index.attribute, AttributeType: 'S' as const }] : []),
  ],
  ...(index && {
    GlobalSecondaryIndexes: [
      {
        IndexName: index.name,
        KeySchema: [{ AttributeName: index.attribute, KeyType: 'HASH' }],
        Projection: { ProjectionType: 'ALL' },
      },
    ],
  }),
});

/**
 * Esquema de las 4 tablas para DynamoDB Local. En AWS las crea CDK con el mismo
 * diseño (on-demand, PK id y los mismos GSIs); este archivo es la referencia local.
 */
export const tableDefinitions = ({ tables }: DatabaseConfig): CreateTableCommandInput[] => [
  tableWithId(tables.products),
  tableWithId(tables.customers, { name: CUSTOMER_EMAIL_INDEX, attribute: 'email' }),
  tableWithId(tables.transactions),
  tableWithId(tables.deliveries, { name: DELIVERY_TRANSACTION_INDEX, attribute: 'transactionId' }),
];
