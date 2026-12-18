import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { aPendingDelivery, FIXED_NOW } from '../../../testing/fixtures';
import { unwrap, unwrapError } from '../../../testing/unwrap';
import { type DeliveryItem, toDeliveryItem } from './delivery.mapper';
import {
  DELIVERY_TRANSACTION_INDEX,
  DynamoDbDeliveryRepository,
} from './dynamodb-delivery.repository';

const TABLE = 'deliveries-test';
const ddb = mockClient(DynamoDBDocumentClient);
const repository = new DynamoDbDeliveryRepository(
  DynamoDBDocumentClient.from(new DynamoDBClient({ region: 'us-east-1' })),
  TABLE,
);
const conditionFailed = new ConditionalCheckFailedException({
  message: 'condition failed',
  $metadata: {},
});
const anAssignedDelivery = () => unwrap(aPendingDelivery().settle('APPROVED', FIXED_NOW));

beforeEach(() => ddb.reset());

describe('DynamoDbDeliveryRepository', () => {
  describe('create', () => {
    it('puts the delivery item with the flattened address', async () => {
      ddb.on(PutCommand).resolves({});

      unwrap(await repository.create(aPendingDelivery()));

      expect(ddb.commandCalls(PutCommand)[0].args[0].input).toEqual({
        TableName: TABLE,
        Item: {
          id: 'delivery-1',
          transactionId: 'transaction-1',
          customerId: 'customer-1',
          productId: 'product-1',
          quantity: 1,
          recipientName: 'Jane Doe',
          phone: '3001234567',
          addressLine: 'Calle 10 # 20-30',
          city: 'Bogotá',
          region: 'Bogotá D.C.',
          postalCode: '110111',
          status: 'PENDING',
          createdAt: FIXED_NOW.toISOString(),
          updatedAt: FIXED_NOW.toISOString(),
        },
      });
    });

    it('fails with PERSISTENCE_ERROR when DynamoDB throws', async () => {
      ddb.on(PutCommand).rejects(new Error('network'));

      expect(unwrapError(await repository.create(aPendingDelivery()))).toBe('PERSISTENCE_ERROR');
    });
  });

  describe('findById', () => {
    it('restores the delivery', async () => {
      ddb.on(GetCommand).resolves({ Item: toDeliveryItem(anAssignedDelivery()) });

      const delivery = unwrap(await repository.findById('delivery-1'));

      expect(delivery.status).toBe('ASSIGNED');
      expect(delivery.address.city).toBe('Bogotá');
      expect(delivery.quantity.value).toBe(1);
    });

    it('restores a delivery without postal code', async () => {
      const item: Partial<DeliveryItem> = toDeliveryItem(aPendingDelivery());
      delete item.postalCode;
      ddb.on(GetCommand).resolves({ Item: item });

      expect(unwrap(await repository.findById('delivery-1')).address.postalCode).toBeUndefined();
    });

    it('fails with DELIVERY_NOT_FOUND when missing', async () => {
      ddb.on(GetCommand).resolves({});

      expect(unwrapError(await repository.findById('missing'))).toBe('DELIVERY_NOT_FOUND');
    });

    it.each([
      ['an unknown status', { status: 'LOST' }],
      ['an invalid address', { city: '' }],
    ])('fails with PERSISTENCE_ERROR when the item has %s', async (_, override) => {
      ddb.on(GetCommand).resolves({ Item: { ...toDeliveryItem(aPendingDelivery()), ...override } });

      expect(unwrapError(await repository.findById('delivery-1'))).toBe('PERSISTENCE_ERROR');
    });

    it('fails with PERSISTENCE_ERROR when DynamoDB throws', async () => {
      ddb.on(GetCommand).rejects(new Error('network'));

      expect(unwrapError(await repository.findById('delivery-1'))).toBe('PERSISTENCE_ERROR');
    });
  });

  describe('findByTransactionId', () => {
    it('queries the transaction index', async () => {
      ddb.on(QueryCommand).resolves({ Items: [toDeliveryItem(aPendingDelivery())] });

      const delivery = unwrap(await repository.findByTransactionId('transaction-1'));

      expect(delivery.id).toBe('delivery-1');
      expect(ddb.commandCalls(QueryCommand)[0].args[0].input).toMatchObject({
        TableName: TABLE,
        IndexName: DELIVERY_TRANSACTION_INDEX,
        KeyConditionExpression: 'transactionId = :transactionId',
        ExpressionAttributeValues: { ':transactionId': 'transaction-1' },
      });
    });

    it('fails with DELIVERY_NOT_FOUND when the transaction has no delivery', async () => {
      ddb.on(QueryCommand).resolves({ Items: [] });

      expect(unwrapError(await repository.findByTransactionId('missing'))).toBe(
        'DELIVERY_NOT_FOUND',
      );
    });

    it('fails with PERSISTENCE_ERROR when DynamoDB throws', async () => {
      ddb.on(QueryCommand).rejects(new Error('network'));

      expect(unwrapError(await repository.findByTransactionId('transaction-1'))).toBe(
        'PERSISTENCE_ERROR',
      );
    });
  });

  describe('updateIfPending', () => {
    it('replaces the item only while the stored status is PENDING', async () => {
      ddb.on(PutCommand).resolves({});

      unwrap(await repository.updateIfPending(anAssignedDelivery()));

      const input = ddb.commandCalls(PutCommand)[0].args[0].input;
      expect(input.ConditionExpression).toBe('#status = :pending');
      expect(input.ExpressionAttributeNames).toEqual({ '#status': 'status' });
      expect(input.Item).toMatchObject({ status: 'ASSIGNED' });
    });

    it('fails with INVALID_STATUS_TRANSITION when it was already settled', async () => {
      ddb.on(PutCommand).rejects(conditionFailed);

      expect(unwrapError(await repository.updateIfPending(anAssignedDelivery()))).toBe(
        'INVALID_STATUS_TRANSITION',
      );
    });

    it('fails with PERSISTENCE_ERROR on other errors', async () => {
      ddb.on(PutCommand).rejects(new Error('network'));

      expect(unwrapError(await repository.updateIfPending(anAssignedDelivery()))).toBe(
        'PERSISTENCE_ERROR',
      );
    });
  });
});
