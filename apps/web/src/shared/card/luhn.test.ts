import { isValidLuhn } from './luhn';

describe('isValidLuhn', () => {
  it.each(['4242424242424242', '4111111111111111', '5555555555554444', '2223003122003222'])(
    'accepts the valid number %s',
    (digits) => expect(isValidLuhn(digits)).toBe(true),
  );

  it.each(['4242424242424241', '1234567812345678'])('rejects the invalid number %s', (digits) =>
    expect(isValidLuhn(digits)).toBe(false),
  );

  it.each(['', '4242 4242', '4242abcd'])('rejects non-digit input %p', (value) =>
    expect(isValidLuhn(value)).toBe(false),
  );
});
