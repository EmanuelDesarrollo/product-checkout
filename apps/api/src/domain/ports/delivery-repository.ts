import type { AsyncResult } from '../../shared/result';
import type { Delivery } from '../entities/delivery';

/** Puerto de persistencia de entregas. */
export interface DeliveryRepository {
  create(delivery: Delivery): AsyncResult<void, 'PERSISTENCE_ERROR'>;

  findById(id: string): AsyncResult<Delivery, 'DELIVERY_NOT_FOUND' | 'PERSISTENCE_ERROR'>;

  findByTransactionId(
    transactionId: string,
  ): AsyncResult<Delivery, 'DELIVERY_NOT_FOUND' | 'PERSISTENCE_ERROR'>;

  /** Igual que en transacciones: solo actualiza si la entrega sigue en PENDING. */
  updateIfPending(
    delivery: Delivery,
  ): AsyncResult<void, 'INVALID_STATUS_TRANSITION' | 'PERSISTENCE_ERROR'>;
}
