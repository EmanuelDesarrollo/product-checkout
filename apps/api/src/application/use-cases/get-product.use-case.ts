import type { Product } from '../../domain/entities/product';
import type { ProductRepository } from '../../domain/ports/product-repository';
import type { AsyncResult } from '../../shared/result';

export type GetProductError = 'PRODUCT_NOT_FOUND' | 'PERSISTENCE_ERROR';

/** Detalle de un producto, con su stock actual. */
export class GetProductUseCase {
  constructor(private readonly products: ProductRepository) {}

  execute(productId: string): AsyncResult<Product, GetProductError> {
    return this.products.findById(productId);
  }
}
