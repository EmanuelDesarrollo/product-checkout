import { Customer, type CustomerInput } from '../domain/entities/customer';
import { Product, type ProductProps } from '../domain/entities/product';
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
