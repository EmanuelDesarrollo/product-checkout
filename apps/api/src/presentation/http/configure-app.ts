import {
  BadRequestException,
  HttpStatus,
  type INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import helmet from 'helmet';
import type { AppConfig } from '../../infrastructure/config/app-config';
import { ApiExceptionFilter } from './api-exception.filter';
import type { ApiErrorBody } from './result-to-http';
import { setupSwagger } from './swagger';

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
export const configureApp = <T extends INestApplication>(
  app: T,
  { corsAllowedOrigins }: Pick<AppConfig, 'corsAllowedOrigins'>,
): T => {
  // Headers de seguridad (OWASP): HSTS, X-Content-Type-Options, X-Frame-Options, CSP, etc.
  app.use(helmet());
  // Solo los orígenes configurados (CloudFront en AWS, localhost en dev) pueden llamar la API.
  app.enableCors({
    origin: corsAllowedOrigins,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', 'Idempotency-Key'],
    maxAge: 600,
  });
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(validationPipe());
  app.useGlobalFilters(new ApiExceptionFilter());
  setupSwagger(app);
  return app;
};
