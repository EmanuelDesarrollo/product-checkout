import type { Product } from '../../domain/entities/product';
import type { ProductRepository } from '../../domain/ports/product-repository';
import type { AsyncResult } from '../../shared/result';

export type GetProductsError = 'PERSISTENCE_ERROR';

/** Lista todos los productos, incluidos los agotados (el front muestra "Agotado"). */
export class GetProductsUseCase {
  constructor(private readonly products: ProductRepository) {}

  execute(): AsyncResult<Product[], GetProductsError> {
    return this.products.findAll();
  }
}
