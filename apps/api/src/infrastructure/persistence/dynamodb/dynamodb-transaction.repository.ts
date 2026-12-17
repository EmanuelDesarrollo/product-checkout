import { type DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import type { Transaction } from '../../../domain/entities/transaction';
import type { TransactionRepository } from '../../../domain/ports/transaction-repository';
import { type AsyncResult, fail, ok } from '../../../shared/result';
import { isConditionalCheckFailed } from './dynamodb-client';
import { fromTransactionItem, toTransactionItem, type TransactionItem } from './transaction.mapper';

/** Adaptador DynamoDB de TransactionRepository. */
export class DynamoDbTransactionRepository implements TransactionRepository {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  /**
   * Idempotencia: el id es el Idempotency-Key del front. El PutItem condicional
   * attribute_not_exists(id) garantiza que dos peticiones con la misma llave no
   * creen dos transacciones (ni dos cobros), aunque lleguen al mismo tiempo.
   */
  async create(
    transaction: Transaction,
  ): AsyncResult<void, 'DUPLICATED_REQUEST' | 'PERSISTENCE_ERROR'> {
    try {
      await this.client.send(
        new PutCommand({
          TableName: this.tableName,
          Item: toTransactionItem(transaction),
          ConditionExpression: 'attribute_not_exists(id)',
        }),
      );
      return ok(undefined);
    } catch (error) {
      return fail(isConditionalCheckFailed(error) ? 'DUPLICATED_REQUEST' : 'PERSISTENCE_ERROR');
    }
  }

  async findById(
    id: string,
  ): AsyncResult<Transaction, 'TRANSACTION_NOT_FOUND' | 'PERSISTENCE_ERROR'> {
    try {
      const { Item } = await this.client.send(
        new GetCommand({ TableName: this.tableName, Key: { id } }),
      );
      return Item ? fromTransactionItem(Item as TransactionItem) : fail('TRANSACTION_NOT_FOUND');
    } catch {
      return fail('PERSISTENCE_ERROR');
    }
  }

  /**
   * Reemplaza el item solo si el guardado sigue en PENDING. Si dos sincronizaciones
   * corren a la vez, solo una gana; la otra recibe INVALID_STATUS_TRANSITION y no
   * aplica efectos secundarios (entrega, stock) por segunda vez.
   */
  async updateIfPending(
    transaction: Transaction,
  ): AsyncResult<void, 'INVALID_STATUS_TRANSITION' | 'PERSISTENCE_ERROR'> {
    try {
      await this.client.send(
        new PutCommand({
          TableName: this.tableName,
          Item: toTransactionItem(transaction),
          ConditionExpression: '#status = :pending',
          // status es palabra reservada en DynamoDB: se referencia con un alias.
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
