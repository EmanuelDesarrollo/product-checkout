import { fail, type Result } from '../../shared/result';
import { FeeCalculator } from '../services/fee-calculator';
import { Money } from '../value-objects/money';
import { Quantity } from '../value-objects/quantity';
import type { FinalTransactionStatus } from '../value-objects/transaction-status';
import { type CreatePendingInput, Transaction } from './transaction';

// Helper de test: desenvuelve un Result exitoso o hace fallar el test.
const unwrap = <T>(result: Result<T, unknown>): T => {
  if (!result.ok) throw new Error(`unexpected failure: ${String(result.error)}`);
  return result.value;
};

const CREATED_AT = new Date('2026-12-16T12:00:00.000Z');
const LATER = new Date('2026-12-16T12:00:05.000Z');

const quantity = unwrap(Quantity.create(2));
const amounts = new FeeCalculator({
  baseFee: unwrap(Money.fromCents(300_000)),
  deliveryFee: unwrap(Money.fromCents(1_000_000)),
}).quote(unwrap(Money.fromCents(5_000_000)), quantity);

const pendingInput: CreatePendingInput = {
  id: '6f1c1d2e-0000-4000-8000-000000000001',
  reference: 'REF-0001',
  productId: 'product-1',
  customerId: 'customer-1',
  quantity,
  amounts,
  now: CREATED_AT,
};

const FINAL_STATUSES: FinalTransactionStatus[] = ['APPROVED', 'DECLINED', 'VOIDED', 'ERROR'];

describe('Transaction', () => {
  describe('createPending', () => {
    it('starts in PENDING with the backend computed amounts', () => {
      const transaction = Transaction.createPending(pendingInput);

      expect(transaction.id).toBe(pendingInput.id);
      expect(transaction.reference).toBe('REF-0001');
      expect(transaction.productId).toBe('product-1');
      expect(transaction.customerId).toBe('customer-1');
      expect(transaction.quantity.value).toBe(2);
      expect(transaction.amounts.total.cents).toBe(11_300_000);
      expect(transaction.status).toBe('PENDING');
      expect(transaction.isFinal).toBe(false);
      expect(transaction.providerTransactionId).toBeUndefined();
      expect(transaction.providerStatusMessage).toBeUndefined();
      expect(transaction.createdAt).toBe(CREATED_AT);
      expect(transaction.updatedAt).toBe(CREATED_AT);
    });
  });

  describe('restore', () => {
    it('rebuilds a persisted transaction as is', () => {
      const transaction = Transaction.restore({
        ...pendingInput,
        status: 'APPROVED',
        providerTransactionId: 'provider-1',
        providerStatusMessage: 'ok',
        createdAt: CREATED_AT,
        updatedAt: LATER,
      });

      expect(transaction.status).toBe('APPROVED');
      expect(transaction.isFinal).toBe(true);
      expect(transaction.providerTransactionId).toBe('provider-1');
      expect(transaction.updatedAt).toBe(LATER);
    });
  });

  describe('attachProviderTransaction', () => {
    it('stores the provider id while the transaction is pending', () => {
      const pending = Transaction.createPending(pendingInput);

      const updated = unwrap(pending.attachProviderTransaction('provider-1', LATER));

      expect(updated.providerTransactionId).toBe('provider-1');
      expect(updated.status).toBe('PENDING');
      expect(updated.updatedAt).toBe(LATER);
      expect(pending.providerTransactionId).toBeUndefined();
    });

    it('fails once the transaction is final', () => {
      const approved = unwrap(
        Transaction.createPending(pendingInput).resolve({ status: 'APPROVED' }, LATER),
      );

      expect(approved.attachProviderTransaction('provider-2', LATER)).toEqual(
        fail('INVALID_STATUS_TRANSITION'),
      );
    });
  });

  describe('resolve', () => {
    it.each(FINAL_STATUSES)('moves PENDING to %p', (status) => {
      const pending = Transaction.createPending(pendingInput);

      const resolved = unwrap(
        pending.resolve(
          { status, providerTransactionId: 'provider-1', message: 'provider message' },
          LATER,
        ),
      );

      expect(resolved.status).toBe(status);
      expect(resolved.isFinal).toBe(true);
      expect(resolved.providerTransactionId).toBe('provider-1');
      expect(resolved.providerStatusMessage).toBe('provider message');
      expect(resolved.updatedAt).toBe(LATER);
      expect(pending.status).toBe('PENDING');
    });

    it('keeps the previously attached provider id when the outcome does not bring one', () => {
      const pending = unwrap(
        Transaction.createPending(pendingInput).attachProviderTransaction('provider-1', LATER),
      );

      expect(unwrap(pending.resolve({ status: 'DECLINED' }, LATER)).providerTransactionId).toBe(
        'provider-1',
      );
    });

    it('rejects a non final outcome', () => {
      expect(Transaction.createPending(pendingInput).resolve({ status: 'PENDING' }, LATER)).toEqual(
        fail('INVALID_STATUS_TRANSITION'),
      );
    });

    it('cannot be resolved twice', () => {
      const approved = unwrap(
        Transaction.createPending(pendingInput).resolve({ status: 'APPROVED' }, LATER),
      );

      expect(approved.resolve({ status: 'DECLINED' }, LATER)).toEqual(
        fail('INVALID_STATUS_TRANSITION'),
      );
    });
  });
});
