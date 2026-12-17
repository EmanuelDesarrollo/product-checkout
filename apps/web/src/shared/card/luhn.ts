/**
 * Algoritmo de Luhn: detecta errores de digitación en el número de tarjeta.
 * Recibe solo dígitos (sin espacios).
 */
export const isValidLuhn = (digits: string): boolean => {
  if (!/^\d+$/.test(digits)) return false;
  let sum = 0;
  // Desde la derecha, se duplica cada segundo dígito; si pasa de 9 se le resta 9.
  for (let i = 0; i < digits.length; i += 1) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
};
