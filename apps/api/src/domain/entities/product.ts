import { fail, ok, type Result } from '../../shared/result';
import type { Money } from '../value-objects/money';
import type { Quantity } from '../value-objects/quantity';

export interface ProductProps {
  id: string;
  name: string;
  description: string;
  price: Money;
  stock: number;
  imageUrl: string;
  createdAt: Date;
  updatedAt: Date;
}

export type ProductError = 'INVALID_PRODUCT_NAME' | 'INVALID_STOCK';

/**
 * Producto a la venta. Es inmutable: el stock cambia en la base de datos mediante
 * reserva/devolución atómica (ver ProductRepository), no mutando esta instancia.
 */
export class Product {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly price: Money;
  readonly stock: number;
  readonly imageUrl: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  private constructor(props: ProductProps) {
    this.id = props.id;
    this.name = props.name;
    this.description = props.description;
    this.price = props.price;
    this.stock = props.stock;
    this.imageUrl = props.imageUrl;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  /** Valida las invariantes del producto (también al reconstruirlo desde la base de datos). */
  static create(props: ProductProps): Result<Product, ProductError> {
    const name = props.name.trim();
    if (name.length === 0) return fail('INVALID_PRODUCT_NAME');
    if (!Number.isSafeInteger(props.stock) || props.stock < 0) return fail('INVALID_STOCK');
    return ok(new Product({ ...props, name }));
  }

  /**
   * Chequeo informativo (p. ej. para cotizar). La garantía real contra la sobreventa
   * es la reserva condicional en el repositorio, que evita condiciones de carrera.
   */
  hasStockFor(quantity: Quantity): boolean {
    return this.stock >= quantity.value;
  }
}
