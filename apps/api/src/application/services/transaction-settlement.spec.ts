import type { Transaction } from '../../domain/entities/transaction';
import type { TransactionRepository } from '../../domain/ports/transaction-repository';
import type { FinalTransactionStatus } from '../../domain/value-objects/transaction-status';
import { InMemoryDeliveryRepository } from '../../infrastructure/persistence/in-memory/in-memory-delivery.repository';
import { InMemoryProductRepository } from '../../infrastructure/persistence/in-memory/in-memory-product.repository';
import { InMemoryTransactionRepository } from '../../infrastructure/persistence/in-memory/in-memory-transaction.repository';
import { fail } from '../../shared/result';
import { FixedClock } from '../../testing/fixed-clock';
import {
  aPendingDelivery,
  aPendingTransaction,
  aProduct,
  FIXED_NOW,
  quantity,
} from '../../testing/fixtures';
import { unwrap } from '../../testing/unwrap';
import { TransactionSettlement } from './transaction-settlement';

const SETTLED_AT = new Date('2026-12-16T12:01:00.000Z');

/** Escenario típico: 2 unidades ya reservadas (stock restante 3) y entrega en PENDING. */
const setup = (
  options: { withDelivery?: boolean; withProduct?: boolean; stored?: Transaction } = {},
) => {
  const transaction = unwrap(
    aPendingTransaction({ quantity: quantity(2) }).attachProviderTransaction('p-1', FIXED_NOW),
  );
  const transactions = new InMemoryTransactionRepository([options.stored ?? transaction]);
  const deliveries = new InMemoryDeliveryRepository(
    options.withDelivery === false ? [] : [aPendingDelivery({ transaction })],
  );
  const products = new InMemoryProductRepository(
    options.withProduct === false ? [] : [aProduct({ stock: 3 })],
  );
  const settlement = new TransactionSettlement(
    transactions,
    deliveries,
    products,
    new FixedClock(SETTLED_AT),
  );
  return { transaction, transactions, deliveries, products, settlement };
};

const stockOf = async (products: InMemoryProductRepository) =>
  unwrap(await products.findById('product-1')).stock;

const deliveryStatusOf = async (deliveries: InMemoryDeliveryRepository) =>
  unwrap(await deliveries.findByTransactionId('transaction-1')).status;

describe('TransactionSettlement', () => {
  it('approves: saves the transaction, assigns the delivery and keeps the stock reserved', async () => {
    const { transaction, transactions, deliveries, products, settlement } = setup();

    const settled = unwrap(
      await settlement.settle(transaction, { status: 'APPROVED', message: 'ok' }),
    );

    expect(settled.status).toBe('APPROVED');
    expect(settled.updatedAt).toBe(SETTLED_AT);
    expect(unwrap(await transactions.findById('transaction-1')).status).toBe('APPROVED');
    expect(await deliveryStatusOf(deliveries)).toBe('ASSIGNED');
    expect(await stockOf(products)).toBe(3);
  });

  it.each<FinalTransactionStatus>(['DECLINED', 'VOIDED', 'ERROR'])(
    '%p: cancels the delivery and releases the reserved stock',
    async (status) => {
      const { transaction, deliveries, products, settlement } = setup();

      expect(unwrap(await settlement.settle(transaction, { status })).status).toBe(status);
      expect(await deliveryStatusOf(deliveries)).toBe('CANCELLED');
      expect(await stockOf(products)).toBe(5);
    },
  );

  it('rejects a non final outcome without touching anything', async () => {
    const { transaction, transactions, products, settlement } = setup();

    expect(await settlement.settle(transaction, { status: 'PENDING' })).toEqual(
      fail('INVALID_STATUS_TRANSITION'),
    );
    expect(unwrap(await transactions.findById('transaction-1')).status).toBe('PENDING');
    expect(await stockOf(products)).toBe(3);
  });

  it('rejects a transaction instance that is already final', async () => {
    const { transaction, settlement } = setup();
    const approved = unwrap(transaction.resolve({ status: 'APPROVED' }, FIXED_NOW));

    expect(await settlement.settle(approved, { status: 'DECLINED' })).toEqual(
      fail('INVALID_STATUS_TRANSITION'),
    );
  });

  it('returns the stored result without repeating side effects when another request settled first', async () => {
    // Lo guardado ya es APPROVED, pero esta petición aún tiene la instancia PENDING.
    const pending = unwrap(
      aPendingTransaction({ quantity: quantity(2) }).attachProviderTransaction('p-1', FIXED_NOW),
    );
    const alreadyApproved = unwrap(pending.resolve({ status: 'APPROVED' }, FIXED_NOW));
    const { deliveries, products, settlement } = setup({ stored: alreadyApproved });

    const result = unwrap(await settlement.settle(pending, { status: 'DECLINED' }));

    expect(result.status).toBe('APPROVED');
    expect(await deliveryStatusOf(deliveries)).toBe('PENDING');
    expect(await stockOf(products)).toBe(3);
  });

  it('propagates a persistence failure when saving the transaction', async () => {
    const { transaction, deliveries, products } = setup();
    const failingTransactions = {
      updateIfPending: jest.fn().mockResolvedValue(fail('PERSISTENCE_ERROR')),
    } as unknown as TransactionRepository;
    const settlement = new TransactionSettlement(
      failingTransactions,
      deliveries,
      products,
      new FixedClock(),
    );

    expect(await settlement.settle(transaction, { status: 'APPROVED' })).toEqual(
      fail('PERSISTENCE_ERROR'),
    );
  });

  it('fails when the transaction has no delivery', async () => {
    const { transaction, settlement } = setup({ withDelivery: false });

    expect(await settlement.settle(transaction, { status: 'APPROVED' })).toEqual(
      fail('DELIVERY_NOT_FOUND'),
    );
  });

  it('fails when the product to release no longer exists', async () => {
    const { transaction, settlement } = setup({ withProduct: false });

    expect(await settlement.settle(transaction, { status: 'DECLINED' })).toEqual(
      fail('PRODUCT_NOT_FOUND'),
    );
  });
});
