#!/usr/bin/env node
import { App, Tags } from 'aws-cdk-lib';
import * as path from 'node:path';
import { ApiStack } from '../lib/api-stack';
import { DataStack } from '../lib/data-stack';

const app = new App();

// Cuenta y región salen del perfil de AWS con el que se ejecuta CDK (--profile checkout).
// us-east-2: la cuenta solo permite esta región (política de la organización de AWS).
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'us-east-2' };

// Orígenes permitidos por CORS. Hoy solo el front local; al desplegar el WebStack se
// agrega el dominio de CloudFront: `cdk deploy -c corsOrigins=https://xxx.cloudfront.net`.
const corsAllowedOrigins = String(app.node.tryGetContext('corsOrigins') ?? 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const data = new DataStack(app, 'ProductCheckout-Data', { env });

new ApiStack(app, 'ProductCheckout-Api', {
  env,
  tables: data.tables,
  // Requiere `yarn workspace api build` antes (los scripts synth/deploy ya lo hacen).
  lambdaEntry: path.join(__dirname, '../../apps/api/dist/lambda.js'),
  corsAllowedOrigins,
});

// Etiqueta común para identificar (y costear) todos los recursos del proyecto.
Tags.of(app).add('project', 'product-checkout');
