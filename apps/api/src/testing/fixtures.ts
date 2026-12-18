import { Customer, type CustomerInput } from '../domain/entities/customer';
import { Delivery } from '../domain/entities/delivery';
import { Product, type ProductProps } from '../domain/entities/product';
import { type CreatePendingInput, Transaction } from '../domain/entities/transaction';
import { FeeCalculator } from '../domain/services/fee-calculator';
import { DeliveryAddress } from '../domain/value-objects/delivery-address';
import { Money } from '../domain/value-objects/money';
import { Quantity } from '../domain/value-objects/quantity';
import { unwrap } from './unwrap';

/**
 * Builders de entidades válidas para tests. Cada test sobrescribe solo los campos
 * que le importan, y el resto toma valores por defecto coherentes.
 */

export const FIXED_NOW = new Date('2026-12-16T12:00:00.000Z');

export const money = (cents: number): Money => unwrap(Money.fromCents(cents));

export const quantity = (value: number): Quantity => unwrap(Quantity.create(value));

export const aProduct = (overrides: Partial<ProductProps> = {}): Product =>
  unwrap(
    Product.create({
      id: 'product-1',
      name: 'Wireless Headphones',
      description: 'Noise cancelling headphones',
      price: money(25_000_000),
      stock: 5,
      imageUrl: 'https://cdn.example.com/headphones.webp',
      createdAt: FIXED_NOW,
      updatedAt: FIXED_NOW,
      ...overrides,
    }),
  );

export const aCustomer = (overrides: Partial<CustomerInput> = {}): Customer =>
  unwrap(
    Customer.create({
      id: 'customer-1',
      fullName: 'Jane Doe',
      email: 'jane@example.com',
      phone: '3001234567',
      createdAt: FIXED_NOW,
      ...overrides,
    }),
  );

/** Tarifas usadas en los tests: base 3.000 COP y envío 10.000 COP (en centavos). */
export const testFeeCalculator = new FeeCalculator({
  baseFee: money(300_000),
  deliveryFee: money(1_000_000),
});

export const aPendingTransaction = (overrides: Partial<CreatePendingInput> = {}): Transaction => {
  const units = overrides.quantity ?? quantity(1);
  return Transaction.createPending({
    id: 'transaction-1',
    reference: 'transaction-1',
    productId: 'product-1',
    customerId: 'customer-1',
    quantity: units,
    amounts: testFeeCalculator.quote(money(25_000_000), units),
    now: FIXED_NOW,
    ...overrides,
  });
};

export const anAddress = (): DeliveryAddress =>
  unwrap(
    DeliveryAddress.create({
      addressLine: 'Calle 10 # 20-30',
      city: 'Bogotá',
      region: 'Bogotá D.C.',
      postalCode: '110111',
    }),
  );

export const aPendingDelivery = (
  overrides: { id?: string; transaction?: Transaction; customer?: Customer } = {},
): Delivery =>
  Delivery.createPending({
    id: overrides.id ?? 'delivery-1',
    transaction: overrides.transaction ?? aPendingTransaction(),
    customer: overrides.customer ?? aCustomer(),
    address: anAddress(),
    now: FIXED_NOW,
  });
