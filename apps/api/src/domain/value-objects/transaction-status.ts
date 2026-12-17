import { fail, ok, type Result } from '../../shared/result';

export const TRANSACTION_STATUSES = ['PENDING', 'APPROVED', 'DECLINED', 'VOIDED', 'ERROR'] as const;

export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

/** Estados finales: una vez alcanzados, la transacción ya no cambia. */
export type FinalTransactionStatus = Exclude<TransactionStatus, 'PENDING'>;

export const isFinalStatus = (status: TransactionStatus): status is FinalTransactionStatus =>
  status !== 'PENDING';

/**
 * Regla de transición: solo se puede pasar de PENDING a un estado final.
 * Esto garantiza que los efectos secundarios (entrega, stock) se apliquen una sola vez.
 */
export const canTransition = (from: TransactionStatus, to: TransactionStatus): boolean =>
  from === 'PENDING' && isFinalStatus(to);

/**
 * Indica si el estado final obliga a devolver el stock reservado al crear la transacción.
 * Solo APPROVED conserva la reserva (el producto se entrega al cliente).
 */
export const releasesReservedStock = (status: FinalTransactionStatus): boolean =>
  status !== 'APPROVED';

/** Valida un string externo (p. ej. leído de la base de datos) como estado conocido. */
export const parseTransactionStatus = (
  raw: string,
): Result<TransactionStatus, 'INVALID_TRANSACTION_STATUS'> =>
  (TRANSACTION_STATUSES as readonly string[]).includes(raw)
    ? ok(raw as TransactionStatus)
    : fail('INVALID_TRANSACTION_STATUS');
