import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { aPendingTransaction, FIXED_NOW } from '../../../testing/fixtures';
import { unwrap, unwrapError } from '../../../testing/unwrap';
import { DynamoDbTransactionRepository } from './dynamodb-transaction.repository';
import { toTransactionItem } from './transaction.mapper';

const TABLE = 'transactions-test';
const ddb = mockClient(DynamoDBDocumentClient);
const repository = new DynamoDbTransactionRepository(
  DynamoDBDocumentClient.from(new DynamoDBClient({ region: 'us-east-1' })),
  TABLE,
);
const conditionFailed = new ConditionalCheckFailedException({
  message: 'condition failed',
  $metadata: {},
});

const aDeclinedTransaction = () =>
  unwrap(
    aPendingTransaction().resolve(
      { status: 'DECLINED', providerTransactionId: 'prov-1', message: 'Rechazada' },
      FIXED_NOW,
    ),
  );

beforeEach(() => ddb.reset());

describe('DynamoDbTransactionRepository', () => {
  describe('create', () => {
    it('puts the item only if the id does not exist yet', async () => {
      ddb.on(PutCommand).resolves({});

      unwrap(await repository.create(aPendingTransaction()));

      expect(ddb.commandCalls(PutCommand)[0].args[0].input).toEqual({
        TableName: TABLE,
        ConditionExpression: 'attribute_not_exists(id)',
        Item: {
          id: 'transaction-1',
          reference: 'transaction-1',
          productId: 'product-1',
          customerId: 'customer-1',
          quantity: 1,
          productAmountInCents: 25_000_000,
          baseFeeInCents: 300_000,
          deliveryFeeInCents: 1_000_000,
          totalInCents: 26_300_000,
          currency: 'COP',
          status: 'PENDING',
          providerTransactionId: undefined,
          providerStatusMessage: undefined,
          createdAt: FIXED_NOW.toISOString(),
          updatedAt: FIXED_NOW.toISOString(),
        },
      });
    });

    it('fails with DUPLICATED_REQUEST when the idempotency key was already used', async () => {
      ddb.on(PutCommand).rejects(conditionFailed);

      expect(unwrapError(await repository.create(aPendingTransaction()))).toBe(
        'DUPLICATED_REQUEST',
      );
    });

    it('fails with PERSISTENCE_ERROR on other errors', async () => {
      ddb.on(PutCommand).rejects(new Error('network'));

      expect(unwrapError(await repository.create(aPendingTransaction()))).toBe('PERSISTENCE_ERROR');
    });
  });

  describe('findById', () => {
    it('restores the transaction with its amounts and provider data', async () => {
      ddb.on(GetCommand).resolves({ Item: toTransactionItem(aDeclinedTransaction()) });

      const transaction = unwrap(await repository.findById('transaction-1'));

      expect(transaction.status).toBe('DECLINED');
      expect(transaction.providerTransactionId).toBe('prov-1');
      expect(transaction.providerStatusMessage).toBe('Rechazada');
      expect(transaction.quantity.value).toBe(1);
      expect(transaction.amounts.total.cents).toBe(26_300_000);
      expect(transaction.updatedAt).toEqual(FIXED_NOW);
    });

    it('fails with TRANSACTION_NOT_FOUND when missing', async () => {
      ddb.on(GetCommand).resolves({});

      expect(unwrapError(await repository.findById('missing'))).toBe('TRANSACTION_NOT_FOUND');
    });

    it.each([
      ['an unknown status', { status: 'LOST' }],
      ['an unsupported currency', { currency: 'USD' }],
      ['an invalid quantity', { quantity: 0 }],
      ['a negative amount', { totalInCents: -1 }],
    ])('fails with PERSISTENCE_ERROR when the item has %s', async (_, override) => {
      ddb
        .on(GetCommand)
        .resolves({ Item: { ...toTransactionItem(aPendingTransaction()), ...override } });

      expect(unwrapError(await repository.findById('transaction-1'))).toBe('PERSISTENCE_ERROR');
    });

    it('fails with PERSISTENCE_ERROR when DynamoDB throws', async () => {
      ddb.on(GetCommand).rejects(new Error('network'));

      expect(unwrapError(await repository.findById('transaction-1'))).toBe('PERSISTENCE_ERROR');
    });
  });

  describe('updateIfPending', () => {
    it('replaces the item only while the stored status is PENDING', async () => {
      ddb.on(PutCommand).resolves({});

      unwrap(await repository.updateIfPending(aDeclinedTransaction()));

      const input = ddb.commandCalls(PutCommand)[0].args[0].input;
      expect(input.ConditionExpression).toBe('#status = :pending');
      expect(input.ExpressionAttributeNames).toEqual({ '#status': 'status' });
      expect(input.ExpressionAttributeValues).toEqual({ ':pending': 'PENDING' });
      expect(input.Item).toMatchObject({ status: 'DECLINED', providerTransactionId: 'prov-1' });
    });

    it('fails with INVALID_STATUS_TRANSITION when another process resolved it first', async () => {
      ddb.on(PutCommand).rejects(conditionFailed);

      expect(unwrapError(await repository.updateIfPending(aDeclinedTransaction()))).toBe(
        'INVALID_STATUS_TRANSITION',
      );
    });

    it('fails with PERSISTENCE_ERROR on other errors', async () => {
      ddb.on(PutCommand).rejects(new Error('network'));

      expect(unwrapError(await repository.updateIfPending(aDeclinedTransaction()))).toBe(
        'PERSISTENCE_ERROR',
      );
    });
  });
});
