import type { ProductRepository } from '../../domain/ports/product-repository';
import { InMemoryProductRepository } from '../../infrastructure/persistence/in-memory/in-memory-product.repository';
import { fail } from '../../shared/result';
import { aProduct, money, testFeeCalculator } from '../../testing/fixtures';
import { unwrap } from '../../testing/unwrap';
import { GetQuoteUseCase } from './get-quote.use-case';

describe('GetQuoteUseCase', () => {
  const products = new InMemoryProductRepository([
    aProduct({ id: 'product-1', price: money(5_000_000), stock: 3 }),
  ]);
  const useCase = new GetQuoteUseCase(products, testFeeCalculator);

  it('computes the amounts on the backend', async () => {
    const result = unwrap(await useCase.execute({ productId: 'product-1', quantity: 2 }));

    expect(result.productId).toBe('product-1');
    expect(result.quantity.value).toBe(2);
    expect(result.amounts.productAmount.cents).toBe(10_000_000);
    expect(result.amounts.baseFee.cents).toBe(300_000);
    expect(result.amounts.deliveryFee.cents).toBe(1_000_000);
    expect(result.amounts.total.cents).toBe(11_300_000);
  });

  it('accepts exactly the available stock', async () => {
    expect((await useCase.execute({ productId: 'product-1', quantity: 3 })).ok).toBe(true);
  });

  it('fails with an invalid quantity without querying the product', async () => {
    const findById = jest.fn();
    const spyUseCase = new GetQuoteUseCase(
      { findById } as unknown as ProductRepository,
      testFeeCalculator,
    );

    expect(await spyUseCase.execute({ productId: 'product-1', quantity: 0 })).toEqual(
      fail('INVALID_QUANTITY'),
    );
    expect(findById).not.toHaveBeenCalled();
  });

  it('fails when the product does not exist', async () => {
    expect(await useCase.execute({ productId: 'missing', quantity: 1 })).toEqual(
      fail('PRODUCT_NOT_FOUND'),
    );
  });

  it('fails when the requested units exceed the stock', async () => {
    expect(await useCase.execute({ productId: 'product-1', quantity: 4 })).toEqual(
      fail('OUT_OF_STOCK'),
    );
  });
});
