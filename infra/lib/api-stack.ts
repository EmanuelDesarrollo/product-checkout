import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib';
import { HttpApi, HttpStage } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Architecture, Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import type { Construct } from 'constructs';
import { type CheckoutTables, RESOURCE_PREFIX } from './data-stack';

/** Prefijo de los parámetros SSM que lee la API (debe coincidir con ssm-parameters.ts). */
export const SSM_PARAMETERS_PREFIX = `/${RESOURCE_PREFIX}/`;

export interface ApiStackProps extends StackProps {
  tables: CheckoutTables;
  /** JS ya compilado por `nest build`: tsc emite la metadata de decoradores que Nest necesita. */
  lambdaEntry: string;
  /** Orígenes que pueden llamar la API desde el navegador (CloudFront y/o localhost). */
  corsAllowedOrigins: string[];
}

/** Límites de API Gateway: protegen la Lambda y el costo ante abuso (OWASP). */
export const THROTTLING = { rateLimit: 20, burstLimit: 50 };

/**
 * NestJS completo en una sola Lambda detrás de un HTTP API de API Gateway.
 * Todas las rutas (incluido /docs de Swagger) llegan a la Lambda por la ruta $default.
 */
export class ApiStack extends Stack {
  readonly apiUrl: string;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);
    const { tables } = props;

    const handler = new NodejsFunction(this, 'ApiFunction', {
      functionName: `${RESOURCE_PREFIX}-api`,
      entry: props.lambdaEntry,
      handler: 'handler',
      runtime: Runtime.NODEJS_22_X,
      // ARM (Graviton): ~20% más barato y suficiente para Nest.
      architecture: Architecture.ARM_64,
      // Nest tarda más en el arranque en frío con poca memoria (la CPU escala con ella).
      memorySize: 1024,
      // Mayor que el timeout de 10 s del adaptador del proveedor de pagos.
      timeout: Duration.seconds(15),
      logGroup: new LogGroup(this, 'ApiLogs', { retention: RetentionDays.ONE_WEEK }),
      environment: {
        NODE_ENV: 'production',
        NODE_OPTIONS: '--enable-source-maps',
        // Solo valores no sensibles: los secretos se leen de SSM al arrancar.
        SSM_PARAMETERS_PREFIX,
        PRODUCTS_TABLE: tables.products.tableName,
        CUSTOMERS_TABLE: tables.customers.tableName,
        TRANSACTIONS_TABLE: tables.transactions.tableName,
        DELIVERIES_TABLE: tables.deliveries.tableName,
        CORS_ALLOWED_ORIGINS: props.corsAllowedOrigins.join(','),
      },
      bundling: {
        format: OutputFormat.CJS,
        sourceMap: true,
        // Nest resuelve algunos providers por nombre de clase: no se renombran.
        keepNames: true,
        // Paquetes opcionales que Nest y class-transformer cargan solo si existen.
        externalModules: [
          '@aws-sdk/*',
          '@nestjs/microservices',
          '@nestjs/websockets',
          '@nestjs/websockets/socket-module',
          '@nestjs/microservices/microservices-module',
          'class-transformer/storage',
          '@fastify/static',
        ],
        // Swagger UI sirve sus archivos estáticos desde disco: se instala tal cual.
        nodeModules: ['swagger-ui-dist'],
      },
    });

    // Mínimo privilegio: lectura/escritura solo en sus 4 tablas (incluye los GSIs).
    Object.values(tables).forEach((table) => table.grantReadWriteData(handler));
    // Solo sus parámetros SSM. La llave KMS administrada aws/ssm ya permite descifrar
    // a los principales de la cuenta cuando la petición viene a través de SSM.
    handler.addToRolePolicy(
      new PolicyStatement({
        actions: ['ssm:GetParameters'],
        resources: [
          `arn:aws:ssm:${this.region}:${this.account}:parameter${SSM_PARAMETERS_PREFIX}*`,
        ],
      }),
    );

    const api = new HttpApi(this, 'HttpApi', {
      apiName: `${RESOURCE_PREFIX}-api`,
      defaultIntegration: new HttpLambdaIntegration('LambdaIntegration', handler),
      // El stage se crea aparte para poder configurar el throttling.
      createDefaultStage: false,
    });
    // Stage $default: las URLs no llevan prefijo de stage, así Swagger funciona sin ajustes.
    new HttpStage(this, 'DefaultStage', {
      httpApi: api,
      stageName: '$default',
      autoDeploy: true,
      throttle: THROTTLING,
    });

    this.apiUrl = api.apiEndpoint;
    new CfnOutput(this, 'ApiUrl', { value: `${api.apiEndpoint}/api/v1` });
    new CfnOutput(this, 'SwaggerUrl', { value: `${api.apiEndpoint}/docs` });
  }
}
