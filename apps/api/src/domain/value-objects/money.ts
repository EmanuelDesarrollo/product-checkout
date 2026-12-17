import { fail, ok, type Result } from '../../shared/result';
import type { Quantity } from './quantity';

/** Por ahora el negocio solo opera en pesos colombianos. */
export type Currency = 'COP';
export const DEFAULT_CURRENCY: Currency = 'COP';

/**
 * Monto de dinero expresado en centavos enteros.
 *
 * Trabajar en centavos evita los errores de redondeo de los decimales en
 * JavaScript (0.1 + 0.2 !== 0.3). Es inmutable: cada operación devuelve un
 * Money nuevo.
 */
export class Money {
  private constructor(
    readonly cents: number,
    readonly currency: Currency,
  ) {}

  static fromCents(
    cents: number,
    currency: Currency = DEFAULT_CURRENCY,
  ): Result<Money, 'INVALID_AMOUNT'> {
    // No se aceptan negativos ni fracciones de centavo.
    if (!Number.isSafeInteger(cents) || cents < 0) return fail('INVALID_AMOUNT');
    return ok(new Money(cents, currency));
  }

  static zero(currency: Currency = DEFAULT_CURRENCY): Money {
    return new Money(0, currency);
  }

  add(other: Money): Money {
    return new Money(this.cents + other.cents, this.currency);
  }

  /** Precio unitario × cantidad. Recibe Quantity para garantizar un entero positivo. */
  times(quantity: Quantity): Money {
    return new Money(this.cents * quantity.value, this.currency);
  }

  equals(other: Money): boolean {
    return this.cents === other.cents && this.currency === other.currency;
  }
}
