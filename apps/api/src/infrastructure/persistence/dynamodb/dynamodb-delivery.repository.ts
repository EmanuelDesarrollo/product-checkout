import {
  type DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';
import type { Delivery } from '../../../domain/entities/delivery';
import type { DeliveryRepository } from '../../../domain/ports/delivery-repository';
import { type AsyncResult, fail, ok } from '../../../shared/result';
import { isConditionalCheckFailed } from './dynamodb-client';
import { type DeliveryItem, fromDeliveryItem, toDeliveryItem } from './delivery.mapper';

/** Nombre del índice secundario global que permite buscar la entrega de una transacción. */
export const DELIVERY_TRANSACTION_INDEX = 'transactionId-index';

/** Adaptador DynamoDB de DeliveryRepository. */
export class DynamoDbDeliveryRepository implements DeliveryRepository {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  async create(delivery: Delivery): AsyncResult<void, 'PERSISTENCE_ERROR'> {
    try {
      await this.client.send(
        new PutCommand({ TableName: this.tableName, Item: toDeliveryItem(delivery) }),
      );
      return ok(undefined);
    } catch {
      return fail('PERSISTENCE_ERROR');
    }
  }

  async findById(id: string): AsyncResult<Delivery, 'DELIVERY_NOT_FOUND' | 'PERSISTENCE_ERROR'> {
    try {
      const { Item } = await this.client.send(
        new GetCommand({ TableName: this.tableName, Key: { id } }),
      );
      return Item ? fromDeliveryItem(Item as DeliveryItem) : fail('DELIVERY_NOT_FOUND');
    } catch {
      return fail('PERSISTENCE_ERROR');
    }
  }

  /** Cada transacción tiene una sola entrega, por eso basta el primer resultado del índice. */
  async findByTransactionId(
    transactionId: string,
  ): AsyncResult<Delivery, 'DELIVERY_NOT_FOUND' | 'PERSISTENCE_ERROR'> {
    try {
      const { Items } = await this.client.send(
        new QueryCommand({
          TableName: this.tableName,
          IndexName: DELIVERY_TRANSACTION_INDEX,
          KeyConditionExpression: 'transactionId = :transactionId',
          ExpressionAttributeValues: { ':transactionId': transactionId },
          Limit: 1,
        }),
      );
      const item = Items?.[0];
      return item ? fromDeliveryItem(item as DeliveryItem) : fail('DELIVERY_NOT_FOUND');
    } catch {
      return fail('PERSISTENCE_ERROR');
    }
  }

  /** Igual que en transacciones: el reemplazo solo ocurre si el guardado sigue en PENDING. */
  async updateIfPending(
    delivery: Delivery,
  ): AsyncResult<void, 'INVALID_STATUS_TRANSITION' | 'PERSISTENCE_ERROR'> {
    try {
      await this.client.send(
        new PutCommand({
          TableName: this.tableName,
          Item: toDeliveryItem(delivery),
          ConditionExpression: '#status = :pending',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: { ':pending': 'PENDING' },
        }),
      );
      return ok(undefined);
    } catch (error) {
      return fail(
        isConditionalCheckFailed(error) ? 'INVALID_STATUS_TRANSITION' : 'PERSISTENCE_ERROR',
      );
    }
  }
}
