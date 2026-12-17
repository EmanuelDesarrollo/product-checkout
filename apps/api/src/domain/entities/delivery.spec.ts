import { fail, type Result } from '../../shared/result';
import { FeeCalculator } from '../services/fee-calculator';
import { DeliveryAddress } from '../value-objects/delivery-address';
import { Money } from '../value-objects/money';
import { Quantity } from '../value-objects/quantity';
import type { FinalTransactionStatus } from '../value-objects/transaction-status';
import { Customer } from './customer';
import { Delivery } from './delivery';
import { Transaction } from './transaction';

// Helper de test: desenvuelve un Result exitoso o hace fallar el test.
const unwrap = <T>(result: Result<T, unknown>): T => {
  if (!result.ok) throw new Error(`unexpected failure: ${String(result.error)}`);
  return result.value;
};

const CREATED_AT = new Date('2026-12-16T12:00:00.000Z');
const LATER = new Date('2026-12-16T12:00:05.000Z');

const quantity = unwrap(Quantity.create(1));
const transaction = Transaction.createPending({
  id: 'transaction-1',
  reference: 'REF-0001',
  productId: 'product-1',
  customerId: 'customer-1',
  quantity,
  amounts: new FeeCalculator({ baseFee: Money.zero(), deliveryFee: Money.zero() }).quote(
    unwrap(Money.fromCents(1_000)),
    quantity,
  ),
  now: CREATED_AT,
});
const customer = unwrap(
  Customer.create({
    id: 'customer-1',
    fullName: 'Jane Doe',
    email: 'jane@example.com',
    phone: '3001234567',
    createdAt: CREATED_AT,
  }),
);
const address = unwrap(
  DeliveryAddress.create({
    addressLine: 'Calle 10 # 20-30',
    city: 'Bogotá',
    region: 'Bogotá D.C.',
  }),
);

const pendingDelivery = () =>
  Delivery.createPending({ id: 'delivery-1', transaction, customer, address, now: CREATED_AT });

describe('Delivery', () => {
  describe('createPending', () => {
    it('takes the ids from the transaction and the recipient from the customer', () => {
      const delivery = pendingDelivery();

      expect(delivery.id).toBe('delivery-1');
      expect(delivery.transactionId).toBe('transaction-1');
      expect(delivery.customerId).toBe('customer-1');
      expect(delivery.productId).toBe('product-1');
      expect(delivery.quantity.value).toBe(1);
      expect(delivery.recipientName).toBe('Jane Doe');
      expect(delivery.phone).toBe('3001234567');
      expect(delivery.address.city).toBe('Bogotá');
      expect(delivery.status).toBe('PENDING');
      expect(delivery.createdAt).toBe(CREATED_AT);
      expect(delivery.updatedAt).toBe(CREATED_AT);
    });
  });

  describe('restore', () => {
    it('rebuilds a persisted delivery as is', () => {
      const original = pendingDelivery();
      const restored = Delivery.restore({
        id: original.id,
        transactionId: original.transactionId,
        customerId: original.customerId,
        productId: original.productId,
        quantity: original.quantity,
        recipientName: original.recipientName,
        phone: original.phone,
        address: original.address,
        status: 'ASSIGNED',
        createdAt: CREATED_AT,
        updatedAt: LATER,
      });

      expect(restored.status).toBe('ASSIGNED');
      expect(restored.updatedAt).toBe(LATER);
    });
  });

  describe('settle', () => {
    it('assigns the delivery when the payment is approved', () => {
      const pending = pendingDelivery();

      const settled = unwrap(pending.settle('APPROVED', LATER));

      expect(settled.status).toBe('ASSIGNED');
      expect(settled.updatedAt).toBe(LATER);
      expect(pending.status).toBe('PENDING');
    });

    it.each<FinalTransactionStatus>(['DECLINED', 'VOIDED', 'ERROR'])(
      'cancels the delivery when the payment ends as %p',
      (status) => {
        expect(unwrap(pendingDelivery().settle(status, LATER)).status).toBe('CANCELLED');
      },
    );

    it('cannot be settled twice', () => {
      const assigned = unwrap(pendingDelivery().settle('APPROVED', LATER));

      expect(assigned.settle('DECLINED', LATER)).toEqual(fail('INVALID_STATUS_TRANSITION'));
    });
  });
});
