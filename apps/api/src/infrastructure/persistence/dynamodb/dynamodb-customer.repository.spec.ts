import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { Email } from '../../../domain/value-objects/email';
import { aCustomer, FIXED_NOW } from '../../../testing/fixtures';
import { unwrap, unwrapError } from '../../../testing/unwrap';
import { toCustomerItem } from './customer.mapper';
import { CUSTOMER_EMAIL_INDEX, DynamoDbCustomerRepository } from './dynamodb-customer.repository';

const TABLE = 'customers-test';
const ddb = mockClient(DynamoDBDocumentClient);
const repository = new DynamoDbCustomerRepository(
  DynamoDBDocumentClient.from(new DynamoDBClient({ region: 'us-east-1' })),
  TABLE,
);
const email = unwrap(Email.create('jane@example.com'));

beforeEach(() => ddb.reset());

describe('DynamoDbCustomerRepository', () => {
  describe('findByEmail', () => {
    it('queries the email index and returns the customer', async () => {
      ddb.on(QueryCommand).resolves({ Items: [toCustomerItem(aCustomer())] });

      const customer = unwrap(await repository.findByEmail(email));

      expect(customer?.id).toBe('customer-1');
      expect(customer?.createdAt).toEqual(FIXED_NOW);
      expect(ddb.commandCalls(QueryCommand)[0].args[0].input).toMatchObject({
        TableName: TABLE,
        IndexName: CUSTOMER_EMAIL_INDEX,
        KeyConditionExpression: 'email = :email',
        ExpressionAttributeValues: { ':email': 'jane@example.com' },
      });
    });

    it('returns undefined when no customer has that email', async () => {
      ddb.on(QueryCommand).resolves({ Items: [] });

      expect(unwrap(await repository.findByEmail(email))).toBeUndefined();
    });

    it('fails when the stored item is corrupted', async () => {
      ddb.on(QueryCommand).resolves({ Items: [{ ...toCustomerItem(aCustomer()), email: 'nope' }] });

      expect(unwrapError(await repository.findByEmail(email))).toBe('PERSISTENCE_ERROR');
    });

    it('fails when DynamoDB throws', async () => {
      ddb.on(QueryCommand).rejects(new Error('network'));

      expect(unwrapError(await repository.findByEmail(email))).toBe('PERSISTENCE_ERROR');
    });
  });

  describe('findById', () => {
    it('returns the customer', async () => {
      ddb.on(GetCommand, { TableName: TABLE, Key: { id: 'customer-1' } }).resolves({
        Item: toCustomerItem(aCustomer()),
      });

      expect(unwrap(await repository.findById('customer-1')).email.value).toBe('jane@example.com');
    });

    it('fails with CUSTOMER_NOT_FOUND when missing', async () => {
      ddb.on(GetCommand).resolves({});

      expect(unwrapError(await repository.findById('missing'))).toBe('CUSTOMER_NOT_FOUND');
    });

    it('fails with PERSISTENCE_ERROR when DynamoDB throws', async () => {
      ddb.on(GetCommand).rejects(new Error('network'));

      expect(unwrapError(await repository.findById('customer-1'))).toBe('PERSISTENCE_ERROR');
    });
  });

  describe('save', () => {
    it('puts the customer item', async () => {
      ddb.on(PutCommand).resolves({});

      unwrap(await repository.save(aCustomer()));

      expect(ddb.commandCalls(PutCommand)[0].args[0].input).toEqual({
        TableName: TABLE,
        Item: {
          id: 'customer-1',
          fullName: 'Jane Doe',
          email: 'jane@example.com',
          phone: '3001234567',
          createdAt: FIXED_NOW.toISOString(),
        },
      });
    });

    it('fails with PERSISTENCE_ERROR when DynamoDB throws', async () => {
      ddb.on(PutCommand).rejects(new Error('network'));

      expect(unwrapError(await repository.save(aCustomer()))).toBe('PERSISTENCE_ERROR');
    });
  });
});
