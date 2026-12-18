import type { Delivery } from '../../domain/entities/delivery';
import type { DeliveryRepository } from '../../domain/ports/delivery-repository';
import type { AsyncResult } from '../../shared/result';

export type GetDeliveryError = 'DELIVERY_NOT_FOUND' | 'PERSISTENCE_ERROR';

/** Datos de una entrega y su estado (PENDING, ASSIGNED o CANCELLED). */
export class GetDeliveryUseCase {
  constructor(private readonly deliveries: DeliveryRepository) {}

  execute(deliveryId: string): AsyncResult<Delivery, GetDeliveryError> {
    return this.deliveries.findById(deliveryId);
  }
}
