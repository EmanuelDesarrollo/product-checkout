#!/usr/bin/env node
import { App, Tags } from 'aws-cdk-lib';
import * as path from 'node:path';
import { ApiStack } from '../lib/api-stack';
import { DataStack } from '../lib/data-stack';
import { WebStack } from '../lib/web-stack';

const app = new App();

// Cuenta y región salen del perfil de AWS con el que se ejecuta CDK (--profile checkout).
// us-east-2: la cuenta solo permite esta región (política de la organización de AWS).
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'us-east-2' };

/** Origen (https://host) de una URL obligatoria que llega por variable de entorno. */
const requiredOrigin = (name: string): string => {
  const value = process.env[name];
  if (!value || !/^https:\/\//.test(value)) {
    throw new Error(`${name} debe ser una URL https (la carga scripts/cdk.sh)`);
  }
  return new URL(value).origin;
};

// Orígenes extra para el CORS de la API (p. ej. el front local): -c corsOrigins=a,b
const extraCorsOrigins = String(app.node.tryGetContext('corsOrigins') ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const data = new DataStack(app, 'ProductCheckout-Data', { env });

const web = new WebStack(app, 'ProductCheckout-Web', {
  env,
  // Requiere `yarn workspace web build` con las VITE_* de producción (lo hace scripts/cdk.sh).
  webAssetsPath: path.join(__dirname, '../../apps/web/dist'),
  // CSP connect-src: el navegador solo puede llamar a la API y al proveedor (tokenización).
  // Se leen del entorno para no escribir la URL del proveedor en el repo.
  connectSources: [
    requiredOrigin('VITE_API_BASE_URL'),
    requiredOrigin('VITE_PAYMENT_PROVIDER_BASE_URL'),
  ],
});

new ApiStack(app, 'ProductCheckout-Api', {
  env,
  tables: data.tables,
  // Requiere `yarn workspace api build` antes (lo hace scripts/cdk.sh).
  lambdaEntry: path.join(__dirname, '../../apps/api/dist/lambda.js'),
  // El dominio de CloudFront llega del WebStack: CORS solo para el front desplegado.
  corsAllowedOrigins: [web.url, ...extraCorsOrigins],
});

// Etiqueta común para identificar (y costear) todos los recursos del proyecto.
Tags.of(app).add('project', 'product-checkout');
