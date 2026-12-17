import { Product } from '../../../domain/entities/product';
import { Money } from '../../../domain/value-objects/money';
import { andThen, fail, type Result } from '../../../shared/result';

/** Forma del item en la tabla products. Montos en centavos y fechas en ISO 8601. */
export interface ProductItem {
  id: string;
  name: string;
  description: string;
  priceInCents: number;
  stock: number;
  imageUrl: string;
  createdAt: string;
  updatedAt: string;
}

export const toProductItem = (product: Product): ProductItem => ({
  id: product.id,
  name: product.name,
  description: product.description,
  priceInCents: product.price.cents,
  stock: product.stock,
  imageUrl: product.imageUrl,
  createdAt: product.createdAt.toISOString(),
  updatedAt: product.updatedAt.toISOString(),
});

/**
 * Reconstruye la entidad pasando por las mismas validaciones del dominio:
 * un item corrupto en la base nunca se convierte en un Product inválido.
 */
export const fromProductItem = (item: ProductItem): Result<Product, 'PERSISTENCE_ERROR'> => {
  const product = andThen(Money.fromCents(item.priceInCents), (price) =>
    Product.create({
      id: item.id,
      name: item.name,
      description: item.description,
      price,
      stock: item.stock,
      imageUrl: item.imageUrl,
      createdAt: new Date(item.createdAt),
      updatedAt: new Date(item.updatedAt),
    }),
  );
  return product.ok ? product : fail('PERSISTENCE_ERROR');
};
