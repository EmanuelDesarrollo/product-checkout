import { fail, type Result } from '../../shared/result';
import { Money } from './money';
import { Quantity } from './quantity';

// Helper de test: desenvuelve un Result exitoso o hace fallar el test.
const unwrap = <T>(result: Result<T, unknown>): T => {
  if (!result.ok) throw new Error(`unexpected failure: ${String(result.error)}`);
  return result.value;
};

describe('Money', () => {
  describe('fromCents', () => {
    it.each([0, 1, 5_000_000])('accepts %p cents in COP by default', (cents) => {
      const money = unwrap(Money.fromCents(cents));

      expect(money.cents).toBe(cents);
      expect(money.currency).toBe('COP');
    });

    it.each([-1, 10.5, Number.NaN, Number.POSITIVE_INFINITY])('rejects %p', (cents) => {
      expect(Money.fromCents(cents)).toEqual(fail('INVALID_AMOUNT'));
    });
  });

  it('creates zero', () => {
    expect(Money.zero().cents).toBe(0);
  });

  it('adds two amounts without mutating them', () => {
    const a = unwrap(Money.fromCents(1_000));
    const b = unwrap(Money.fromCents(250));

    expect(a.add(b).cents).toBe(1_250);
    expect(a.cents).toBe(1_000);
    expect(b.cents).toBe(250);
  });

  it('multiplies the unit price by a quantity', () => {
    const unitPrice = unwrap(Money.fromCents(3_500));
    const quantity = unwrap(Quantity.create(3));

    expect(unitPrice.times(quantity).cents).toBe(10_500);
  });

  it('compares by amount and currency', () => {
    const a = unwrap(Money.fromCents(100));

    expect(a.equals(unwrap(Money.fromCents(100)))).toBe(true);
    expect(a.equals(unwrap(Money.fromCents(101)))).toBe(false);
  });
});
