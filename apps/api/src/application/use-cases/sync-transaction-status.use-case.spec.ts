import type { Transaction } from '../../domain/entities/transaction';
import { InMemoryDeliveryRepository } from '../../infrastructure/persistence/in-memory/in-memory-delivery.repository';
import { InMemoryProductRepository } from '../../infrastructure/persistence/in-memory/in-memory-product.repository';
import { InMemoryTransactionRepository } from '../../infrastructure/persistence/in-memory/in-memory-transaction.repository';
import { fail, ok } from '../../shared/result';
import { FixedClock } from '../../testing/fixed-clock';
import { aPendingDelivery, aPendingTransaction, aProduct, FIXED_NOW } from '../../testing/fixtures';
import { aPaymentGatewayStub } from '../../testing/payment-gateway.stub';
import { unwrap } from '../../testing/unwrap';
import { TransactionSettlement } from '../services/transaction-settlement';
import { SyncTransactionStatusUseCase } from './sync-transaction-status.use-case';

const withProviderId = () =>
  unwrap(aPendingTransaction().attachProviderTransaction('p-1', FIXED_NOW));

const setup = (stored: Transaction, providerResponse: unknown = ok({ status: 'PENDING' })) => {
  const transactions = new InMemoryTransactionRepository([stored]);
  const deliveries = new InMemoryDeliveryRepository([aPendingDelivery({ transaction: stored })]);
  const gateway = aPaymentGatewayStub({
    getTransactionStatus: jest.fn().mockResolvedValue(providerResponse),
  });
  const settlement = new TransactionSettlement(
    transactions,
    deliveries,
    new InMemoryProductRepository([aProduct()]),
    new FixedClock(),
  );
  const useCase = new SyncTransactionStatusUseCase(transactions, gateway, settlement);
  return { useCase, gateway, deliveries };
};

describe('SyncTransactionStatusUseCase', () => {
  it('fails when the transaction does not exist', async () => {
    const { useCase } = setup(withProviderId());

    expect(await useCase.execute('missing')).toEqual(fail('TRANSACTION_NOT_FOUND'));
  });

  it('returns a final transaction without asking the provider', async () => {
    const approved = unwrap(withProviderId().resolve({ status: 'APPROVED' }, FIXED_NOW));
    const { useCase, gateway } = setup(approved);

    expect(unwrap(await useCase.execute('transaction-1')).status).toBe('APPROVED');
    expect(gateway.getTransactionStatus).not.toHaveBeenCalled();
  });

  it('returns a pending transaction without provider id as is', async () => {
    const { useCase, gateway } = setup(aPendingTransaction());

    expect(unwrap(await useCase.execute('transaction-1')).status).toBe('PENDING');
    expect(gateway.getTransactionStatus).not.toHaveBeenCalled();
  });

  it('keeps it PENDING while the provider has no final status', async () => {
    const { useCase, gateway } = setup(withProviderId());

    expect(unwrap(await useCase.execute('transaction-1')).status).toBe('PENDING');
    expect(gateway.getTransactionStatus).toHaveBeenCalledWith('p-1');
  });

  it('settles the transaction when the provider reports a final status', async () => {
    const { useCase, deliveries } = setup(
      withProviderId(),
      ok({ status: 'APPROVED', providerTransactionId: 'p-1' }),
    );

    expect(unwrap(await useCase.execute('transaction-1')).status).toBe('APPROVED');
    expect(unwrap(await deliveries.findByTransactionId('transaction-1')).status).toBe('ASSIGNED');
  });

  it('answers the stored PENDING status when the provider fails (polling retries later)', async () => {
    const { useCase } = setup(withProviderId(), fail('PAYMENT_PROVIDER_ERROR'));

    expect(unwrap(await useCase.execute('transaction-1')).status).toBe('PENDING');
  });
});
