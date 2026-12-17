import type { Product } from '../shared/api/types';

/** Productos de prueba con valores parecidos a los del seed. */
export const productFixture = (overrides: Partial<Product> = {}): Product => ({
  id: 'p-1',
  name: 'Audífonos inalámbricos',
  description: 'Audífonos over-ear con cancelación de ruido.',
  priceInCents: 25_000_000,
  currency: 'COP',
  stock: 10,
  imageUrl: '/images/headphones.webp',
  ...overrides,
});
