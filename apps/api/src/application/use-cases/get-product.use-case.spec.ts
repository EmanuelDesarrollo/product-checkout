import { InMemoryProductRepository } from '../../infrastructure/persistence/in-memory/in-memory-product.repository';
import { fail } from '../../shared/result';
import { aProduct } from '../../testing/fixtures';
import { unwrap } from '../../testing/unwrap';
import { GetProductUseCase } from './get-product.use-case';

describe('GetProductUseCase', () => {
  const useCase = new GetProductUseCase(new InMemoryProductRepository([aProduct({ stock: 4 })]));

  it('returns the product with its current stock', async () => {
    const product = unwrap(await useCase.execute('product-1'));

    expect(product.id).toBe('product-1');
    expect(product.stock).toBe(4);
  });

  it('fails when the product does not exist', async () => {
    expect(await useCase.execute('missing')).toEqual(fail('PRODUCT_NOT_FOUND'));
  });
});
