import {
  TRANSACTION_STATUSES,
  type TransactionStatus,
} from '../../domain/value-objects/transaction-status';

/**
 * Traduce el estado que reporta el proveedor a nuestro TransactionStatus.
 * Hoy los nombres coinciden, pero el mapeo explícito aísla al dominio de cambios
 * del proveedor. Un estado desconocido se trata como ERROR: es un estado final
 * que libera el stock, en vez de dejar la transacción colgada en PENDING.
 */
export const mapProviderStatus = (raw: string): TransactionStatus =>
  (TRANSACTION_STATUSES as readonly string[]).includes(raw) ? (raw as TransactionStatus) : 'ERROR';
