import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  ScanCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { FixedClock } from '../../../testing/fixed-clock';
import { aProduct, FIXED_NOW, quantity } from '../../../testing/fixtures';
import { unwrap, unwrapError } from '../../../testing/unwrap';
import { DynamoDbProductRepository } from './dynamodb-product.repository';
import { toProductItem } from './product.mapper';

const TABLE = 'products-test';
const ddb = mockClient(DynamoDBDocumentClient);
const repository = new DynamoDbProductRepository(
  DynamoDBDocumentClient.from(new DynamoDBClient({ region: 'us-east-1' })),
  TABLE,
  new FixedClock(),
);

const conditionFailed = (item?: Record<string, unknown>) =>
  new ConditionalCheckFailedException({
    message: 'condition failed',
    $metadata: {},
    Item: item as never,
  });

beforeEach(() => ddb.reset());

describe('DynamoDbProductRepository', () => {
  describe('findAll', () => {
    it('reads every page of the scan', async () => {
      const first = aProduct({ id: 'p-1' });
      const second = aProduct({ id: 'p-2' });
      ddb
        .on(ScanCommand, { ExclusiveStartKey: undefined })
        .resolves({ Items: [toProductItem(first)], LastEvaluatedKey: { id: 'p-1' } })
        .on(ScanCommand, { ExclusiveStartKey: { id: 'p-1' } })
        .resolves({ Items: [toProductItem(second)] });

      const products = unwrap(await repository.findAll());

      expect(products.map((product) => product.id)).toEqual(['p-1', 'p-2']);
      expect(products[0].price.cents).toBe(first.price.cents);
      expect(products[0].createdAt).toEqual(FIXED_NOW);
    });

    it('returns an empty list when the table is empty', async () => {
      ddb.on(ScanCommand).resolves({});

      expect(unwrap(await repository.findAll())).toEqual([]);
    });

    it('fails when an item is corrupted', async () => {
      ddb.on(ScanCommand).resolves({ Items: [{ ...toProductItem(aProduct()), stock: -1 }] });

      expect(unwrapError(await repository.findAll())).toBe('PERSISTENCE_ERROR');
    });

    it('fails when DynamoDB throws', async () => {
      ddb.on(ScanCommand).rejects(new Error('network'));

      expect(unwrapError(await repository.findAll())).toBe('PERSISTENCE_ERROR');
    });
  });

  describe('findById', () => {
    it('returns the product', async () => {
      ddb.on(GetCommand, { TableName: TABLE, Key: { id: 'p-1' } }).resolves({
        Item: toProductItem(aProduct({ id: 'p-1' })),
      });

      expect(unwrap(await repository.findById('p-1')).id).toBe('p-1');
    });

    it('fails with PRODUCT_NOT_FOUND when missing', async () => {
      ddb.on(GetCommand).resolves({});

      expect(unwrapError(await repository.findById('missing'))).toBe('PRODUCT_NOT_FOUND');
    });

    it('fails with PERSISTENCE_ERROR when the price is invalid', async () => {
      ddb.on(GetCommand).resolves({ Item: { ...toProductItem(aProduct()), priceInCents: 1.5 } });

      expect(unwrapError(await repository.findById('p-1'))).toBe('PERSISTENCE_ERROR');
    });

    it('fails with PERSISTENCE_ERROR when DynamoDB throws', async () => {
      ddb.on(GetCommand).rejects(new Error('network'));

      expect(unwrapError(await repository.findById('p-1'))).toBe('PERSISTENCE_ERROR');
    });
  });

  describe('reserveStock', () => {
    it('decrements stock with a conditional update', async () => {
      ddb.on(UpdateCommand).resolves({});

      unwrap(await repository.reserveStock('p-1', quantity(2)));

      expect(ddb.commandCalls(UpdateCommand)[0].args[0].input).toEqual({
        TableName: TABLE,
        Key: { id: 'p-1' },
        UpdateExpression: 'SET stock = stock - :qty, updatedAt = :now',
        ConditionExpression: 'attribute_exists(id) AND stock >= :qty',
        ExpressionAttributeValues: { ':qty': 2, ':now': FIXED_NOW.toISOString() },
        ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
      });
    });

    it('fails with OUT_OF_STOCK when the product exists but stock is not enough', async () => {
      ddb.on(UpdateCommand).rejects(conditionFailed({ id: { S: 'p-1' }, stock: { N: '0' } }));

      expect(unwrapError(await repository.reserveStock('p-1', quantity(1)))).toBe('OUT_OF_STOCK');
    });

    it('fails with PRODUCT_NOT_FOUND when the product does not exist', async () => {
      ddb.on(UpdateCommand).rejects(conditionFailed());

      expect(unwrapError(await repository.reserveStock('missing', quantity(1)))).toBe(
        'PRODUCT_NOT_FOUND',
      );
    });

    it('fails with PERSISTENCE_ERROR on other errors', async () => {
      ddb.on(UpdateCommand).rejects(new Error('network'));

      expect(unwrapError(await repository.reserveStock('p-1', quantity(1)))).toBe(
        'PERSISTENCE_ERROR',
      );
    });
  });

  describe('releaseStock', () => {
    it('increments stock of an existing product', async () => {
      ddb.on(UpdateCommand).resolves({});

      unwrap(await repository.releaseStock('p-1', quantity(3)));

      const input = ddb.commandCalls(UpdateCommand)[0].args[0].input;
      expect(input.UpdateExpression).toBe('SET stock = stock + :qty, updatedAt = :now');
      expect(input.ConditionExpression).toBe('attribute_exists(id)');
      expect(input.ExpressionAttributeValues).toEqual({
        ':qty': 3,
        ':now': FIXED_NOW.toISOString(),
      });
    });

    it('fails with PRODUCT_NOT_FOUND when the product does not exist', async () => {
      ddb.on(UpdateCommand).rejects(conditionFailed());

      expect(unwrapError(await repository.releaseStock('missing', quantity(1)))).toBe(
        'PRODUCT_NOT_FOUND',
      );
    });

    it('fails with PERSISTENCE_ERROR on other errors', async () => {
      ddb.on(UpdateCommand).rejects(new Error('network'));

      expect(unwrapError(await repository.releaseStock('p-1', quantity(1)))).toBe(
        'PERSISTENCE_ERROR',
      );
    });
  });
});
