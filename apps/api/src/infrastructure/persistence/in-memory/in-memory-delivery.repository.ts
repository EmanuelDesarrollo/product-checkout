import type { Delivery } from '../../../domain/entities/delivery';
import type { DeliveryRepository } from '../../../domain/ports/delivery-repository';
import { type AsyncResult, fail, ok } from '../../../shared/result';

/** Adaptador en memoria de DeliveryRepository, para tests y desarrollo local. */
export class InMemoryDeliveryRepository implements DeliveryRepository {
  private readonly deliveries = new Map<string, Delivery>();

  constructor(initialDeliveries: Delivery[] = []) {
    initialDeliveries.forEach((delivery) => this.deliveries.set(delivery.id, delivery));
  }

  async create(delivery: Delivery): AsyncResult<void, 'PERSISTENCE_ERROR'> {
    this.deliveries.set(delivery.id, delivery);
    return ok(undefined);
  }

  async findById(id: string): AsyncResult<Delivery, 'DELIVERY_NOT_FOUND' | 'PERSISTENCE_ERROR'> {
    const delivery = this.deliveries.get(id);
    return delivery ? ok(delivery) : fail('DELIVERY_NOT_FOUND');
  }

  async findByTransactionId(
    transactionId: string,
  ): AsyncResult<Delivery, 'DELIVERY_NOT_FOUND' | 'PERSISTENCE_ERROR'> {
    // Recorrido lineal: suficiente en memoria. En DynamoDB se usa el GSI transactionId-index.
    const delivery = [...this.deliveries.values()].find(
      (candidate) => candidate.transactionId === transactionId,
    );
    return delivery ? ok(delivery) : fail('DELIVERY_NOT_FOUND');
  }

  async updateIfPending(
    delivery: Delivery,
  ): AsyncResult<void, 'INVALID_STATUS_TRANSITION' | 'PERSISTENCE_ERROR'> {
    const stored = this.deliveries.get(delivery.id);
    if (stored?.status !== 'PENDING') return fail('INVALID_STATUS_TRANSITION');
    this.deliveries.set(delivery.id, delivery);
    return ok(undefined);
  }
}
