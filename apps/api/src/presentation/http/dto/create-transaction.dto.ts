import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDefined,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_QUANTITY_PER_PURCHASE } from './quote.dto';

/**
 * Validación de forma en el borde HTTP (tipos, longitudes máximas). Las reglas de
 * negocio (formato de teléfono, longitud mínima de la dirección, etc.) las valida
 * el dominio, que es la fuente de verdad: así no se duplican aquí.
 */
export class CustomerDto {
  @ApiProperty({ example: 'Jane Doe' })
  @IsString()
  @MaxLength(120)
  fullName: string;

  @ApiProperty({ example: 'jane@example.com' })
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({ example: '3001234567' })
  @IsString()
  @MaxLength(20)
  phone: string;
}

export class DeliveryDto {
  @ApiProperty({ example: 'Calle 10 # 20-30' })
  @IsString()
  @MaxLength(200)
  addressLine: string;

  @ApiProperty({ example: 'Bogotá' })
  @IsString()
  @MaxLength(100)
  city: string;

  @ApiProperty({ example: 'Cundinamarca' })
  @IsString()
  @MaxLength(100)
  region: string;

  @ApiPropertyOptional({ example: '110111' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  postalCode?: string;
}

/** Solo el token de la tarjeta: el número, el CVC y la fecha nunca llegan al backend. */
export class PaymentDto {
  @ApiProperty({ description: 'Token de la tarjeta creado por el front con la llave pública' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  cardToken: string;

  @ApiProperty({ example: 1, minimum: 1, maximum: 36 })
  @IsInt()
  @Min(1)
  @Max(36)
  installments: number;

  @ApiProperty({ description: 'endUserPolicy.acceptanceToken de GET /payment-config' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  acceptanceToken: string;

  @ApiProperty({ description: 'personalDataAuth.acceptanceToken de GET /payment-config' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  acceptPersonalAuth: string;
}

/** Body de POST /transactions. No lleva montos: el backend los calcula. */
export class CreateTransactionBody {
  @ApiProperty({ example: 'a1b2c3d4-0001-4000-8000-000000000001' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  productId: string;

  @ApiProperty({ example: 1, minimum: 1, maximum: MAX_QUANTITY_PER_PURCHASE })
  @IsInt()
  @Min(1)
  @Max(MAX_QUANTITY_PER_PURCHASE)
  quantity: number;

  @ApiProperty({ type: CustomerDto })
  // @ValidateNested solo valida si el objeto viene; @IsDefined exige que venga.
  @IsDefined()
  @ValidateNested()
  @Type(() => CustomerDto)
  customer: CustomerDto;

  @ApiProperty({ type: DeliveryDto })
  // @ValidateNested solo valida si el objeto viene; @IsDefined exige que venga.
  @IsDefined()
  @ValidateNested()
  @Type(() => DeliveryDto)
  delivery: DeliveryDto;

  @ApiProperty({ type: PaymentDto })
  // @ValidateNested solo valida si el objeto viene; @IsDefined exige que venga.
  @IsDefined()
  @ValidateNested()
  @Type(() => PaymentDto)
  payment: PaymentDto;
}
