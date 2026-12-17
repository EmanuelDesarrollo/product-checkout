import type { AsyncResult } from '../../shared/result';
import type { Transaction } from '../entities/transaction';

/** Puerto de persistencia de transacciones. */
export interface TransactionRepository {
  /**
   * Inserta la transacción solo si su id (el Idempotency-Key) no existe.
   * Si ya existe falla con DUPLICATED_REQUEST, y el caso de uso devuelve la existente.
   */
  create(transaction: Transaction): AsyncResult<void, 'DUPLICATED_REQUEST' | 'PERSISTENCE_ERROR'>;

  findById(id: string): AsyncResult<Transaction, 'TRANSACTION_NOT_FOUND' | 'PERSISTENCE_ERROR'>;

  /**
   * Guarda los cambios solo si el registro sigue en PENDING (actualización condicional).
   * Si otro proceso ya lo resolvió, falla con INVALID_STATUS_TRANSITION: así los
   * efectos secundarios no se aplican dos veces aunque haya peticiones concurrentes.
   */
  updateIfPending(
    transaction: Transaction,
  ): AsyncResult<void, 'INVALID_STATUS_TRANSITION' | 'PERSISTENCE_ERROR'>;
}
