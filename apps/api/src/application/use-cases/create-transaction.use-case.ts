import { Customer, type CustomerError } from '../../domain/entities/customer';
import { Delivery } from '../../domain/entities/delivery';
import { Transaction } from '../../domain/entities/transaction';
import type { Clock } from '../../domain/ports/clock';
import type { CustomerRepository } from '../../domain/ports/customer-repository';
import type { DeliveryRepository } from '../../domain/ports/delivery-repository';
import type { IdGenerator } from '../../domain/ports/id-generator';
import type { PaymentGateway } from '../../domain/ports/payment-gateway';
import type { ProductRepository } from '../../domain/ports/product-repository';
import type { TransactionRepository } from '../../domain/ports/transaction-repository';
import type { FeeCalculator } from '../../domain/services/fee-calculator';
import {
  DeliveryAddress,
  type DeliveryAddressError,
  type DeliveryAddressInput,
} from '../../domain/value-objects/delivery-address';
import { Quantity } from '../../domain/value-objects/quantity';
import {
  andThenAsync,
  type AsyncResult,
  combine,
  fail,
  mapAsync,
  ok,
  type Result,
} from '../../shared/result';
import type { SettlementError, TransactionSettlement } from '../services/transaction-settlement';

export interface CreateTransactionInput {
  /** UUID generado por el front; se usa como id y como referencia ante el proveedor. */
  idempotencyKey: string;
  productId: string;
  quantity: number;
  customer: { fullName: string; email: string; phone: string };
  delivery: DeliveryAddressInput;
  payment: {
    cardToken: string;
    installments: number;
    acceptanceToken: string;
    acceptPersonalAuth: string;
  };
}

export interface CreateTransactionOutput {
  transaction: Transaction;
  /** false cuando el Idempotency-Key ya existía: se devuelve la transacción previa (HTTP 200). */
  created: boolean;
}

export type CreateTransactionError =
  | 'INVALID_QUANTITY'
  | CustomerError
  | DeliveryAddressError
  | 'PRODUCT_NOT_FOUND'
  | 'OUT_OF_STOCK'
  | SettlementError;

interface ValidatedInput {
  quantity: Quantity;
  candidate: Customer;
  address: DeliveryAddress;
}

/**
 * Crea la transacción y cobra con el proveedor. Pipeline:
 * 1. Idempotencia: si el Idempotency-Key ya existe, devuelve esa transacción sin cobrar.
 * 2. Valida cantidad, cliente y dirección.
 * 3. Busca el producto y calcula los montos en el backend.
 * 4. Reutiliza el cliente por email o lo registra.
 * 5. Reserva el stock de forma atómica.
 * 6. Guarda la transacción en PENDING y su entrega en PENDING.
 * 7. Cobra: si el proveedor ya da un estado final se liquida; si no, queda PENDING
 *    con el id del proveedor para el polling. Si el proveedor falla, queda en ERROR.
 */
export class CreateTransactionUseCase {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly products: ProductRepository,
    private readonly customers: CustomerRepository,
    private readonly deliveries: DeliveryRepository,
    private readonly paymentGateway: PaymentGateway,
    private readonly settlement: TransactionSettlement,
    private readonly feeCalculator: FeeCalculator,
    private readonly idGenerator: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    input: CreateTransactionInput,
  ): AsyncResult<CreateTransactionOutput, CreateTransactionError> {
    const existing = await this.transactions.findById(input.idempotencyKey);
    if (existing.ok) return ok({ transaction: existing.value, created: false });
    if (existing.error !== 'TRANSACTION_NOT_FOUND') return existing;

    const validated = this.validate(input);
    if (!validated.ok) return validated;
    const { quantity, candidate, address } = validated.value;

    const product = await this.products.findById(input.productId);
    if (!product.ok) return product;
    const amounts = this.feeCalculator.quote(product.value.price, quantity);

    const customer = await this.findOrRegisterCustomer(candidate);
    if (!customer.ok) return customer;

    const reserved = await this.products.reserveStock(input.productId, quantity);
    if (!reserved.ok) return reserved;

    const now = this.clock.now();
    const transaction = Transaction.createPending({
      id: input.idempotencyKey,
      reference: input.idempotencyKey,
      productId: input.productId,
      customerId: customer.value.id,
      quantity,
      amounts,
      now,
    });

    const stored = await this.transactions.create(transaction);
    if (!stored.ok) {
      // Sin transacción guardada no debe quedar stock reservado.
      await this.products.releaseStock(input.productId, quantity);
      // Variable local para que TypeScript reduzca el tipo del error en cada rama.
      const error = stored.error;
      if (error !== 'DUPLICATED_REQUEST') return fail(error);
      // Otra petición con la misma llave ganó la carrera: se responde con la suya.
      return mapAsync(this.transactions.findById(input.idempotencyKey), (previous) => ({
        transaction: previous,
        created: false,
      }));
    }

    const delivery = Delivery.createPending({
      // Relación 1:1: la entrega comparte el id de su transacción. Así el front conoce
      // el id de la entrega sin consultas extra (GET /deliveries/:id con el mismo id).
      id: transaction.id,
      transaction,
      customer: customer.value,
      address,
      now,
    });
    const deliveryStored = await this.deliveries.create(delivery);
    if (!deliveryStored.ok) {
      await this.abort(transaction);
      return deliveryStored;
    }

    return mapAsync(this.charge(transaction, customer.value, input.payment), (charged) => ({
      transaction: charged,
      created: true,
    }));
  }

  /** Valida las entradas independientes; devuelve el primer error en orden de lectura. */
  private validate(input: CreateTransactionInput): Result<ValidatedInput, CreateTransactionError> {
    const validated = combine([
      Quantity.create(input.quantity),
      Customer.create({
        id: this.idGenerator.generate(),
        ...input.customer,
        createdAt: this.clock.now(),
      }),
      DeliveryAddress.create(input.delivery),
    ]);
    return validated.ok
      ? ok({
          quantity: validated.value[0],
          candidate: validated.value[1],
          address: validated.value[2],
        })
      : validated;
  }

  /** Si el email ya existe se reutiliza el cliente registrado; si no, se guarda el nuevo. */
  private async findOrRegisterCustomer(
    candidate: Customer,
  ): AsyncResult<Customer, 'PERSISTENCE_ERROR'> {
    return andThenAsync(await this.customers.findByEmail(candidate.email), async (found) =>
      found ? ok(found) : mapAsync(this.customers.save(candidate), () => candidate),
    );
  }

  private async charge(
    transaction: Transaction,
    customer: Customer,
    payment: CreateTransactionInput['payment'],
  ): AsyncResult<Transaction, SettlementError> {
    const charge = await this.paymentGateway.createCardTransaction({
      reference: transaction.reference,
      // El monto siempre sale del cálculo del backend, nunca del front.
      amount: transaction.amounts.total,
      customerEmail: customer.email,
      cardToken: payment.cardToken,
      installments: payment.installments,
      acceptanceToken: payment.acceptanceToken,
      personalAuthToken: payment.acceptPersonalAuth,
    });

    if (!charge.ok) {
      return this.settlement.settle(transaction, {
        status: 'ERROR',
        message: 'Payment provider request failed',
      });
    }

    if (charge.value.status !== 'PENDING') {
      return this.settlement.settle(transaction, charge.value);
    }

    // Cobro en curso: se guarda el id del proveedor para consultar luego por polling.
    return andThenAsync(
      transaction.attachProviderTransaction(charge.value.providerTransactionId, this.clock.now()),
      (attached) => mapAsync(this.transactions.updateIfPending(attached), () => attached),
    );
  }

  /**
   * Compensación cuando no se pudo guardar la entrega: la transacción queda en ERROR
   * y se devuelve el stock. Es best effort: el error original es el que se reporta.
   */
  private async abort(transaction: Transaction): Promise<void> {
    const failed = transaction.resolve(
      { status: 'ERROR', message: 'Delivery could not be registered' },
      this.clock.now(),
    );
    await andThenAsync(failed, (errored) => this.transactions.updateIfPending(errored));
    await this.products.releaseStock(transaction.productId, transaction.quantity);
  }
}
