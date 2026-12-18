import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { parseDatabaseConfig } from '../infrastructure/config/app-config';
import { createDynamoDbClient } from '../infrastructure/persistence/dynamodb/dynamodb-client';
import { ensureTables, seedProducts } from '../infrastructure/persistence/dynamodb/seed';

/**
 * Punto de entrada del seed (yarn workspace api seed). Solo hace el wiring:
 * la lógica vive en infrastructure/persistence/dynamodb/seed.ts y está testeada.
 * - Local (DYNAMODB_ENDPOINT definido): crea las tablas que falten y luego inserta.
 * - AWS: las tablas ya existen (CDK); solo inserta los productos.
 */
const main = async (): Promise<void> => {
  try {
    // yarn workspace ejecuta el script desde apps/api; el .env vive en la raíz.
    process.loadEnvFile('../../.env');
  } catch {
    // Sin .env se usan las variables del entorno (p. ej. al sembrar en AWS).
  }

  const config = parseDatabaseConfig(process.env);
  const client = createDynamoDbClient({
    region: config.awsRegion,
    endpoint: config.dynamodbEndpoint,
  });

  if (config.dynamodbEndpoint) await ensureTables(client, config, console);
  await seedProducts(DynamoDBDocumentClient.from(client), config, console);
};

main().catch((error: unknown) => {
  console.error('seed failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
