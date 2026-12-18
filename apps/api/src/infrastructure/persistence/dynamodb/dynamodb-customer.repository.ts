import {
  type DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';
import type { Customer } from '../../../domain/entities/customer';
import type { CustomerRepository } from '../../../domain/ports/customer-repository';
import type { Email } from '../../../domain/value-objects/email';
import { type AsyncResult, fail, map, ok } from '../../../shared/result';
import { type CustomerItem, fromCustomerItem, toCustomerItem } from './customer.mapper';

/** Nombre del índice secundario global que permite buscar clientes por email. */
export const CUSTOMER_EMAIL_INDEX = 'email-index';

/** Adaptador DynamoDB de CustomerRepository. */
export class DynamoDbCustomerRepository implements CustomerRepository {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  async findByEmail(email: Email): AsyncResult<Customer | undefined, 'PERSISTENCE_ERROR'> {
    try {
      const { Items } = await this.client.send(
        new QueryCommand({
          TableName: this.tableName,
          IndexName: CUSTOMER_EMAIL_INDEX,
          KeyConditionExpression: 'email = :email',
          ExpressionAttributeValues: { ':email': email.value },
          Limit: 1,
        }),
      );
      const item = Items?.[0];
      // No encontrarlo es un caso normal: el caso de uso creará un cliente nuevo.
      if (!item) return ok(undefined);
      return map(
        fromCustomerItem(item as CustomerItem),
        (customer): Customer | undefined => customer,
      );
    } catch {
      return fail('PERSISTENCE_ERROR');
    }
  }

  async findById(id: string): AsyncResult<Customer, 'CUSTOMER_NOT_FOUND' | 'PERSISTENCE_ERROR'> {
    try {
      const { Item } = await this.client.send(
        new GetCommand({ TableName: this.tableName, Key: { id } }),
      );
      return Item ? fromCustomerItem(Item as CustomerItem) : fail('CUSTOMER_NOT_FOUND');
    } catch {
      return fail('PERSISTENCE_ERROR');
    }
  }

  /**
   * Inserta o reemplaza el cliente por id. Dos compras simultáneas con un email nuevo
   * podrían crear dos registros; se acepta porque ambas compras siguen siendo válidas
   * y la búsqueda por email devuelve uno de ellos.
   */
  async save(customer: Customer): AsyncResult<void, 'PERSISTENCE_ERROR'> {
    try {
      await this.client.send(
        new PutCommand({ TableName: this.tableName, Item: toCustomerItem(customer) }),
      );
      return ok(undefined);
    } catch {
      return fail('PERSISTENCE_ERROR');
    }
  }
}
