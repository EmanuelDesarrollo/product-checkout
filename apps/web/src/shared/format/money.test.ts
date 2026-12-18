import { formatMoney } from './money';

// Intl separa el símbolo con un espacio duro (U+00A0): se normaliza para comparar.
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('formatMoney', () => {
  it('formats COP cents without decimals', () => {
    expect(plain(formatMoney(25_000_000))).toBe('$ 250.000');
  });

  it('keeps cents when the amount has them', () => {
    expect(plain(formatMoney(150_050))).toBe('$ 1.500,5');
  });

  it('formats zero', () => {
    expect(plain(formatMoney(0))).toBe('$ 0');
  });
});
