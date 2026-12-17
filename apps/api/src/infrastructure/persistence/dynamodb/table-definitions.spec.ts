import { parseDatabaseConfig } from '../../config/app-config';
import { tableDefinitions } from './table-definitions';

describe('tableDefinitions', () => {
  const definitions = tableDefinitions(parseDatabaseConfig({ PRODUCTS_TABLE: 'prod-products' }));
  const byName = (name: string) => definitions.find((table) => table.TableName === name);

  it('defines the four on-demand tables keyed by id', () => {
    expect(definitions.map((table) => table.TableName)).toEqual([
      'prod-products',
      'customers',
      'transactions',
      'deliveries',
    ]);
    for (const table of definitions) {
      expect(table.BillingMode).toBe('PAY_PER_REQUEST');
      expect(table.KeySchema).toEqual([{ AttributeName: 'id', KeyType: 'HASH' }]);
    }
  });

  it('adds the email index to customers', () => {
    expect(byName('customers')?.GlobalSecondaryIndexes?.[0]).toMatchObject({
      IndexName: 'email-index',
      KeySchema: [{ AttributeName: 'email', KeyType: 'HASH' }],
    });
  });

  it('adds the transaction index to deliveries', () => {
    expect(byName('deliveries')?.GlobalSecondaryIndexes?.[0]).toMatchObject({
      IndexName: 'transactionId-index',
      KeySchema: [{ AttributeName: 'transactionId', KeyType: 'HASH' }],
    });
  });

  it('does not add indexes to products and transactions', () => {
    expect(byName('prod-products')?.GlobalSecondaryIndexes).toBeUndefined();
    expect(byName('transactions')?.GlobalSecondaryIndexes).toBeUndefined();
  });
});
