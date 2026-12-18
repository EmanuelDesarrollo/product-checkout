import { detectBrand } from './detect-brand';
import { CARD_NUMBER_LENGTH, onlyDigits } from './formatters';
import { isValidLuhn } from './luhn';

export type CardField = 'number' | 'expiry' | 'cvc' | 'holder';
export type CardErrors = Partial<Record<CardField, string>>;

export interface CardInput {
  number: string;
  /** En formato MM/AA. */
  expiry: string;
  cvc: string;
  holder: string;
}

/** Número válido: 16 dígitos, Luhn correcto y marca aceptada (VISA o Mastercard). */
export const validateCardNumber = (value: string): string | undefined => {
  const digits = onlyDigits(value);
  if (digits.length === 0) return 'Ingresa el número de la tarjeta';
  // La marca va primero: a una Amex (15 dígitos) le sirve más saber que no se acepta.
  if (!detectBrand(digits)) return 'Solo aceptamos tarjetas VISA o Mastercard';
  if (digits.length !== CARD_NUMBER_LENGTH || !isValidLuhn(digits)) {
    return 'El número de la tarjeta no es válido';
  }
  return undefined;
};

/** Mes y año de un vencimiento MM/AA, o null si el formato no es válido. */
export const parseExpiry = (value: string): { month: number; year: number } | null => {
  const match = /^(\d{2})\/(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const month = Number(match[1]);
  if (month < 1 || month > 12) return null;
  return { month, year: 2000 + Number(match[2]) };
};

/** La tarjeta vence al final del mes indicado: es válida hasta ese mes inclusive. */
export const validateExpiry = (value: string, now = new Date()): string | undefined => {
  const expiry = parseExpiry(value);
  if (!expiry) return 'Usa el formato MM/AA';
  const current = now.getFullYear() * 12 + now.getMonth() + 1;
  if (expiry.year * 12 + expiry.month < current) return 'La tarjeta está vencida';
  return undefined;
};

export const validateCvc = (value: string): string | undefined =>
  /^\d{3,4}$/.test(value) ? undefined : 'El CVC tiene 3 o 4 dígitos';

/** Nombre como aparece en la tarjeta: al menos 5 caracteres, solo letras y espacios. */
export const validateHolder = (value: string): string | undefined => {
  const holder = value.trim().replace(/\s+/g, ' ');
  if (holder.length < 5 || holder.length > 60)
    return 'Escribe el nombre como aparece en la tarjeta';
  if (!/^[\p{L} '.-]+$/u.test(holder)) return 'El nombre solo puede tener letras';
  return undefined;
};

/** Valida todos los campos; un objeto vacío significa que la tarjeta es válida. */
export const validateCard = (card: CardInput, now = new Date()): CardErrors => {
  const errors: CardErrors = {
    number: validateCardNumber(card.number),
    expiry: validateExpiry(card.expiry, now),
    cvc: validateCvc(card.cvc),
    holder: validateHolder(card.holder),
  };
  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message !== undefined),
  ) as CardErrors;
};
