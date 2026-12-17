export type CardBrand = 'VISA' | 'MASTERCARD';

/**
 * Marca de la tarjeta por su prefijo (BIN):
 * VISA empieza por 4; Mastercard por 51–55 o por 2221–2720.
 * Devuelve null si la marca no es una de las aceptadas.
 */
export const detectBrand = (digits: string): CardBrand | null => {
  if (/^4/.test(digits)) return 'VISA';
  if (/^5[1-5]/.test(digits)) return 'MASTERCARD';
  const prefix = Number(digits.slice(0, 4));
  if (digits.length >= 4 && prefix >= 2221 && prefix <= 2720) return 'MASTERCARD';
  return null;
};
