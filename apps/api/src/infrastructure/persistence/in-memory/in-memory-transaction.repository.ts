import type { Transaction } from '../../../domain/entities/transaction';
import type { TransactionRepository } from '../../../domain/ports/transaction-repository';
import { type AsyncResult, fail, ok } from '../../../shared/result';

/**
 * Adaptador en memoria de TransactionRepository, para tests y desarrollo local.
 * Reproduce las dos condiciones que en DynamoDB se expresan con escrituras condicionales:
 * - create: attribute_not_exists(id)  → idempotencia.
 * - updateIfPending: status = PENDING → transición de estado única.
 */
export class InMemoryTransactionRepository implements TransactionRepository {
  private readonly transactions = new Map<string, Transaction>();

  constructor(initialTransactions: Transaction[] = []) {
    initialTransactions.forEach((transaction) =>
      this.transactions.set(transaction.id, transaction),
    );
  }

  async create(
    transaction: Transaction,
  ): AsyncResult<void, 'DUPLICATED_REQUEST' | 'PERSISTENCE_ERROR'> {
    if (this.transactions.has(transaction.id)) return fail('DUPLICATED_REQUEST');
    this.transactions.set(transaction.id, transaction);
    return ok(undefined);
  }

  async findById(
    id: string,
  ): AsyncResult<Transaction, 'TRANSACTION_NOT_FOUND' | 'PERSISTENCE_ERROR'> {
    const transaction = this.transactions.get(id);
    return transaction ? ok(transaction) : fail('TRANSACTION_NOT_FOUND');
  }

  async updateIfPending(
    transaction: Transaction,
  ): AsyncResult<void, 'INVALID_STATUS_TRANSITION' | 'PERSISTENCE_ERROR'> {
    // La condición se evalúa sobre lo que está guardado, no sobre la instancia recibida.
    // Igual que en DynamoDB, si el registro no existe la condición tampoco se cumple.
    const stored = this.transactions.get(transaction.id);
    if (stored?.status !== 'PENDING') return fail('INVALID_STATUS_TRANSITION');
    this.transactions.set(transaction.id, transaction);
    return ok(undefined);
  }
}
