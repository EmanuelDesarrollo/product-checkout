import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export const DOCS_PATH = 'docs';

/** Swagger UI en /docs y el documento OpenAPI en /docs-json (fuera del prefijo /api/v1). */
export const setupSwagger = (app: INestApplication): void => {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Product Checkout API')
      .setDescription(
        'Checkout de un producto pagado con tarjeta a través de un proveedor de pagos externo. ' +
          'Todos los montos están en centavos COP (enteros).',
      )
      .setVersion('1.0')
      .build(),
  );
  SwaggerModule.setup(DOCS_PATH, app, document, { jsonDocumentUrl: `${DOCS_PATH}-json` });
};
