import { detectBrand } from './detect-brand';

describe('detectBrand', () => {
  it.each([
    ['4', 'VISA'],
    ['4242424242424242', 'VISA'],
    ['51', 'MASTERCARD'],
    ['5555555555554444', 'MASTERCARD'],
    ['2221', 'MASTERCARD'],
    ['2720999999999999', 'MASTERCARD'],
  ])('detects %s as %s', (digits, brand) => expect(detectBrand(digits)).toBe(brand));

  it.each(['', '3782822463', '50', '56', '2220', '2721', '222', '6011111111111117'])(
    'returns null for %p',
    (digits) => expect(detectBrand(digits)).toBeNull(),
  );
});
