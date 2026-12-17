import type { Transaction } from '../../domain/entities/transaction';
import type { DeliveryRepository } from '../../domain/ports/delivery-repository';
import type { TransactionRepository } from '../../domain/ports/transaction-repository';
import { InMemoryCustomerRepository } from '../../infrastructure/persistence/in-memory/in-memory-customer.repository';
import { InMemoryDeliveryRepository } from '../../infrastructure/persistence/in-memory/in-memory-delivery.repository';
import { InMemoryProductRepository } from '../../infrastructure/persistence/in-memory/in-memory-product.repository';
import { InMemoryTransactionRepository } from '../../infrastructure/persistence/in-memory/in-memory-transaction.repository';
import { fail, ok } from '../../shared/result';
import { FixedClock } from '../../testing/fixed-clock';
import {
  aCustomer,
  aPendingTransaction,
  aProduct,
  money,
  testFeeCalculator,
} from '../../testing/fixtures';
import { aPaymentGatewayStub } from '../../testing/payment-gateway.stub';
import { SequentialIdGenerator } from '../../testing/sequential-id-generator';
import { unwrap } from '../../testing/unwrap';
import { TransactionSettlement } from '../services/transaction-settlement';
import {
  type CreateTransactionInput,
  CreateTransactionUseCase,
} from './create-transaction.use-case';

const KEY = '0b7c6f4e-1d2a-4c3b-9e8f-7a6b5c4d3e2f';

const validInput = (overrides: Partial<CreateTransactionInput> = {}): CreateTransactionInput => ({
  idempotencyKey: KEY,
  productId: 'product-1',
  quantity: 2,
  customer: { fullName: 'John Smith', email: 'john@example.com', phone: '3009876543' },
  delivery: { addressLine: 'Carrera 7 # 45-10', city: 'Bogotá', region: 'Bogotá D.C.' },
  payment: {
    cardToken: 'tok_test_123',
    installments: 1,
    acceptanceToken: 'acceptance-token',
    acceptPersonalAuth: 'personal-auth-token',
  },
  ...overrides,
});

const approvedCharge = ok({ status: 'APPROVED', providerTransactionId: 'p-1', message: 'ok' });

/**
 * Arma el caso de uso con adaptadores en memoria: producto con 5 unidades a 50.000 COP.
 * Se pueden reemplazar repositorios puntuales para simular fallos de infraestructura.
 */
const setup = (
  options: {
    charge?: unknown;
    stock?: number;
    customers?: InMemoryCustomerRepository;
    transactions?: TransactionRepository;
    deliveries?: DeliveryRepository;
    seededTransactions?: Transaction[];
  } = {},
) => {
  const transactions =
    options.transactions ?? new InMemoryTransactionRepository(options.seededTransactions);
  const products = new InMemoryProductRepository([
    aProduct({ price: money(5_000_000), stock: options.stock ?? 5 }),
  ]);
  const customers = options.customers ?? new InMemoryCustomerRepository();
  const deliveries = options.deliveries ?? new InMemoryDeliveryRepository();
  const gateway = aPaymentGatewayStub({
    createCardTransaction: jest.fn().mockResolvedValue(options.charge ?? approvedCharge),
  });
  const clock = new FixedClock();
  const settlement = new TransactionSettlement(transactions, deliveries, products, clock);
  const useCase = new CreateTransactionUseCase(
    transactions,
    products,
    customers,
    deliveries,
    gateway,
    settlement,
    testFeeCalculator,
    new SequentialIdGenerator(),
    clock,
  );
  return { useCase, gateway, products, customers, deliveries, transactions };
};

const stockOf = async (products: InMemoryProductRepository) =>
  unwrap(await products.findById('product-1')).stock;

describe('CreateTransactionUseCase', () => {
  describe('happy path', () => {
    it('charges the backend computed total and settles an immediate approval', async () => {
      const { useCase, gateway, products, deliveries } = setup();

      const { transaction, created } = unwrap(await useCase.execute(validInput()));

      expect(created).toBe(true);
      expect(transaction.id).toBe(KEY);
      expect(transaction.status).toBe('APPROVED');
      expect(transaction.amounts.total.cents).toBe(11_300_000);
      expect(gateway.createCardTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          reference: KEY,
          amount: expect.objectContaining({ cents: 11_300_000 }),
          cardToken: 'tok_test_123',
          installments: 1,
          acceptanceToken: 'acceptance-token',
          personalAuthToken: 'personal-auth-token',
        }),
      );
      expect(await stockOf(products)).toBe(3);
      expect(unwrap(await deliveries.findByTransactionId(KEY)).status).toBe('ASSIGNED');
    });

    it('gives the delivery the same id as its transaction', async () => {
      const { useCase, deliveries } = setup();

      unwrap(await useCase.execute(validInput()));

      expect(unwrap(await deliveries.findById(KEY)).transactionId).toBe(KEY);
    });

    it('keeps the transaction PENDING with the provider id when the charge is in progress', async () => {
      const { useCase, products, deliveries, transactions } = setup({
        charge: ok({ status: 'PENDING', providerTransactionId: 'p-1' }),
      });

      const { transaction } = unwrap(await useCase.execute(validInput()));

      expect(transaction.status).toBe('PENDING');
      expect(transaction.providerTransactionId).toBe('p-1');
      expect(unwrap(await transactions.findById(KEY)).providerTransactionId).toBe('p-1');
      expect(unwrap(await deliveries.findByTransactionId(KEY)).status).toBe('PENDING');
      expect(await stockOf(products)).toBe(3);
    });

    it('releases the stock and cancels the delivery on an immediate decline', async () => {
      const { useCase, products, deliveries } = setup({
        charge: ok({ status: 'DECLINED', providerTransactionId: 'p-1' }),
      });

      expect(unwrap(await useCase.execute(validInput())).transaction.status).toBe('DECLINED');
      expect(await stockOf(products)).toBe(5);
      expect(unwrap(await deliveries.findByTransactionId(KEY)).status).toBe('CANCELLED');
    });

    it('ends in ERROR and releases the stock when the provider fails', async () => {
      const { useCase, products } = setup({ charge: fail('PAYMENT_PROVIDER_ERROR') });

      const { transaction, created } = unwrap(await useCase.execute(validInput()));

      expect(created).toBe(true);
      expect(transaction.status).toBe('ERROR');
      expect(transaction.providerStatusMessage).toBe('Payment provider request failed');
      expect(await stockOf(products)).toBe(5);
    });
  });

  describe('customers', () => {
    it('registers a new customer', async () => {
      const { useCase, customers } = setup();

      const { transaction } = unwrap(await useCase.execute(validInput()));

      expect(unwrap(await customers.findById(transaction.customerId)).fullName).toBe('John Smith');
    });

    it('reuses an existing customer with the same email', async () => {
      const customers = new InMemoryCustomerRepository([
        aCustomer({ id: 'existing-customer', email: 'john@example.com' }),
      ]);
      const { useCase } = setup({ customers });

      const input = validInput({
        customer: { fullName: 'John Smith', email: 'JOHN@example.com', phone: '3009876543' },
      });

      expect(unwrap(await useCase.execute(input)).transaction.customerId).toBe('existing-customer');
    });
  });

  describe('idempotency', () => {
    it('returns the existing transaction without charging again', async () => {
      const previous = aPendingTransaction({ id: KEY });
      const { useCase, gateway, products } = setup({ seededTransactions: [previous] });

      const { transaction, created } = unwrap(await useCase.execute(validInput()));

      expect(created).toBe(false);
      expect(transaction).toBe(previous);
      expect(gateway.createCardTransaction).not.toHaveBeenCalled();
      expect(await stockOf(products)).toBe(5);
    });

    it('releases its reservation and returns the winner when a concurrent request saved first', async () => {
      const winner = aPendingTransaction({ id: KEY });
      const racingTransactions = {
        // Primera lectura: aún no existe. Luego otra petición la guarda antes que esta.
        findById: jest
          .fn()
          .mockResolvedValueOnce(fail('TRANSACTION_NOT_FOUND'))
          .mockResolvedValueOnce(ok(winner)),
        create: jest.fn().mockResolvedValue(fail('DUPLICATED_REQUEST')),
      } as unknown as TransactionRepository;
      const { useCase, gateway, products } = setup({ transactions: racingTransactions });

      const { transaction, created } = unwrap(await useCase.execute(validInput()));

      expect(created).toBe(false);
      expect(transaction).toBe(winner);
      expect(gateway.createCardTransaction).not.toHaveBeenCalled();
      expect(await stockOf(products)).toBe(5);
    });
  });

  describe('failure track', () => {
    it.each([
      [{ quantity: 0 }, 'INVALID_QUANTITY'],
      [
        { customer: { fullName: 'John Smith', email: 'not-an-email', phone: '3009876543' } },
        'INVALID_EMAIL',
      ],
      [
        {
          delivery: { addressLine: 'Carrera 7', city: 'Bogotá', region: 'Bogotá', postalCode: '1' },
        },
        'INVALID_POSTAL_CODE',
      ],
    ])('rejects invalid input %p with %p and has no side effects', async (overrides, error) => {
      const { useCase, gateway, products } = setup();

      expect(await useCase.execute(validInput(overrides))).toEqual(fail(error));
      expect(gateway.createCardTransaction).not.toHaveBeenCalled();
      expect(await stockOf(products)).toBe(5);
    });

    it('fails when the product does not exist', async () => {
      const { useCase } = setup();

      expect(await useCase.execute(validInput({ productId: 'missing' }))).toEqual(
        fail('PRODUCT_NOT_FOUND'),
      );
    });

    it('fails with OUT_OF_STOCK without creating a transaction or charging', async () => {
      const { useCase, gateway, transactions } = setup({ stock: 1 });

      expect(await useCase.execute(validInput({ quantity: 2 }))).toEqual(fail('OUT_OF_STOCK'));
      expect(await transactions.findById(KEY)).toEqual(fail('TRANSACTION_NOT_FOUND'));
      expect(gateway.createCardTransaction).not.toHaveBeenCalled();
    });

    it('propagates a persistence failure when checking idempotency', async () => {
      const transactions = {
        findById: jest.fn().mockResolvedValue(fail('PERSISTENCE_ERROR')),
      } as unknown as TransactionRepository;
      const { useCase } = setup({ transactions });

      expect(await useCase.execute(validInput())).toEqual(fail('PERSISTENCE_ERROR'));
    });

    it('propagates a persistence failure when registering the customer', async () => {
      const customers = new InMemoryCustomerRepository();
      jest.spyOn(customers, 'save').mockResolvedValue(fail('PERSISTENCE_ERROR'));
      const { useCase, products } = setup({ customers });

      expect(await useCase.execute(validInput())).toEqual(fail('PERSISTENCE_ERROR'));
      expect(await stockOf(products)).toBe(5);
    });

    it('releases the stock when the transaction cannot be saved', async () => {
      const transactions = {
        findById: jest.fn().mockResolvedValue(fail('TRANSACTION_NOT_FOUND')),
        create: jest.fn().mockResolvedValue(fail('PERSISTENCE_ERROR')),
      } as unknown as TransactionRepository;
      const { useCase, gateway, products } = setup({ transactions });

      expect(await useCase.execute(validInput())).toEqual(fail('PERSISTENCE_ERROR'));
      expect(gateway.createCardTransaction).not.toHaveBeenCalled();
      expect(await stockOf(products)).toBe(5);
    });

    it('marks the transaction as ERROR and releases the stock when the delivery cannot be saved', async () => {
      const deliveries = new InMemoryDeliveryRepository();
      jest.spyOn(deliveries, 'create').mockResolvedValue(fail('PERSISTENCE_ERROR'));
      const { useCase, gateway, products, transactions } = setup({ deliveries });

      expect(await useCase.execute(validInput())).toEqual(fail('PERSISTENCE_ERROR'));
      expect(unwrap(await transactions.findById(KEY)).status).toBe('ERROR');
      expect(gateway.createCardTransaction).not.toHaveBeenCalled();
      expect(await stockOf(products)).toBe(5);
    });
  });
});
