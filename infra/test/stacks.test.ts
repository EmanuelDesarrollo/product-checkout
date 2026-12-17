import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import * as path from 'node:path';
import { ApiStack, THROTTLING } from '../lib/api-stack';
import { DataStack } from '../lib/data-stack';

const env = { account: '123456789012', region: 'us-east-2' };

const synth = () => {
  // Sin bundling: los tests validan la infraestructura, no empaquetan la API.
  const app = new App({ context: { 'aws:cdk:bundling-stacks': [] } });
  const data = new DataStack(app, 'Data', { env });
  const api = new ApiStack(app, 'Api', {
    env,
    tables: data.tables,
    lambdaEntry: path.join(__dirname, 'fixtures/handler.js'),
    corsAllowedOrigins: ['http://localhost:5173', 'https://shop.test'],
  });
  return { data: Template.fromStack(data), api: Template.fromStack(api) };
};

describe('DataStack', () => {
  const { data } = synth();

  it('creates the four on-demand tables keyed by id', () => {
    data.resourceCountIs('AWS::DynamoDB::Table', 4);
    for (const name of ['products', 'customers', 'transactions', 'deliveries']) {
      data.hasResourceProperties('AWS::DynamoDB::Table', {
        TableName: `product-checkout-${name}`,
        BillingMode: 'PAY_PER_REQUEST',
        KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }],
        PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
      });
    }
  });

  it('keeps the data when the stack is deleted', () => {
    const tables = data.findResources('AWS::DynamoDB::Table');
    for (const table of Object.values(tables)) {
      expect(table.DeletionPolicy).toBe('Retain');
    }
  });

  it.each([
    ['customers', 'email-index', 'email'],
    ['deliveries', 'transactionId-index', 'transactionId'],
  ])('adds the GSI of %s', (table, indexName, attribute) => {
    data.hasResourceProperties('AWS::DynamoDB::Table', {
      TableName: `product-checkout-${table}`,
      GlobalSecondaryIndexes: [
        Match.objectLike({
          IndexName: indexName,
          KeySchema: [{ AttributeName: attribute, KeyType: 'HASH' }],
          Projection: { ProjectionType: 'ALL' },
        }),
      ],
    });
  });
});

describe('ApiStack', () => {
  const { api } = synth();

  it('runs the API on Node 22 ARM with only non sensitive environment variables', () => {
    api.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'product-checkout-api',
      Runtime: 'nodejs22.x',
      Architectures: ['arm64'],
      Timeout: 15,
      Environment: {
        Variables: Match.objectLike({
          NODE_ENV: 'production',
          SSM_PARAMETERS_PREFIX: '/product-checkout/',
          CORS_ALLOWED_ORIGINS: 'http://localhost:5173,https://shop.test',
          PRODUCTS_TABLE: Match.anyValue(),
        }),
      },
    });
  });

  it('never puts payment provider secrets in the Lambda environment', () => {
    const functions = api.findResources('AWS::Lambda::Function');
    const serialized = JSON.stringify(functions);
    expect(serialized).not.toMatch(/PAYMENT_PROVIDER_/);
  });

  it('can read only its own SSM parameters', () => {
    api.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: 'ssm:GetParameters',
            Effect: 'Allow',
            Resource: 'arn:aws:ssm:us-east-2:123456789012:parameter/product-checkout/*',
          }),
        ]),
      },
    });
  });

  it('grants DynamoDB access without wildcard resources', () => {
    const policies = api.findResources('AWS::IAM::Policy');
    const statements = Object.values(policies).flatMap(
      (policy) =>
        policy.Properties.PolicyDocument.Statement as { Action: unknown; Resource: unknown }[],
    );
    const dynamo = statements.filter((statement) =>
      JSON.stringify(statement.Action).includes('dynamodb:'),
    );

    expect(dynamo.length).toBeGreaterThan(0);
    for (const statement of dynamo) {
      expect(JSON.stringify(statement.Resource)).not.toBe('"*"');
    }
  });

  it('exposes the Lambda through an HTTP API $default stage with throttling', () => {
    api.resourceCountIs('AWS::ApiGatewayV2::Api', 1);
    api.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
      StageName: '$default',
      AutoDeploy: true,
      DefaultRouteSettings: {
        ThrottlingRateLimit: THROTTLING.rateLimit,
        ThrottlingBurstLimit: THROTTLING.burstLimit,
      },
    });
    api.hasResourceProperties('AWS::ApiGatewayV2::Route', { RouteKey: '$default' });
  });

  it('outputs the API and Swagger URLs', () => {
    api.hasOutput('ApiUrl', {});
    api.hasOutput('SwaggerUrl', {});
  });
});
