import { ApiProperty } from '@nestjs/swagger';
import type { Product } from '../../../domain/entities/product';

/** Producto tal como lo ve el front. Los montos van en centavos enteros. */
export class ProductResponse {
  @ApiProperty({ example: 'a1b2c3d4-0001-4000-8000-000000000001' })
  id: string;

  @ApiProperty({ example: 'Audífonos inalámbricos' })
  name: string;

  @ApiProperty({ example: 'Audífonos over-ear con cancelación de ruido.' })
  description: string;

  @ApiProperty({ example: 25_000_000, description: 'Precio unitario en centavos' })
  priceInCents: number;

  @ApiProperty({ example: 'COP' })
  currency: string;

  @ApiProperty({ example: 10, description: 'Unidades disponibles; 0 = agotado' })
  stock: number;

  @ApiProperty({ example: '/images/headphones.webp' })
  imageUrl: string;
}

/** Presenter: traduce la entidad de dominio a la respuesta HTTP. */
export const toProductResponse = (product: Product): ProductResponse => ({
  id: product.id,
  name: product.name,
  description: product.description,
  priceInCents: product.price.cents,
  currency: product.price.currency,
  stock: product.stock,
  imageUrl: product.imageUrl,
});
