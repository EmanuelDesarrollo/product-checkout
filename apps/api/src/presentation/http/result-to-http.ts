import { HttpException, HttpStatus } from '@nestjs/common';
import type { DomainError } from '../../domain/errors/domain-error';
import type { Result } from '../../shared/result';

/**
 * Status HTTP de cada error de dominio. Es un Record exhaustivo: si el dominio
 * agrega un código nuevo, TypeScript obliga a decidir aquí cómo se expone.
 */
const STATUS_BY_ERROR: Record<DomainError, HttpStatus> = {
  // Validación → 400
  INVALID_AMOUNT: HttpStatus.BAD_REQUEST,
  INVALID_QUANTITY: HttpStatus.BAD_REQUEST,
  INVALID_EMAIL: HttpStatus.BAD_REQUEST,
  INVALID_TRANSACTION_STATUS: HttpStatus.BAD_REQUEST,
  INVALID_PRODUCT_NAME: HttpStatus.BAD_REQUEST,
  INVALID_STOCK: HttpStatus.BAD_REQUEST,
  INVALID_FULL_NAME: HttpStatus.BAD_REQUEST,
  INVALID_PHONE: HttpStatus.BAD_REQUEST,
  INVALID_ADDRESS_LINE: HttpStatus.BAD_REQUEST,
  INVALID_CITY: HttpStatus.BAD_REQUEST,
  INVALID_REGION: HttpStatus.BAD_REQUEST,
  INVALID_POSTAL_CODE: HttpStatus.BAD_REQUEST,
  // No encontrado → 404
  PRODUCT_NOT_FOUND: HttpStatus.NOT_FOUND,
  TRANSACTION_NOT_FOUND: HttpStatus.NOT_FOUND,
  CUSTOMER_NOT_FOUND: HttpStatus.NOT_FOUND,
  DELIVERY_NOT_FOUND: HttpStatus.NOT_FOUND,
  // Conflicto con el estado actual → 409
  OUT_OF_STOCK: HttpStatus.CONFLICT,
  DUPLICATED_REQUEST: HttpStatus.CONFLICT,
  INVALID_STATUS_TRANSITION: HttpStatus.CONFLICT,
  // Infraestructura: el proveedor falló → 502; nuestra base falló → 500
  PAYMENT_PROVIDER_ERROR: HttpStatus.BAD_GATEWAY,
  PERSISTENCE_ERROR: HttpStatus.INTERNAL_SERVER_ERROR,
};

/** Mensaje legible por categoría. Nunca incluye detalles internos ni datos del usuario. */
const MESSAGE_BY_STATUS: Partial<Record<HttpStatus, string>> = {
  [HttpStatus.BAD_REQUEST]: 'The request has invalid data',
  [HttpStatus.NOT_FOUND]: 'The requested resource does not exist',
  [HttpStatus.CONFLICT]: 'The request conflicts with the current state of the resource',
  [HttpStatus.BAD_GATEWAY]: 'The payment provider is not available, try again later',
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'Unexpected error, try again later',
};

/** Cuerpo de error de la API: el código de dominio en `error` permite al front decidir qué mostrar. */
export interface ApiErrorBody {
  statusCode: number;
  error: string;
  message: string;
}

export const toHttpException = (error: DomainError): HttpException => {
  const statusCode = STATUS_BY_ERROR[error];
  const body: ApiErrorBody = { statusCode, error, message: MESSAGE_BY_STATUS[statusCode] ?? '' };
  return new HttpException(body, statusCode);
};

/**
 * Final del riel en la capa HTTP: devuelve el valor del camino feliz o lanza la
 * HttpException correspondiente, que Nest convierte en la respuesta de error.
 * Lanzar aquí es correcto: es el mecanismo de Nest y vive fuera del dominio.
 */
export const unwrapOrThrow = <T>(result: Result<T, DomainError>): T => {
  if (!result.ok) throw toHttpException(result.error);
  return result.value;
};
