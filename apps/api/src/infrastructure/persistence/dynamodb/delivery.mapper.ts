import { Delivery, type DeliveryStatus } from '../../../domain/entities/delivery';
import { DeliveryAddress } from '../../../domain/value-objects/delivery-address';
import { Quantity } from '../../../domain/value-objects/quantity';
import { combine, fail, ok, type Result } from '../../../shared/result';

/** Forma del item en la tabla deliveries. El GSI transactionId-index usa transactionId. */
export interface DeliveryItem {
  id: string;
  transactionId: string;
  customerId: string;
  productId: string;
  quantity: number;
  recipientName: string;
  phone: string;
  addressLine: string;
  city: string;
  region: string;
  postalCode?: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

const DELIVERY_STATUSES: readonly string[] = ['PENDING', 'ASSIGNED', 'CANCELLED'];

export const toDeliveryItem = (delivery: Delivery): DeliveryItem => ({
  id: delivery.id,
  transactionId: delivery.transactionId,
  customerId: delivery.customerId,
  productId: delivery.productId,
  quantity: delivery.quantity.value,
  recipientName: delivery.recipientName,
  phone: delivery.phone,
  addressLine: delivery.address.addressLine,
  city: delivery.address.city,
  region: delivery.address.region,
  postalCode: delivery.address.postalCode,
  status: delivery.status,
  createdAt: delivery.createdAt.toISOString(),
  updatedAt: delivery.updatedAt.toISOString(),
});

/** Reconstruye la entrega validando la cantidad, la dirección y el estado guardados. */
export const fromDeliveryItem = (item: DeliveryItem): Result<Delivery, 'PERSISTENCE_ERROR'> => {
  if (!DELIVERY_STATUSES.includes(item.status)) return fail('PERSISTENCE_ERROR');

  const parts = combine([
    Quantity.create(item.quantity),
    DeliveryAddress.create({
      addressLine: item.addressLine,
      city: item.city,
      region: item.region,
      postalCode: item.postalCode,
    }),
  ]);
  if (!parts.ok) return fail('PERSISTENCE_ERROR');

  const [quantity, address] = parts.value;
  return ok(
    Delivery.restore({
      id: item.id,
      transactionId: item.transactionId,
      customerId: item.customerId,
      productId: item.productId,
      quantity,
      recipientName: item.recipientName,
      phone: item.phone,
      address,
      status: item.status as DeliveryStatus,
      createdAt: new Date(item.createdAt),
      updatedAt: new Date(item.updatedAt),
    }),
  );
};
