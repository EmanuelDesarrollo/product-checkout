import { andThen, fail, map, ok, type Result } from '../../shared/result';
import { Email } from '../value-objects/email';

export interface CustomerInput {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  createdAt: Date;
}

export type CustomerError = 'INVALID_FULL_NAME' | 'INVALID_EMAIL' | 'INVALID_PHONE';

// Teléfono con prefijo internacional opcional y entre 7 y 15 dígitos (estándar E.164).
const PHONE_PATTERN = /^\+?\d{7,15}$/;
const MAX_FULL_NAME_LENGTH = 120;

/** Elimina separadores visuales comunes: espacios, guiones, puntos y paréntesis. */
const normalizePhone = (raw: string): string => raw.replace(/[\s\-().]/g, '');

const validateFullName = (raw: string): Result<string, 'INVALID_FULL_NAME'> => {
  const fullName = raw.trim().replace(/\s+/g, ' ');
  return fullName.length >= 2 && fullName.length <= MAX_FULL_NAME_LENGTH
    ? ok(fullName)
    : fail('INVALID_FULL_NAME');
};

const validatePhone = (raw: string): Result<string, 'INVALID_PHONE'> => {
  const phone = normalizePhone(raw);
  return PHONE_PATTERN.test(phone) ? ok(phone) : fail('INVALID_PHONE');
};

/** Cliente que compra. Si su email ya existe, se reutiliza el registro. */
export class Customer {
  private constructor(
    readonly id: string,
    readonly fullName: string,
    readonly email: Email,
    readonly phone: string,
    readonly createdAt: Date,
  ) {}

  /** Pipeline de validación: el primer campo inválido detiene la creación. */
  static create(input: CustomerInput): Result<Customer, CustomerError> {
    return andThen(validateFullName(input.fullName), (fullName) =>
      andThen(Email.create(input.email), (email) =>
        map(
          validatePhone(input.phone),
          (phone) => new Customer(input.id, fullName, email, phone, input.createdAt),
        ),
      ),
    );
  }
}
