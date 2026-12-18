import { fail, ok } from '../../../shared/result';
import { aPendingTransaction, FIXED_NOW } from '../../../testing/fixtures';
import { unwrap } from '../../../testing/unwrap';
import { InMemoryTransactionRepository } from './in-memory-transaction.repository';

const approve = (transaction = aPendingTransaction()) =>
  unwrap(transaction.resolve({ status: 'APPROVED', providerTransactionId: 'p-1' }, FIXED_NOW));

describe('InMemoryTransactionRepository', () => {
  describe('create', () => {
    it('stores a new transaction', async () => {
      const repository = new InMemoryTransactionRepository();

      expect(await repository.create(aPendingTransaction())).toEqual(ok(undefined));
      expect(unwrap(await repository.findById('transaction-1')).status).toBe('PENDING');
    });

    it('rejects a second transaction with the same id (idempotency key)', async () => {
      const repository = new InMemoryTransactionRepository([aPendingTransaction()]);

      expect(await repository.create(aPendingTransaction())).toEqual(fail('DUPLICATED_REQUEST'));
    });
  });

  it('fails to find an unknown transaction', async () => {
    expect(await new InMemoryTransactionRepository().findById('missing')).toEqual(
      fail('TRANSACTION_NOT_FOUND'),
    );
  });

  describe('updateIfPending', () => {
    it('saves the change while the stored transaction is pending', async () => {
      const repository = new InMemoryTransactionRepository([aPendingTransaction()]);

      expect(await repository.updateIfPending(approve())).toEqual(ok(undefined));
      expect(unwrap(await repository.findById('transaction-1')).status).toBe('APPROVED');
    });

    it('allows several updates while it stays pending (e.g. attaching the provider id)', async () => {
      const repository = new InMemoryTransactionRepository([aPendingTransaction()]);
      const withProvider = unwrap(
        aPendingTransaction().attachProviderTransaction('p-1', FIXED_NOW),
      );

      await repository.updateIfPending(withProvider);

      expect(await repository.updateIfPending(approve(withProvider))).toEqual(ok(undefined));
    });

    it('rejects the update once the stored transaction is final', async () => {
      const repository = new InMemoryTransactionRepository([approve()]);
      const declined = unwrap(aPendingTransaction().resolve({ status: 'DECLINED' }, FIXED_NOW));

      expect(await repository.updateIfPending(declined)).toEqual(fail('INVALID_STATUS_TRANSITION'));
      expect(unwrap(await repository.findById('transaction-1')).status).toBe('APPROVED');
    });

    it('rejects the update when the transaction does not exist', async () => {
      expect(await new InMemoryTransactionRepository().updateIfPending(approve())).toEqual(
        fail('INVALID_STATUS_TRANSITION'),
      );
    });
  });
});
