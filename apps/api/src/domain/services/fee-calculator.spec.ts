import type { Result } from '../../shared/result';
import { Money } from '../value-objects/money';
import { Quantity } from '../value-objects/quantity';
import { FeeCalculator } from './fee-calculator';

// Helper de test: desenvuelve un Result exitoso o hace fallar el test.
const unwrap = <T>(result: Result<T, unknown>): T => {
  if (!result.ok) throw new Error(`unexpected failure: ${String(result.error)}`);
  return result.value;
};

const cents = (value: number) => unwrap(Money.fromCents(value));
const units = (value: number) => unwrap(Quantity.create(value));

describe('FeeCalculator', () => {
  const calculator = new FeeCalculator({ baseFee: cents(300_000), deliveryFee: cents(1_000_000) });

  it('adds the base fee and the delivery fee to the product amount', () => {
    const quote = calculator.quote(cents(5_000_000), units(1));

    expect(quote.productAmount.cents).toBe(5_000_000);
    expect(quote.baseFee.cents).toBe(300_000);
    expect(quote.deliveryFee.cents).toBe(1_000_000);
    expect(quote.total.cents).toBe(6_300_000);
  });

  it('multiplies the unit price by the quantity but charges the fees once', () => {
    const quote = calculator.quote(cents(5_000_000), units(3));

    expect(quote.productAmount.cents).toBe(15_000_000);
    expect(quote.total.cents).toBe(16_300_000);
  });

  it('supports zero fees', () => {
    const noFees = new FeeCalculator({ baseFee: Money.zero(), deliveryFee: Money.zero() });

    expect(noFees.quote(cents(1_000), units(2)).total.cents).toBe(2_000);
  });

  it('keeps every amount in the product currency', () => {
    const quote = calculator.quote(cents(1_000), units(1));

    expect(quote.total.currency).toBe('COP');
  });
});
