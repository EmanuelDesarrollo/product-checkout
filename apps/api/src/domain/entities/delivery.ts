import { fail, ok, type Result } from '../../shared/result';
import type { DeliveryAddress } from '../value-objects/delivery-address';
import type { Quantity } from '../value-objects/quantity';
import {
  type FinalTransactionStatus,
  releasesReservedStock,
} from '../value-objects/transaction-status';
import type { Customer } from './customer';
import type { Transaction } from './transaction';

/**
 * PENDING: creada junto con la transacción, a la espera del pago.
 * ASSIGNED: pago aprobado, el producto queda asignado al cliente.
 * CANCELLED: el pago no se completó (DECLINED, VOIDED o ERROR).
 */
export type DeliveryStatus = 'PENDING' | 'ASSIGNED' | 'CANCELLED';

export interface DeliveryProps {
  id: string;
  transactionId: string;
  customerId: string;
  productId: string;
  quantity: Quantity;
  recipientName: string;
  phone: string;
  address: DeliveryAddress;
  status: DeliveryStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreatePendingDeliveryInput {
  id: string;
  transaction: Transaction;
  customer: Customer;
  address: DeliveryAddress;
  now: Date;
}

/**
 * Entrega del producto. Se crea al mismo tiempo que la transacción porque la
 * dirección solo llega en ese momento, y se liquida cuando el pago termina.
 */
export class Delivery {
  private constructor(private readonly props: Readonly<DeliveryProps>) {}

  /** El destinatario es el cliente que compra: su nombre y teléfono ya vienen validados. */
  static createPending(input: CreatePendingDeliveryInput): Delivery {
    const { transaction, customer, address, now } = input;
    return new Delivery({
      id: input.id,
      transactionId: transaction.id,
      customerId: customer.id,
      productId: transaction.productId,
      quantity: transaction.quantity,
      recipientName: customer.fullName,
      phone: customer.phone,
      address,
      status: 'PENDING',
      createdAt: now,
      updatedAt: now,
    });
  }

  /** Reconstruye una entrega ya persistida (los campos llegan validados por el mapper). */
  static restore(props: DeliveryProps): Delivery {
    return new Delivery({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get transactionId(): string {
    return this.props.transactionId;
  }
  get customerId(): string {
    return this.props.customerId;
  }
  get productId(): string {
    return this.props.productId;
  }
  get quantity(): Quantity {
    return this.props.quantity;
  }
  get recipientName(): string {
    return this.props.recipientName;
  }
  get phone(): string {
    return this.props.phone;
  }
  get address(): DeliveryAddress {
    return this.props.address;
  }
  get status(): DeliveryStatus {
    return this.props.status;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  /**
   * Liquida la entrega según el estado final del pago: APPROVED la asigna y
   * cualquier otro estado final la cancela. Solo es posible desde PENDING.
   */
  settle(
    paymentStatus: FinalTransactionStatus,
    now: Date,
  ): Result<Delivery, 'INVALID_STATUS_TRANSITION'> {
    if (this.props.status !== 'PENDING') return fail('INVALID_STATUS_TRANSITION');
    const status: DeliveryStatus = releasesReservedStock(paymentStatus) ? 'CANCELLED' : 'ASSIGNED';
    return ok(new Delivery({ ...this.props, status, updatedAt: now }));
  }
}
