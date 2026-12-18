import 'reflect-metadata';
import serverlessExpress from '@codegenie/serverless-express';
import { NestFactory } from '@nestjs/core';
import type { Handler } from 'aws-lambda';
import { AppModule } from './app.module';
import { getConfig } from './infrastructure/config/config-loader';
import { configureApp } from './presentation/http/configure-app';

/**
 * Handler de Lambda: la app Nest completa detrás de API Gateway.
 * Se construye una sola vez por instancia (arranque en frío) y las invocaciones
 * siguientes la reutilizan; la config (secretos de SSM) también queda cacheada.
 */
let cachedHandler: Promise<Handler> | undefined;

const bootstrap = async (): Promise<Handler> => {
  const config = await getConfig();
  const app = configureApp(
    await NestFactory.create(AppModule.forRoot(config), { logger: ['error', 'warn'] }),
    config,
  );
  await app.init();
  return serverlessExpress({ app: app.getHttpAdapter().getInstance() });
};

export const handler: Handler = async (event, context, callback) => {
  cachedHandler ??= bootstrap().catch((error: unknown) => {
    // Si el arranque falla (p. ej. SSM no responde) se reintenta en la próxima invocación.
    cachedHandler = undefined;
    throw error;
  });
  const server = await cachedHandler;
  return server(event, context, callback);
};
