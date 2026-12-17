import { ApiProperty } from '@nestjs/swagger';
import type { ApiErrorBody } from '../result-to-http';

/** Forma de todas las respuestas de error, documentada en Swagger. */
export class ErrorResponse implements ApiErrorBody {
  @ApiProperty({ example: 404 })
  statusCode: number;

  @ApiProperty({ example: 'PRODUCT_NOT_FOUND', description: 'Código de error de dominio' })
  error: string;

  @ApiProperty({ example: 'The requested resource does not exist' })
  message: string;
}
