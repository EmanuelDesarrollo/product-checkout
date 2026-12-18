import type { ProductRepository } from '../../domain/ports/product-repository';
import { InMemoryProductRepository } from '../../infrastructure/persistence/in-memory/in-memory-product.repository';
import { fail } from '../../shared/result';
import { aProduct } from '../../testing/fixtures';
import { unwrap } from '../../testing/unwrap';
import { GetProductsUseCase } from './get-products.use-case';

describe('GetProductsUseCase', () => {
  it('returns every product, including sold out ones', async () => {
    const useCase = new GetProductsUseCase(
      new InMemoryProductRepository([aProduct({ id: 'a' }), aProduct({ id: 'b', stock: 0 })]),
    );

    const products = unwrap(await useCase.execute());

    expect(products.map((product) => product.id)).toEqual(['a', 'b']);
  });

  it('propagates a persistence failure', async () => {
    const failingRepository = {
      findAll: jest.fn().mockResolvedValue(fail('PERSISTENCE_ERROR')),
    } as unknown as ProductRepository;

    expect(await new GetProductsUseCase(failingRepository).execute()).toEqual(
      fail('PERSISTENCE_ERROR'),
    );
  });
});
