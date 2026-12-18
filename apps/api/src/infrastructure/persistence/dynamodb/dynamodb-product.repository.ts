import {
  type DynamoDBDocumentClient,
  GetCommand,
  ScanCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type { Product } from '../../../domain/entities/product';
import type { Clock } from '../../../domain/ports/clock';
import type { ProductRepository } from '../../../domain/ports/product-repository';
import type { Quantity } from '../../../domain/value-objects/quantity';
import { type AsyncResult, fail, ok } from '../../../shared/result';
import { conditionFailedOnExistingItem, isConditionalCheckFailed } from './dynamodb-client';
import { fromProductItem, type ProductItem } from './product.mapper';

/**
 * Adaptador DynamoDB de ProductRepository. Las excepciones del SDK se atrapan aquí
 * y salen como PERSISTENCE_ERROR; las condiciones fallidas se traducen a errores de negocio.
 */
export class DynamoDbProductRepository implements ProductRepository {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly tableName: string,
    private readonly clock: Clock,
  ) {}

  async findAll(): AsyncResult<Product[], 'PERSISTENCE_ERROR'> {
    try {
      // Scan es aceptable: el catálogo tiene pocos productos. Se pagina por si crece.
      const products: Product[] = [];
      let startKey: Record<string, unknown> | undefined;
      do {
        const page = await this.client.send(
          new ScanCommand({ TableName: this.tableName, ExclusiveStartKey: startKey }),
        );
        for (const item of page.Items ?? []) {
          const product = fromProductItem(item as ProductItem);
          if (!product.ok) return product;
          products.push(product.value);
        }
        startKey = page.LastEvaluatedKey;
      } while (startKey);
      return ok(products);
    } catch {
      return fail('PERSISTENCE_ERROR');
    }
  }

  async findById(id: string): AsyncResult<Product, 'PRODUCT_NOT_FOUND' | 'PERSISTENCE_ERROR'> {
    try {
      const { Item } = await this.client.send(
        new GetCommand({ TableName: this.tableName, Key: { id } }),
      );
      return Item ? fromProductItem(Item as ProductItem) : fail('PRODUCT_NOT_FOUND');
    } catch {
      return fail('PERSISTENCE_ERROR');
    }
  }

  /**
   * Resta stock en una sola operación atómica de DynamoDB: la condición
   * stock >= :qty se evalúa y aplica en el servidor, así que dos compras
   * simultáneas nunca pueden llevarse la última unidad.
   */
  async reserveStock(
    productId: string,
    quantity: Quantity,
  ): AsyncResult<void, 'PRODUCT_NOT_FOUND' | 'OUT_OF_STOCK' | 'PERSISTENCE_ERROR'> {
    try {
      await this.client.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { id: productId },
          UpdateExpression: 'SET stock = stock - :qty, updatedAt = :now',
          ConditionExpression: 'attribute_exists(id) AND stock >= :qty',
          ExpressionAttributeValues: { ':qty': quantity.value, ':now': this.now() },
          ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
        }),
      );
      return ok(undefined);
    } catch (error) {
      if (conditionFailedOnExistingItem(error)) return fail('OUT_OF_STOCK');
      if (isConditionalCheckFailed(error)) return fail('PRODUCT_NOT_FOUND');
      return fail('PERSISTENCE_ERROR');
    }
  }

  async releaseStock(
    productId: string,
    quantity: Quantity,
  ): AsyncResult<void, 'PRODUCT_NOT_FOUND' | 'PERSISTENCE_ERROR'> {
    try {
      await this.client.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { id: productId },
          UpdateExpression: 'SET stock = stock + :qty, updatedAt = :now',
          ConditionExpression: 'attribute_exists(id)',
          ExpressionAttributeValues: { ':qty': quantity.value, ':now': this.now() },
        }),
      );
      return ok(undefined);
    } catch (error) {
      return fail(isConditionalCheckFailed(error) ? 'PRODUCT_NOT_FOUND' : 'PERSISTENCE_ERROR');
    }
  }

  private now(): string {
    return this.clock.now().toISOString();
  }
}
