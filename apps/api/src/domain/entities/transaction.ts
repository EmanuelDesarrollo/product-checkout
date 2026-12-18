import { fail, ok, type Result } from '../../shared/result';
import type { Quote } from '../services/fee-calculator';
import type { Quantity } from '../value-objects/quantity';
import {
  canTransition,
  isFinalStatus,
  type TransactionStatus,
} from '../value-objects/transaction-status';

export interface TransactionProps {
  /** Coincide con el Idempotency-Key enviado por el front. */
  id: string;
  /** Referencia única que se envía al proveedor y forma parte de la firma de integridad. */
  reference: string;
  productId: string;
  customerId: string;
  quantity: Quantity;
  /** Montos calculados por el backend con FeeCalculator al crear la transacción. */
  amounts: Quote;
  status: TransactionStatus;
  providerTransactionId?: string;
  providerStatusMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreatePendingInput {
  id: string;
  reference: string;
  productId: string;
  customerId: string;
  quantity: Quantity;
  amounts: Quote;
  now: Date;
}

/** Resultado reportado por el proveedor de pagos, ya traducido a tipos del dominio. */
export interface PaymentOutcome {
  status: TransactionStatus;
  providerTransactionId?: string;
  message?: string;
}

/**
 * Transacción de pago. Es inmutable: cada cambio devuelve una instancia nueva,
 * y los cambios de estado pasan siempre por la regla canTransition.
 */
export class Transaction {
  private constructor(private readonly props: Readonly<TransactionProps>) {}

  /** Toda transacción nace en PENDING, antes de llamar al proveedor. */
  static createPending(input: CreatePendingInput): Transaction {
    const { now, ...rest } = input;
    return new Transaction({ ...rest, status: 'PENDING', createdAt: now, updatedAt: now });
  }

  /** Reconstruye una transacción ya persistida (los campos llegan validados por el mapper). */
  static restore(props: TransactionProps): Transaction {
    return new Transaction({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get reference(): string {
    return this.props.reference;
  }
  get productId(): string {
    return this.props.productId;
  }
  get customerId(): string {
    return this.props.customerId;
  }
  get quantity(): Quantity {
    return this.props.quantity;
  }
  get amounts(): Quote {
    return this.props.amounts;
  }
  get status(): TransactionStatus {
    return this.props.status;
  }
  get providerTransactionId(): string | undefined {
    return this.props.providerTransactionId;
  }
  get providerStatusMessage(): string | undefined {
    return this.props.providerStatusMessage;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  get isFinal(): boolean {
    return isFinalStatus(this.props.status);
  }

  /**
   * Guarda el id que asignó el proveedor cuando el cobro sigue en curso.
   * Ese id es necesario para consultar luego el estado final (polling).
   */
  attachProviderTransaction(
    providerTransactionId: string,
    now: Date,
  ): Result<Transaction, 'INVALID_STATUS_TRANSITION'> {
    if (this.isFinal) return fail('INVALID_STATUS_TRANSITION');
    return ok(new Transaction({ ...this.props, providerTransactionId, updatedAt: now }));
  }

  /**
   * Aplica el estado final informado por el proveedor.
   * Falla si la transacción ya era final o si el estado nuevo no es final:
   * así los efectos secundarios (entrega, stock) solo se disparan una vez.
   */
  resolve(outcome: PaymentOutcome, now: Date): Result<Transaction, 'INVALID_STATUS_TRANSITION'> {
    if (!canTransition(this.props.status, outcome.status)) {
      return fail('INVALID_STATUS_TRANSITION');
    }
    return ok(
      new Transaction({
        ...this.props,
        status: outcome.status,
        providerTransactionId: outcome.providerTransactionId ?? this.props.providerTransactionId,
        providerStatusMessage: outcome.message,
        updatedAt: now,
      }),
    );
  }
}
