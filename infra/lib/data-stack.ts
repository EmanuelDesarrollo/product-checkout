import { RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import { AttributeType, BillingMode, type ITable, Table } from 'aws-cdk-lib/aws-dynamodb';
import type { Construct } from 'constructs';

export interface CheckoutTables {
  products: ITable;
  customers: ITable;
  transactions: ITable;
  deliveries: ITable;
}

/** Prefijo común de los recursos para identificarlos en la consola de AWS. */
export const RESOURCE_PREFIX = 'product-checkout';

/**
 * Las 4 tablas de DynamoDB. Mismo diseño que la referencia local
 * (apps/api/src/infrastructure/persistence/dynamodb/table-definitions.ts):
 * PK id (string), on-demand y los GSIs email-index y transactionId-index.
 */
export class DataStack extends Stack {
  readonly tables: CheckoutTables;

  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const table = (name: string, index?: { name: string; attribute: string }): Table => {
      const created = new Table(this, `${name}Table`, {
        tableName: `${RESOURCE_PREFIX}-${name}`,
        partitionKey: { name: 'id', type: AttributeType.STRING },
        // On-demand: se paga por petición, ideal para tráfico bajo e impredecible.
        billingMode: BillingMode.PAY_PER_REQUEST,
        // Copias continuas para restaurar ante un borrado accidental.
        pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
        // Los datos sobreviven a un `cdk destroy`: borrarlos debe ser una decisión manual.
        removalPolicy: RemovalPolicy.RETAIN,
      });
      if (index) {
        created.addGlobalSecondaryIndex({
          indexName: index.name,
          partitionKey: { name: index.attribute, type: AttributeType.STRING },
        });
      }
      return created;
    };

    this.tables = {
      products: table('products'),
      customers: table('customers', { name: 'email-index', attribute: 'email' }),
      transactions: table('transactions'),
      deliveries: table('deliveries', { name: 'transactionId-index', attribute: 'transactionId' }),
    };
  }
}
