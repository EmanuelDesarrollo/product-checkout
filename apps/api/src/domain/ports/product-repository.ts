import type { AsyncResult } from '../../shared/result';
import type { Product } from '../entities/product';
import type { Quantity } from '../value-objects/quantity';

/** Puerto de persistencia de productos. Los productos se crean por seed, no por la API. */
export interface ProductRepository {
  findAll(): AsyncResult<Product[], 'PERSISTENCE_ERROR'>;

  findById(id: string): AsyncResult<Product, 'PRODUCT_NOT_FOUND' | 'PERSISTENCE_ERROR'>;

  /**
   * Descuenta stock de forma atómica solo si alcanza (stock >= cantidad).
   * La implementación debe garantizar que dos compradores no tomen la última unidad.
   */
  reserveStock(
    productId: string,
    quantity: Quantity,
  ): AsyncResult<void, 'PRODUCT_NOT_FOUND' | 'OUT_OF_STOCK' | 'PERSISTENCE_ERROR'>;

  /** Devuelve al inventario el stock reservado por un pago que no se completó. */
  releaseStock(
    productId: string,
    quantity: Quantity,
  ): AsyncResult<void, 'PRODUCT_NOT_FOUND' | 'PERSISTENCE_ERROR'>;
}
