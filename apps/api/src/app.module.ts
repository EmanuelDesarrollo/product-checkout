import { type DynamicModule, Module, type Provider } from '@nestjs/common';
import { TransactionSettlement } from './application/services/transaction-settlement';
import { CreateTransactionUseCase } from './application/use-cases/create-transaction.use-case';
import { GetCustomerUseCase } from './application/use-cases/get-customer.use-case';
import { GetDeliveryUseCase } from './application/use-cases/get-delivery.use-case';
import { GetPaymentConfigUseCase } from './application/use-cases/get-payment-config.use-case';
import { GetProductUseCase } from './application/use-cases/get-product.use-case';
import { GetProductsUseCase } from './application/use-cases/get-products.use-case';
import { GetQuoteUseCase } from './application/use-cases/get-quote.use-case';
import { SyncTransactionStatusUseCase } from './application/use-cases/sync-transaction-status.use-case';
import type { Clock } from './domain/ports/clock';
import type { CustomerRepository } from './domain/ports/customer-repository';
import type { DeliveryRepository } from './domain/ports/delivery-repository';
import type { IdGenerator } from './domain/ports/id-generator';
import type { PaymentGateway } from './domain/ports/payment-gateway';
import type { ProductRepository } from './domain/ports/product-repository';
import type { TransactionRepository } from './domain/ports/transaction-repository';
import { FeeCalculator } from './domain/services/fee-calculator';
import { Money } from './domain/value-objects/money';
import type { AppConfig } from './infrastructure/config/app-config';
import { InfrastructureModule } from './infrastructure/infrastructure.module';
import {
  CLOCK,
  CUSTOMER_REPOSITORY,
  DELIVERY_REPOSITORY,
  ID_GENERATOR,
  PAYMENT_GATEWAY,
  PRODUCT_REPOSITORY,
  TRANSACTION_REPOSITORY,
} from './infrastructure/injection-tokens';
import { CustomersController } from './presentation/http/controllers/customers.controller';
import { DeliveriesController } from './presentation/http/controllers/deliveries.controller';
import { HealthController } from './presentation/http/controllers/health.controller';
import { PaymentConfigController } from './presentation/http/controllers/payment-config.controller';
import { ProductsController } from './presentation/http/controllers/products.controller';
import { QuotesController } from './presentation/http/controllers/quotes.controller';
import { TransactionsController } from './presentation/http/controllers/transactions.controller';

/** Las tarifas vienen de config (enteros ya validados), así que Money.fromCents no falla. */
const feeCalculatorFrom = ({ fees }: AppConfig): FeeCalculator => {
  const baseFee = Money.fromCents(fees.baseFeeInCents);
  const deliveryFee = Money.fromCents(fees.deliveryFeeInCents);
  if (!baseFee.ok || !deliveryFee.ok) throw new Error('Invalid fee configuration');
  return new FeeCalculator({ baseFee: baseFee.value, deliveryFee: deliveryFee.value });
};

/**
 * Los casos de uso no tienen decoradores de Nest (la capa de aplicación no conoce
 * el framework), por eso se construyen con useFactory recibiendo los puertos por token.
 */
const useCaseProviders = (config: AppConfig): Provider[] => [
  { provide: FeeCalculator, useFactory: () => feeCalculatorFrom(config) },
  {
    provide: GetProductsUseCase,
    useFactory: (products: ProductRepository) => new GetProductsUseCase(products),
    inject: [PRODUCT_REPOSITORY],
  },
  {
    provide: GetProductUseCase,
    useFactory: (products: ProductRepository) => new GetProductUseCase(products),
    inject: [PRODUCT_REPOSITORY],
  },
  {
    provide: GetQuoteUseCase,
    useFactory: (products: ProductRepository, fees: FeeCalculator) =>
      new GetQuoteUseCase(products, fees),
    inject: [PRODUCT_REPOSITORY, FeeCalculator],
  },
  {
    provide: GetPaymentConfigUseCase,
    useFactory: (gateway: PaymentGateway) => new GetPaymentConfigUseCase(gateway),
    inject: [PAYMENT_GATEWAY],
  },
  {
    // Servicio de aplicación compartido por CreateTransaction y SyncTransactionStatus.
    provide: TransactionSettlement,
    useFactory: (
      transactions: TransactionRepository,
      deliveries: DeliveryRepository,
      products: ProductRepository,
      clock: Clock,
    ) => new TransactionSettlement(transactions, deliveries, products, clock),
    inject: [TRANSACTION_REPOSITORY, DELIVERY_REPOSITORY, PRODUCT_REPOSITORY, CLOCK],
  },
  {
    provide: CreateTransactionUseCase,
    useFactory: (
      transactions: TransactionRepository,
      products: ProductRepository,
      customers: CustomerRepository,
      deliveries: DeliveryRepository,
      gateway: PaymentGateway,
      settlement: TransactionSettlement,
      fees: FeeCalculator,
      ids: IdGenerator,
      clock: Clock,
    ) =>
      new CreateTransactionUseCase(
        transactions,
        products,
        customers,
        deliveries,
        gateway,
        settlement,
        fees,
        ids,
        clock,
      ),
    inject: [
      TRANSACTION_REPOSITORY,
      PRODUCT_REPOSITORY,
      CUSTOMER_REPOSITORY,
      DELIVERY_REPOSITORY,
      PAYMENT_GATEWAY,
      TransactionSettlement,
      FeeCalculator,
      ID_GENERATOR,
      CLOCK,
    ],
  },
  {
    provide: SyncTransactionStatusUseCase,
    useFactory: (
      transactions: TransactionRepository,
      gateway: PaymentGateway,
      settlement: TransactionSettlement,
    ) => new SyncTransactionStatusUseCase(transactions, gateway, settlement),
    inject: [TRANSACTION_REPOSITORY, PAYMENT_GATEWAY, TransactionSettlement],
  },
  {
    provide: GetCustomerUseCase,
    useFactory: (customers: CustomerRepository) => new GetCustomerUseCase(customers),
    inject: [CUSTOMER_REPOSITORY],
  },
  {
    provide: GetDeliveryUseCase,
    useFactory: (deliveries: DeliveryRepository) => new GetDeliveryUseCase(deliveries),
    inject: [DELIVERY_REPOSITORY],
  },
];

/** Raíz del wiring. Se construye con la config ya resuelta (env local o SSM en Lambda). */
@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [InfrastructureModule.forRoot(config)],
      controllers: [
        HealthController,
        ProductsController,
        QuotesController,
        PaymentConfigController,
        TransactionsController,
        CustomersController,
        DeliveriesController,
      ],
      providers: useCaseProviders(config),
    };
  }
}
