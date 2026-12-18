import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { Customer } from '../../../domain/entities/customer';
import type { Delivery } from '../../../domain/entities/delivery';

/** Deja visibles solo los últimos 4 dígitos: 3001234567 → ******4567. */
export const maskPhone = (phone: string): string =>
  phone.length <= 4 ? '****' : `${'*'.repeat(phone.length - 4)}${phone.slice(-4)}`;

/**
 * Cliente en respuestas públicas: email y teléfono enmascarados (OWASP).
 * Cualquiera con el id podría consultarlo, así que nunca se exponen completos.
 */
export class CustomerResponse {
  @ApiProperty({ example: 'f3e2d1c0-0000-4000-8000-000000000000' })
  id: string;

  @ApiProperty({ example: 'Jane Doe' })
  fullName: string;

  @ApiProperty({ example: 'j***@example.com' })
  email: string;

  @ApiProperty({ example: '******4567' })
  phone: string;
}

export const toCustomerResponse = (customer: Customer): CustomerResponse => ({
  id: customer.id,
  fullName: customer.fullName,
  email: customer.email.mask(),
  phone: maskPhone(customer.phone),
});

export class DeliveryResponse {
  @ApiProperty({ example: 'd1e2f3a4-0000-4000-8000-000000000000' })
  id: string;

  @ApiProperty({ example: '0b7c6f4e-1d2a-4c3b-9e8f-7a6b5c4d3e2f' })
  transactionId: string;

  @ApiProperty({ example: 'a1b2c3d4-0001-4000-8000-000000000001' })
  productId: string;

  @ApiProperty({ example: 1 })
  quantity: number;

  @ApiProperty({ example: 'Jane Doe' })
  recipientName: string;

  @ApiProperty({ example: '******4567' })
  phone: string;

  @ApiProperty({ example: 'Calle 10 # 20-30' })
  addressLine: string;

  @ApiProperty({ example: 'Bogotá' })
  city: string;

  @ApiProperty({ example: 'Cundinamarca' })
  region: string;

  @ApiPropertyOptional({ example: '110111' })
  postalCode?: string;

  @ApiProperty({ enum: ['PENDING', 'ASSIGNED', 'CANCELLED'], example: 'ASSIGNED' })
  status: string;
}

export const toDeliveryResponse = (delivery: Delivery): DeliveryResponse => ({
  id: delivery.id,
  transactionId: delivery.transactionId,
  productId: delivery.productId,
  quantity: delivery.quantity.value,
  recipientName: delivery.recipientName,
  phone: maskPhone(delivery.phone),
  addressLine: delivery.address.addressLine,
  city: delivery.address.city,
  region: delivery.address.region,
  postalCode: delivery.address.postalCode,
  status: delivery.status,
});
