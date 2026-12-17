import {
  ConditionalCheckFailedException,
  CreateTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
  ListTablesCommand,
} from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { parseDatabaseConfig } from '../../config/app-config';
import { FIXED_NOW } from '../../../testing/fixtures';
import { fromProductItem, type ProductItem } from './product.mapper';
import { ensureTables, SEED_PRODUCTS, seedProducts } from './seed';

const config = parseDatabaseConfig({});
const logger = { log: jest.fn() };
const ddb = mockClient(DynamoDBClient);
const doc = mockClient(DynamoDBDocumentClient);
const client = new DynamoDBClient({ region: 'us-east-1' });

beforeEach(() => {
  ddb.reset();
  doc.reset();
  logger.log.mockClear();
});

describe('SEED_PRODUCTS', () => {
  it('are valid domain products', () => {
    for (const product of SEED_PRODUCTS) {
      const item: ProductItem = { ...product, createdAt: '', updatedAt: '' };
      expect(fromProductItem(item).ok).toBe(true);
    }
  });
});

describe('ensureTables', () => {
  it('creates only the missing tables and waits until they exist', async () => {
    ddb.on(ListTablesCommand).resolves({ TableNames: ['products', 'customers'] });
    ddb.on(CreateTableCommand).resolves({});
    ddb.on(DescribeTableCommand).resolves({ Table: { TableStatus: 'ACTIVE' } });

    await ensureTables(client, config, logger);

    const created = ddb
      .commandCalls(CreateTableCommand)
      .map((call) => call.args[0].input.TableName);
    expect(created).toEqual(['transactions', 'deliveries']);
    expect(logger.log).toHaveBeenCalledWith('table products already exists');
    expect(logger.log).toHaveBeenCalledWith('table deliveries created');
  });

  it('creates every table on an empty database', async () => {
    ddb.on(ListTablesCommand).resolves({});
    ddb.on(CreateTableCommand).resolves({});
    ddb.on(DescribeTableCommand).resolves({ Table: { TableStatus: 'ACTIVE' } });

    await ensureTables(client, config, logger);

    expect(ddb.commandCalls(CreateTableCommand)).toHaveLength(4);
  });
});

describe('seedProducts', () => {
  const docClient = DynamoDBDocumentClient.from(client);

  it('inserts each product only if it does not exist yet', async () => {
    doc.on(PutCommand).resolves({});

    await seedProducts(docClient, config, logger, FIXED_NOW);

    const calls = doc.commandCalls(PutCommand);
    expect(calls).toHaveLength(SEED_PRODUCTS.length);
    expect(calls[0].args[0].input).toMatchObject({
      TableName: 'products',
      ConditionExpression: 'attribute_not_exists(id)',
      Item: { ...SEED_PRODUCTS[0], createdAt: FIXED_NOW.toISOString() },
    });
  });

  it('skips products that already exist so their stock is kept', async () => {
    doc
      .on(PutCommand)
      .rejects(new ConditionalCheckFailedException({ message: 'exists', $metadata: {} }));

    await seedProducts(docClient, config, logger, FIXED_NOW);

    expect(logger.log).toHaveBeenCalledWith(
      `product ${SEED_PRODUCTS[0].name} already exists, skipped`,
    );
  });

  it('propagates unexpected errors so the script fails loudly', async () => {
    doc.on(PutCommand).rejects(new Error('network'));

    await expect(seedProducts(docClient, config, logger)).rejects.toThrow('network');
  });
});
