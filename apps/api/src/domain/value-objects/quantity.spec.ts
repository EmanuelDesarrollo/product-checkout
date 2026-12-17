import { fail } from '../../shared/result';
import { Quantity } from './quantity';

describe('Quantity', () => {
  it.each([1, 3, 100])('accepts the positive integer %p', (value) => {
    const result = Quantity.create(value);

    expect(result.ok && result.value.value).toBe(value);
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    'rejects %p',
    (value) => {
      expect(Quantity.create(value)).toEqual(fail('INVALID_QUANTITY'));
    },
  );

  it('compares by value', () => {
    const [a, b, c] = [Quantity.create(2), Quantity.create(2), Quantity.create(3)];
    if (!a.ok || !b.ok || !c.ok) throw new Error('test setup failed');

    expect(a.value.equals(b.value)).toBe(true);
    expect(a.value.equals(c.value)).toBe(false);
  });
});
