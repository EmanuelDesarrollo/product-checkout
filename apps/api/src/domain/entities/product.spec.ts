import { fail, type Result } from '../../shared/result';
import { Money } from '../value-objects/money';
import { Quantity } from '../value-objects/quantity';
import { Product, type ProductProps } from './product';

// Helper de test: desenvuelve un Result exitoso o hace fallar el test.
const unwrap = <T>(result: Result<T, unknown>): T => {
  if (!result.ok) throw new Error(`unexpected failure: ${String(result.error)}`);
  return result.value;
};

const NOW = new Date('2026-12-16T12:00:00.000Z');

const validProps = (overrides: Partial<ProductProps> = {}): ProductProps => ({
  id: 'product-1',
  name: 'Wireless Headphones',
  description: 'Noise cancelling headphones',
  price: unwrap(Money.fromCents(25_000_000)),
  stock: 5,
  imageUrl: 'https://cdn.example.com/headphones.webp',
  createdAt: NOW,
  updatedAt: NOW,
  ...overrides,
});

describe('Product', () => {
  describe('create', () => {
    it('builds a product with valid props', () => {
      const product = unwrap(Product.create(validProps()));

      expect(product.id).toBe('product-1');
      expect(product.price.cents).toBe(25_000_000);
      expect(product.stock).toBe(5);
    });

    it('trims the name', () => {
      expect(unwrap(Product.create(validProps({ name: '  Headphones  ' }))).name).toBe(
        'Headphones',
      );
    });

    it.each(['', '   '])('rejects the empty name %p', (name) => {
      expect(Product.create(validProps({ name }))).toEqual(fail('INVALID_PRODUCT_NAME'));
    });

    it('accepts zero stock (sold out product)', () => {
      expect(unwrap(Product.create(validProps({ stock: 0 }))).stock).toBe(0);
    });

    it.each([-1, 1.5, Number.NaN])('rejects the stock %p', (stock) => {
      expect(Product.create(validProps({ stock }))).toEqual(fail('INVALID_STOCK'));
    });
  });

  describe('hasStockFor', () => {
    const product = unwrap(Product.create(validProps({ stock: 2 })));

    it.each([1, 2])('is true when %p units are requested', (units) => {
      expect(product.hasStockFor(unwrap(Quantity.create(units)))).toBe(true);
    });

    it('is false when more units than available are requested', () => {
      expect(product.hasStockFor(unwrap(Quantity.create(3)))).toBe(false);
    });
  });
});
