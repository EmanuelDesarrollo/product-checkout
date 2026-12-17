import { ApiProperty } from '@nestjs/swagger';
import type { AcceptanceTokens } from '../../../domain/ports/payment-gateway';

export class AcceptanceDocumentResponse {
  @ApiProperty({
    description: 'Token que se envía en POST /transactions para probar la aceptación',
  })
  acceptanceToken: string;

  @ApiProperty({
    example: 'https://example.com/terms.pdf',
    description: 'Documento a mostrar al usuario',
  })
  permalink: string;
}

/**
 * Lo que el front necesita para el paso de términos: los dos documentos a aceptar.
 * Los tokens vencen (≈1 hora), por eso el front los pide justo antes del resumen.
 */
export class PaymentConfigResponse {
  @ApiProperty({ type: AcceptanceDocumentResponse, description: 'Política de uso (obligatoria)' })
  endUserPolicy: AcceptanceDocumentResponse;

  @ApiProperty({
    type: AcceptanceDocumentResponse,
    description: 'Autorización de tratamiento de datos personales',
  })
  personalDataAuth: AcceptanceDocumentResponse;
}

export const toPaymentConfigResponse = ({
  endUserPolicy,
  personalDataAuth,
}: AcceptanceTokens): PaymentConfigResponse => ({
  endUserPolicy: { acceptanceToken: endUserPolicy.token, permalink: endUserPolicy.permalink },
  personalDataAuth: {
    acceptanceToken: personalDataAuth.token,
    permalink: personalDataAuth.permalink,
  },
});
