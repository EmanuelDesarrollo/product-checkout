import { createHash } from 'node:crypto';

export interface IntegritySignatureInput {
  reference: string;
  amountInCents: number;
  currency: string;
  integritySecret: string;
}

/**
 * Firma de integridad que exige el proveedor al crear una transacción:
 * sha256 en hexadecimal de reference + amountInCents + currency + secreto,
 * concatenados sin separadores. Así el proveedor detecta si alguien alteró
 * el monto o la referencia en el camino.
 */
export const integritySignature = ({
  reference,
  amountInCents,
  currency,
  integritySecret,
}: IntegritySignatureInput): string =>
  createHash('sha256')
    .update(`${reference}${amountInCents}${currency}${integritySecret}`, 'utf8')
    .digest('hex');
