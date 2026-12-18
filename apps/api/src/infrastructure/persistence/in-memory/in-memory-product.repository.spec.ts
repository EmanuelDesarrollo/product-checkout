import { fail, ok } from '../../../shared/result';
import { aProduct, FIXED_NOW, quantity } from '../../../testing/fixtures';
import { unwrap } from '../../../testing/unwrap';
import { InMemoryProductRepository } from './in-memory-product.repository';

const LATER = new Date('2026-12-16T12:05:00.000Z');

const setup = (stock = 3) =>
  new InMemoryProductRepository([aProduct({ id: 'product-1', stock })], () => LATER);

describe('InMemoryProductRepository', () => {
  it('lists every product, including sold out ones', async () => {
    const repository = new InMemoryProductRepository([
      aProduct({ id: 'a' }),
      aProduct({ id: 'b', stock: 0 }),
    ]);

    const products = unwrap(await repository.findAll());

    expect(products.map((product) => product.id)).toEqual(['a', 'b']);
  });

  it('starts empty by default', async () => {
    expect(await new InMemoryProductRepository().findAll()).toEqual(ok([]));
  });

  describe('findById', () => {
    it('returns the product', async () => {
      expect(unwrap(await setup().findById('product-1')).id).toBe('product-1');
    });

    it('fails when the product does not exist', async () => {
      expect(await setup().findById('missing')).toEqual(fail('PRODUCT_NOT_FOUND'));
    });
  });

  describe('reserveStock', () => {
    it('decrements the stock and updates the timestamp', async () => {
      const repository = setup(3);

      expect(await repository.reserveStock('product-1', quantity(2))).toEqual(ok(undefined));

      const product = unwrap(await repository.findById('product-1'));
      expect(product.stock).toBe(1);
      expect(product.updatedAt).toBe(LATER);
      expect(product.createdAt).toBe(FIXED_NOW);
    });

    it('allows taking the last unit', async () => {
      const repository = setup(1);

      await repository.reserveStock('product-1', quantity(1));

      expect(unwrap(await repository.findById('product-1')).stock).toBe(0);
    });

    it('fails without touching the stock when it is not enough', async () => {
      const repository = setup(1);

      expect(await repository.reserveStock('product-1', quantity(2))).toEqual(fail('OUT_OF_STOCK'));
      expect(unwrap(await repository.findById('product-1')).stock).toBe(1);
    });

    it('lets only one of two concurrent buyers take the last unit', async () => {
      const repository = setup(1);

      const results = await Promise.all([
        repository.reserveStock('product-1', quantity(1)),
        repository.reserveStock('product-1', quantity(1)),
      ]);

      expect(results).toEqual(expect.arrayContaining([ok(undefined), fail('OUT_OF_STOCK')]));
      expect(unwrap(await repository.findById('product-1')).stock).toBe(0);
    });

    it('fails when the product does not exist', async () => {
      expect(await setup().reserveStock('missing', quantity(1))).toEqual(fail('PRODUCT_NOT_FOUND'));
    });
  });

  describe('releaseStock', () => {
    it('returns the reserved units to the stock', async () => {
      const repository = setup(1);

      expect(await repository.releaseStock('product-1', quantity(2))).toEqual(ok(undefined));
      expect(unwrap(await repository.findById('product-1')).stock).toBe(3);
    });

    it('fails when the product does not exist', async () => {
      expect(await setup().releaseStock('missing', quantity(1))).toEqual(fail('PRODUCT_NOT_FOUND'));
    });
  });

  it('reports a persistence error if the updated product breaks an invariant', async () => {
    // Caso defensivo: se fuerza un stock inválido simulando un producto corrupto.
    const corrupted = Object.assign(Object.create(Object.getPrototypeOf(aProduct())), {
      ...aProduct(),
      stock: 0.5,
    });
    const repository = new InMemoryProductRepository([corrupted]);

    expect(await repository.releaseStock('product-1', quantity(1))).toEqual(
      fail('PERSISTENCE_ERROR'),
    );
  });
});
