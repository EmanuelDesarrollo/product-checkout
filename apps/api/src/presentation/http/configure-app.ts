import {
  BadRequestException,
  HttpStatus,
  type INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import type { ApiErrorBody } from './result-to-http';

export const API_PREFIX = 'api/v1';

/** Junta los mensajes de class-validator, incluidos los de objetos anidados. */
const collectMessages = (errors: ValidationError[]): string[] =>
  errors.flatMap((error) => [
    ...Object.values(error.constraints ?? {}),
    ...collectMessages(error.children ?? []),
  ]);

/**
 * Validación global de DTOs. Los errores salen con la misma forma que los de dominio
 * ({ statusCode, error, message }), así el front maneja un solo formato.
 */
export const validationPipe = (): ValidationPipe =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => {
      const body: ApiErrorBody = {
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'VALIDATION_ERROR',
        message: collectMessages(errors).join('; '),
      };
      return new BadRequestException(body);
    },
  });

/**
 * Configuración HTTP compartida por main.ts (local), lambda.ts y los tests,
 * para que los tres se comporten igual.
 */
export const configureApp = <T extends INestApplication>(app: T): T => {
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(validationPipe());
  return app;
};
