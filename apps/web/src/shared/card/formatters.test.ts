import { formatCardNumber, formatExpiry, lastFour, onlyDigits } from './formatters';

describe('card formatters', () => {
  it('keeps only digits', () => {
    expect(onlyDigits('4242-4242 42a')).toBe('4242424242');
  });

  it.each([
    ['', ''],
    ['4242', '4242'],
    ['42424', '4242 4'],
    ['4242424242424242', '4242 4242 4242 4242'],
    ['4242 4242-4242', '4242 4242 4242'],
    ['12345678901234567890123', '1234 5678 9012 3456 789'],
  ])('formats the card number %p as %p', (input, output) =>
    expect(formatCardNumber(input)).toBe(output),
  );

  it.each([
    ['', ''],
    ['1', '1'],
    ['12', '12'],
    ['122', '12/2'],
    ['1229', '12/29'],
    ['12/299', '12/29'],
  ])('formats the expiry %p as %p', (input, output) => expect(formatExpiry(input)).toBe(output));

  it('returns the last four digits', () => {
    expect(lastFour('4242 4242 4242 4242')).toBe('4242');
  });
});
