import { Product } from '../../../domain/entities/product';
import type { ProductRepository } from '../../../domain/ports/product-repository';
import type { Quantity } from '../../../domain/value-objects/quantity';
import { type AsyncResult, fail, ok } from '../../../shared/result';

/**
 * Adaptador en memoria de ProductRepository, para tests y desarrollo local.
 *
 * La reserva es atómica porque JavaScript ejecuta este código en un solo hilo:
 * entre leer y escribir el stock no se intercala ninguna otra operación.
 * En DynamoDB la misma garantía la da un UpdateItem condicional.
 */
export class InMemoryProductRepository implements ProductRepository {
  private readonly products = new Map<string, Product>();

  constructor(
    initialProducts: Product[] = [],
    private readonly now: () => Date = () => new Date(),
  ) {
    initialProducts.forEach((product) => this.products.set(product.id, product));
  }

  async findAll(): AsyncResult<Product[], 'PERSISTENCE_ERROR'> {
    return ok([...this.products.values()]);
  }

  async findById(id: string): AsyncResult<Product, 'PRODUCT_NOT_FOUND' | 'PERSISTENCE_ERROR'> {
    const product = this.products.get(id);
    return product ? ok(product) : fail('PRODUCT_NOT_FOUND');
  }

  async reserveStock(
    productId: string,
    quantity: Quantity,
  ): AsyncResult<void, 'PRODUCT_NOT_FOUND' | 'OUT_OF_STOCK' | 'PERSISTENCE_ERROR'> {
    const product = this.products.get(productId);
    if (!product) return fail('PRODUCT_NOT_FOUND');
    if (!product.hasStockFor(quantity)) return fail('OUT_OF_STOCK');
    return this.replaceStock(product, product.stock - quantity.value);
  }

  async releaseStock(
    productId: string,
    quantity: Quantity,
  ): AsyncResult<void, 'PRODUCT_NOT_FOUND' | 'PERSISTENCE_ERROR'> {
    const product = this.products.get(productId);
    if (!product) return fail('PRODUCT_NOT_FOUND');
    return this.replaceStock(product, product.stock + quantity.value);
  }

  /** Las entidades son inmutables: se guarda una copia nueva con el stock actualizado. */
  private replaceStock(product: Product, stock: number): AsyncResult<void, 'PERSISTENCE_ERROR'> {
    const updated = Product.create({ ...product, stock, updatedAt: this.now() });
    // Con stock calculado desde un producto válido no debería fallar; si pasa, es un fallo interno.
    if (!updated.ok) return Promise.resolve(fail('PERSISTENCE_ERROR'));
    this.products.set(product.id, updated.value);
    return Promise.resolve(ok(undefined));
  }
}
