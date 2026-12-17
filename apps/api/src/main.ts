import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { getConfig } from './infrastructure/config/config-loader';
import { configureApp } from './presentation/http/configure-app';

/** Arranque local (yarn workspace api dev). En AWS el punto de entrada es lambda.ts. */
async function bootstrap(): Promise<void> {
  try {
    // yarn workspace ejecuta desde apps/api; el .env vive en la raíz del monorepo.
    process.loadEnvFile('../../.env');
  } catch {
    // Sin .env se usan las variables del entorno.
  }

  const config = await getConfig();
  const app = configureApp(await NestFactory.create(AppModule.forRoot(config)), config);
  await app.listen(config.port);
}

void bootstrap();
