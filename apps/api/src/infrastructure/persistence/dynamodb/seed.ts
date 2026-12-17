import {
  CreateTableCommand,
  type DynamoDBClient,
  ListTablesCommand,
  waitUntilTableExists,
} from '@aws-sdk/client-dynamodb';
import { type DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import type { DatabaseConfig } from '../../config/app-config';
import { isConditionalCheckFailed } from './dynamodb-client';
import type { ProductItem } from './product.mapper';
import { tableDefinitions } from './table-definitions';

type SeedProduct = Omit<ProductItem, 'createdAt' | 'updatedAt'>;

/**
 * Catálogo dummy. Los ids son fijos para que el seed sea repetible.
 * Las imágenes son rutas relativas: el front las sirve desde su propio
 * origen (CloudFront en AWS), así no dependemos de un dominio externo.
 */
export const SEED_PRODUCTS: readonly SeedProduct[] = [
  {
    id: 'a1b2c3d4-0001-4000-8000-000000000001',
    name: 'Audífonos inalámbricos',
    description: 'Audífonos over-ear con cancelación de ruido y 30 horas de batería.',
    priceInCents: 25_000_000,
    stock: 10,
    imageUrl: '/images/headphones.webp',
  },
  {
    id: 'a1b2c3d4-0002-4000-8000-000000000002',
    name: 'Reloj inteligente',
    description: 'Monitorea ritmo cardiaco, sueño y actividad física. Resistente al agua.',
    priceInCents: 45_000_000,
    stock: 5,
    imageUrl: '/images/smartwatch.webp',
  },
  {
    id: 'a1b2c3d4-0003-4000-8000-000000000003',
    name: 'Parlante portátil',
    description: 'Parlante bluetooth con sonido 360° y 12 horas de reproducción.',
    priceInCents: 18_000_000,
    stock: 3,
    imageUrl: '/images/speaker.webp',
  },
];

export interface SeedLogger {
  log(message: string): void;
}

/** Crea solo las tablas que faltan. Pensado para DynamoDB Local: en AWS las crea CDK. */
export const ensureTables = async (
  client: DynamoDBClient,
  config: DatabaseConfig,
  logger: SeedLogger,
): Promise<void> => {
  const { TableNames = [] } = await client.send(new ListTablesCommand({}));
  for (const definition of tableDefinitions(config)) {
    const name = definition.TableName as string;
    if (TableNames.includes(name)) {
      logger.log(`table ${name} already exists`);
      continue;
    }
    await client.send(new CreateTableCommand(definition));
    await waitUntilTableExists({ client, maxWaitTime: 30 }, { TableName: name });
    logger.log(`table ${name} created`);
  }
};

/**
 * Inserta los productos solo si no existen (attribute_not_exists): correr el seed
 * de nuevo no pisa el stock que ya cambió por compras reales.
 */
export const seedProducts = async (
  client: DynamoDBDocumentClient,
  config: DatabaseConfig,
  logger: SeedLogger,
  now: Date = new Date(),
): Promise<void> => {
  for (const product of SEED_PRODUCTS) {
    const item: ProductItem = {
      ...product,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    try {
      await client.send(
        new PutCommand({
          TableName: config.tables.products,
          Item: item,
          ConditionExpression: 'attribute_not_exists(id)',
        }),
      );
      logger.log(`product ${product.name} inserted`);
    } catch (error) {
      if (!isConditionalCheckFailed(error)) throw error;
      logger.log(`product ${product.name} already exists, skipped`);
    }
  }
};
