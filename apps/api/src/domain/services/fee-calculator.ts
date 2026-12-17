import type { Money } from '../value-objects/money';
import type { Quantity } from '../value-objects/quantity';

/**
 * Tarifas vigentes. Vienen de configuración (con valores por defecto en código),
 * pero el dominio solo recibe Money ya validados, sin saber de dónde salen.
 */
export interface FeeSchedule {
  /** Tarifa base: se cobra siempre, una vez por compra. */
  readonly baseFee: Money;
  /** Tarifa de envío: una vez por compra, sin importar la cantidad de unidades. */
  readonly deliveryFee: Money;
}

/** Desglose de montos de una compra. Es la única fuente de verdad del total a cobrar. */
export interface Quote {
  readonly productAmount: Money;
  readonly baseFee: Money;
  readonly deliveryFee: Money;
  readonly total: Money;
}

/**
 * Servicio de dominio que calcula los montos de una compra.
 * El backend nunca confía en montos enviados por el front: siempre usa este cálculo.
 */
export class FeeCalculator {
  constructor(private readonly fees: FeeSchedule) {}

  quote(unitPrice: Money, quantity: Quantity): Quote {
    const productAmount = unitPrice.times(quantity);
    const { baseFee, deliveryFee } = this.fees;

    return {
      productAmount,
      baseFee,
      deliveryFee,
      total: productAmount.add(baseFee).add(deliveryFee),
    };
  }
}
