import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiErrorBody } from './result-to-http';

interface JsonResponse {
  status(code: number): { json(body: unknown): void };
}

/** Los códigos de la API son UPPER_SNAKE_CASE; Nest usa frases como "Not Found". */
const API_ERROR_CODE = /^[A-Z][A-Z0-9_]*$/;

const isApiErrorBody = (value: unknown): value is ApiErrorBody =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as ApiErrorBody).message === 'string' &&
  API_ERROR_CODE.test(String((value as ApiErrorBody).error));

/** NOT_FOUND, METHOD_NOT_ALLOWED, ... a partir del código numérico. */
const statusName = (status: number): string => HttpStatus[status] ?? 'HTTP_ERROR';

/**
 * Último filtro: garantiza que TODA respuesta de error tenga la forma
 * { statusCode, error, message }, incluso rutas inexistentes, JSON mal formado
 * o excepciones inesperadas. Nunca devuelve stack traces ni detalles internos.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ApiExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<JsonResponse>();
    const body = this.toBody(exception);
    response.status(body.statusCode).json(body);
  }

  private toBody(exception: unknown): ApiErrorBody {
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const original = exception.getResponse();
      // Errores ya formateados por la API (dominio, validación, Idempotency-Key).
      if (isApiErrorBody(original)) return { ...original, statusCode };
      // Errores propios de Nest/Express (404 de ruta, JSON inválido, ...).
      return { statusCode, error: statusName(statusCode), message: exception.message };
    }
    // Fallo inesperado (bug): se registra solo el error, nunca el body de la petición,
    // que podría tener tokens o datos personales.
    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'INTERNAL_ERROR',
      message: 'Unexpected error, try again later',
    };
  }
}
