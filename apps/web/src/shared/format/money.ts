/**
 * Formatea un monto en centavos para mostrarlo (p. ej. 25000000 → "$ 250.000").
 * Solo presenta: los montos siempre los calcula el backend.
 */
export const formatMoney = (amountInCents: number, currency = 'COP'): string =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amountInCents / 100);
