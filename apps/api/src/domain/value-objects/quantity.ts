import { fail, ok, type Result } from '../../shared/result';

/** Cantidad de unidades de un producto: siempre un entero positivo. */
export class Quantity {
  private constructor(readonly value: number) {}

  static create(value: number): Result<Quantity, 'INVALID_QUANTITY'> {
    // Number.isSafeInteger descarta decimales, NaN, Infinity y números fuera de rango seguro.
    if (!Number.isSafeInteger(value) || value < 1) return fail('INVALID_QUANTITY');
    return ok(new Quantity(value));
  }

  equals(other: Quantity): boolean {
    return this.value === other.value;
  }
}
