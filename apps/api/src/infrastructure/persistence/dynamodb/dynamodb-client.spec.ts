import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import {
  conditionFailedOnExistingItem,
  createDocumentClient,
  isConditionalCheckFailed,
} from './dynamodb-client';

const conditionFailed = (item?: Record<string, unknown>) =>
  new ConditionalCheckFailedException({
    message: 'condition failed',
    $metadata: {},
    Item: item as never,
  });

describe('createDocumentClient', () => {
  it('creates a document client for the given region', async () => {
    const client = createDocumentClient({ region: 'us-east-1', endpoint: 'http://localhost:8000' });

    expect(client).toBeInstanceOf(DynamoDBDocumentClient);
    await expect(client.config.region()).resolves.toBe('us-east-1');
  });
});

describe('isConditionalCheckFailed', () => {
  it('detects a failed condition', () => {
    expect(isConditionalCheckFailed(conditionFailed())).toBe(true);
  });

  it('ignores other errors', () => {
    expect(isConditionalCheckFailed(new Error('network'))).toBe(false);
    expect(isConditionalCheckFailed('not an error')).toBe(false);
  });
});

describe('conditionFailedOnExistingItem', () => {
  it('is true when DynamoDB returned the current item', () => {
    expect(conditionFailedOnExistingItem(conditionFailed({ id: { S: 'p-1' } }))).toBe(true);
  });

  it('is false when the item did not exist', () => {
    expect(conditionFailedOnExistingItem(conditionFailed())).toBe(false);
  });
});
