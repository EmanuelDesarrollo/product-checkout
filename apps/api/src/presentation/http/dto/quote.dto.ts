import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, Max, MaxLength, Min } from 'class-validator';
import type { QuoteResult } from '../../../application/use-cases/get-quote.use-case';

/** Máximo de unidades por compra: evita montos absurdos antes de llegar al dominio. */
export const MAX_QUANTITY_PER_PURCHASE = 10;

/** Query de GET /quotes. Los query params llegan como string: @Type los convierte a número. */
export class QuoteQuery {
  @ApiProperty({ example: 'a1b2c3d4-0001-4000-8000-000000000001' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  productId: string;

  @ApiProperty({ example: 1, minimum: 1, maximum: MAX_QUANTITY_PER_PURCHASE })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_QUANTITY_PER_PURCHASE)
  quantity: number;
}

/** Montos calculados por el backend. El front solo los muestra, nunca los calcula. */
export class QuoteResponse {
  @ApiProperty({ example: 'a1b2c3d4-0001-4000-8000-000000000001' })
  productId: string;

  @ApiProperty({ example: 1 })
  quantity: number;

  @ApiProperty({ example: 25_000_000, description: 'Precio unitario × cantidad, en centavos' })
  productAmountInCents: number;

  @ApiProperty({ example: 300_000, description: 'Tarifa base, siempre se cobra' })
  baseFeeInCents: number;

  @ApiProperty({ example: 1_000_000, description: 'Tarifa de envío' })
  deliveryFeeInCents: number;

  @ApiProperty({ example: 26_300_000 })
  totalInCents: number;

  @ApiProperty({ example: 'COP' })
  currency: string;
}

export const toQuoteResponse = ({ productId, quantity, amounts }: QuoteResult): QuoteResponse => ({
  productId,
  quantity: quantity.value,
  productAmountInCents: amounts.productAmount.cents,
  baseFeeInCents: amounts.baseFee.cents,
  deliveryFeeInCents: amounts.deliveryFee.cents,
  totalInCents: amounts.total.cents,
  currency: amounts.total.currency,
});
