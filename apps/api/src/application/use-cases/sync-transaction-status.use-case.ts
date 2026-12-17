import type { Transaction } from '../../domain/entities/transaction';
import type { PaymentGateway } from '../../domain/ports/payment-gateway';
import type { TransactionRepository } from '../../domain/ports/transaction-repository';
import { andThenAsync, type AsyncResult, ok } from '../../shared/result';
import type { SettlementError, TransactionSettlement } from '../services/transaction-settlement';

export type SyncTransactionStatusError = SettlementError;

/**
 * Estado actual de una transacción (GET /transactions/:id, consultado por polling).
 * Si sigue PENDING, pregunta al proveedor y, si ya hay estado final, la liquida.
 */
export class SyncTransactionStatusUseCase {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly paymentGateway: PaymentGateway,
    private readonly settlement: TransactionSettlement,
  ) {}

  async execute(transactionId: string): AsyncResult<Transaction, SyncTransactionStatusError> {
    return andThenAsync(await this.transactions.findById(transactionId), (transaction) =>
      this.syncIfPending(transaction),
    );
  }

  private async syncIfPending(
    transaction: Transaction,
  ): AsyncResult<Transaction, SyncTransactionStatusError> {
    // Ya final, o el cobro aún no tiene id del proveedor: no hay nada que consultar.
    if (transaction.isFinal || !transaction.providerTransactionId) return ok(transaction);

    const outcome = await this.paymentGateway.getTransactionStatus(
      transaction.providerTransactionId,
    );
    // Un fallo puntual del proveedor no rompe el polling: se responde el estado
    // guardado (PENDING) y el front vuelve a consultar en el siguiente intento.
    if (!outcome.ok || outcome.value.status === 'PENDING') return ok(transaction);

    return this.settlement.settle(transaction, outcome.value);
  }
}
