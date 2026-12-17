import type { ProductRepository } from '../../domain/ports/product-repository';
import type { FeeCalculator, Quote } from '../../domain/services/fee-calculator';
import { Quantity } from '../../domain/value-objects/quantity';
import { andThen, andThenAsync, type AsyncResult, fail, ok } from '../../shared/result';

export interface GetQuoteInput {
  productId: string;
  quantity: number;
}

export interface QuoteResult {
  productId: string;
  quantity: Quantity;
  amounts: Quote;
}

export type GetQuoteError =
  'INVALID_QUANTITY' | 'PRODUCT_NOT_FOUND' | 'OUT_OF_STOCK' | 'PERSISTENCE_ERROR';

/**
 * Calcula los montos de una compra para mostrarlos en el resumen.
 * Pipeline: validar cantidad → buscar producto → verificar stock → cotizar.
 */
export class GetQuoteUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly feeCalculator: FeeCalculator,
  ) {}

  execute(input: GetQuoteInput): AsyncResult<QuoteResult, GetQuoteError> {
    return andThenAsync(Quantity.create(input.quantity), async (quantity) =>
      andThen(await this.products.findById(input.productId), (product) =>
        // Chequeo informativo: la reserva atómica al pagar es la garantía real.
        product.hasStockFor(quantity)
          ? ok({
              productId: product.id,
              quantity,
              amounts: this.feeCalculator.quote(product.price, quantity),
            })
          : fail('OUT_OF_STOCK' as const),
      ),
    );
  }
}
