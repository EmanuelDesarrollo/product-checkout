import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { Transaction } from '../../../domain/entities/transaction';
import { TRANSACTION_STATUSES } from '../../../domain/value-objects/transaction-status';

/** Transacción tal como la ve el front. No expone ids internos del proveedor. */
export class TransactionResponse {
  @ApiProperty({ example: '0b7c6f4e-1d2a-4c3b-9e8f-7a6b5c4d3e2f' })
  id: string;

  @ApiProperty({ enum: TRANSACTION_STATUSES, example: 'PENDING' })
  status: string;

  @ApiPropertyOptional({
    example: 'La transacción fue rechazada',
    description: 'Motivo informado por el proveedor (p. ej. al ser rechazada)',
  })
  statusMessage?: string;

  @ApiProperty({ example: 'a1b2c3d4-0001-4000-8000-000000000001' })
  productId: string;

  @ApiProperty({ example: 'f3e2d1c0-0000-4000-8000-000000000000' })
  customerId: string;

  @ApiProperty({
    example: '0b7c6f4e-1d2a-4c3b-9e8f-7a6b5c4d3e2f',
    description: 'Id de la entrega para GET /deliveries/:id (coincide con el de la transacción)',
  })
  deliveryId: string;

  @ApiProperty({ example: 1 })
  quantity: number;

  @ApiProperty({ example: 25_000_000 })
  productAmountInCents: number;

  @ApiProperty({ example: 300_000 })
  baseFeeInCents: number;

  @ApiProperty({ example: 1_000_000 })
  deliveryFeeInCents: number;

  @ApiProperty({ example: 26_300_000 })
  totalInCents: number;

  @ApiProperty({ example: 'COP' })
  currency: string;

  @ApiProperty({ example: '2026-12-17T15:00:00.000Z' })
  createdAt: string;

  @ApiProperty({ example: '2026-12-17T15:00:05.000Z' })
  updatedAt: string;
}

export const toTransactionResponse = (transaction: Transaction): TransactionResponse => {
  const { productAmount, baseFee, deliveryFee, total } = transaction.amounts;
  return {
    id: transaction.id,
    status: transaction.status,
    statusMessage: transaction.providerStatusMessage,
    productId: transaction.productId,
    customerId: transaction.customerId,
    // Relación 1:1: la entrega se crea con el mismo id de la transacción.
    deliveryId: transaction.id,
    quantity: transaction.quantity.value,
    productAmountInCents: productAmount.cents,
    baseFeeInCents: baseFee.cents,
    deliveryFeeInCents: deliveryFee.cents,
    totalInCents: total.cents,
    currency: total.currency,
    createdAt: transaction.createdAt.toISOString(),
    updatedAt: transaction.updatedAt.toISOString(),
  };
};
