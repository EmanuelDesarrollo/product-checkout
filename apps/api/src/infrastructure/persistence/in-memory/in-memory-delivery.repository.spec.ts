import { fail, ok } from '../../../shared/result';
import { aPendingDelivery, aPendingTransaction, FIXED_NOW } from '../../../testing/fixtures';
import { unwrap } from '../../../testing/unwrap';
import { InMemoryDeliveryRepository } from './in-memory-delivery.repository';

describe('InMemoryDeliveryRepository', () => {
  it('stores a delivery and finds it by id', async () => {
    const repository = new InMemoryDeliveryRepository();

    expect(await repository.create(aPendingDelivery())).toEqual(ok(undefined));
    expect(unwrap(await repository.findById('delivery-1')).status).toBe('PENDING');
  });

  it('fails to find an unknown id', async () => {
    expect(await new InMemoryDeliveryRepository().findById('missing')).toEqual(
      fail('DELIVERY_NOT_FOUND'),
    );
  });

  describe('findByTransactionId', () => {
    const repository = new InMemoryDeliveryRepository([
      aPendingDelivery({ id: 'delivery-1', transaction: aPendingTransaction({ id: 'tx-1' }) }),
      aPendingDelivery({ id: 'delivery-2', transaction: aPendingTransaction({ id: 'tx-2' }) }),
    ]);

    it('returns the delivery of the transaction', async () => {
      expect(unwrap(await repository.findByTransactionId('tx-2')).id).toBe('delivery-2');
    });

    it('fails when the transaction has no delivery', async () => {
      expect(await repository.findByTransactionId('tx-3')).toEqual(fail('DELIVERY_NOT_FOUND'));
    });
  });

  describe('updateIfPending', () => {
    it('saves the settlement while the stored delivery is pending', async () => {
      const repository = new InMemoryDeliveryRepository([aPendingDelivery()]);
      const assigned = unwrap(aPendingDelivery().settle('APPROVED', FIXED_NOW));

      expect(await repository.updateIfPending(assigned)).toEqual(ok(undefined));
      expect(unwrap(await repository.findById('delivery-1')).status).toBe('ASSIGNED');
    });

    it('rejects a second settlement', async () => {
      const assigned = unwrap(aPendingDelivery().settle('APPROVED', FIXED_NOW));
      const repository = new InMemoryDeliveryRepository([assigned]);
      const cancelled = unwrap(aPendingDelivery().settle('DECLINED', FIXED_NOW));

      expect(await repository.updateIfPending(cancelled)).toEqual(
        fail('INVALID_STATUS_TRANSITION'),
      );
    });

    it('rejects the update when the delivery does not exist', async () => {
      const assigned = unwrap(aPendingDelivery().settle('APPROVED', FIXED_NOW));

      expect(await new InMemoryDeliveryRepository().updateIfPending(assigned)).toEqual(
        fail('INVALID_STATUS_TRANSITION'),
      );
    });
  });
});
