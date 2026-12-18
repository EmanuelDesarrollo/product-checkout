import type { PaymentOutcome, Transaction } from '../../domain/entities/transaction';
import type { Clock } from '../../domain/ports/clock';
import type { DeliveryRepository } from '../../domain/ports/delivery-repository';
import type { ProductRepository } from '../../domain/ports/product-repository';
import type { TransactionRepository } from '../../domain/ports/transaction-repository';
import {
  type FinalTransactionStatus,
  isFinalStatus,
  releasesReservedStock,
} from '../../domain/value-objects/transaction-status';
import { andThen, andThenAsync, type AsyncResult, fail, mapAsync, ok } from '../../shared/result';

export type SettlementError =
  | 'INVALID_STATUS_TRANSITION'
  | 'TRANSACTION_NOT_FOUND'
  | 'DELIVERY_NOT_FOUND'
  | 'PRODUCT_NOT_FOUND'
  | 'PERSISTENCE_ERROR';

/**
 * Liquida una transacción con el estado final informado por el proveedor.
 * La usan CreateTransaction (respuesta inmediata) y SyncTransactionStatus (polling),
 * así la regla de liquidación vive en un solo lugar.
 *
 * Pasos: resolver la transacción → guardarla solo si seguía PENDING → liquidar la
 * entrega → devolver el stock si el pago no se completó.
 *
 * Solo quien gana la actualización condicional aplica los efectos secundarios: si dos
 * peticiones liquidan a la vez, la segunda recibe la transacción ya guardada y no
 * repite la entrega ni la devolución de stock.
 */
export class TransactionSettlement {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly deliveries: DeliveryRepository,
    private readonly products: ProductRepository,
    private readonly clock: Clock,
  ) {}

  async settle(
    transaction: Transaction,
    outcome: PaymentOutcome,
  ): AsyncResult<Transaction, SettlementError> {
    // Guard de tipo: a partir de aquí el estado queda tipado como final.
    const finalStatus = outcome.status;
    if (!isFinalStatus(finalStatus)) return fail('INVALID_STATUS_TRANSITION');

    const resolved = transaction.resolve(outcome, this.clock.now());
    if (!resolved.ok) return resolved;

    const saved = await this.transactions.updateIfPending(resolved.value);
    if (!saved.ok) {
      // Otra petición liquidó primero: se devuelve lo guardado sin repetir efectos.
      return saved.error === 'INVALID_STATUS_TRANSITION'
        ? this.transactions.findById(transaction.id)
        : saved;
    }

    const effects = await andThenAsync(this.settleDelivery(transaction.id, finalStatus), () =>
      this.releaseStockIfNeeded(transaction, finalStatus),
    );
    return mapAsync(effects, () => resolved.value);
  }

  /** Pasa la entrega a ASSIGNED o CANCELLED según el estado final del pago. */
  private async settleDelivery(
    transactionId: string,
    status: FinalTransactionStatus,
  ): AsyncResult<void, 'DELIVERY_NOT_FOUND' | 'INVALID_STATUS_TRANSITION' | 'PERSISTENCE_ERROR'> {
    const settled = andThen(await this.deliveries.findByTransactionId(transactionId), (delivery) =>
      delivery.settle(status, this.clock.now()),
    );
    return andThenAsync(settled, (delivery) => this.deliveries.updateIfPending(delivery));
  }

  /** Devuelve al inventario lo reservado si el pago no se completó. */
  private async releaseStockIfNeeded(
    transaction: Transaction,
    status: FinalTransactionStatus,
  ): AsyncResult<void, 'PRODUCT_NOT_FOUND' | 'PERSISTENCE_ERROR'> {
    if (!releasesReservedStock(status)) return ok(undefined);
    return this.products.releaseStock(transaction.productId, transaction.quantity);
  }
}
