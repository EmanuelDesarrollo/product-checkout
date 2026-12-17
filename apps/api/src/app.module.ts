import { type DynamicModule, Module, type Provider } from '@nestjs/common';
import { GetPaymentConfigUseCase } from './application/use-cases/get-payment-config.use-case';
import { GetProductUseCase } from './application/use-cases/get-product.use-case';
import { GetProductsUseCase } from './application/use-cases/get-products.use-case';
import { GetQuoteUseCase } from './application/use-cases/get-quote.use-case';
import type { PaymentGateway } from './domain/ports/payment-gateway';
import type { ProductRepository } from './domain/ports/product-repository';
import { FeeCalculator } from './domain/services/fee-calculator';
import { Money } from './domain/value-objects/money';
import type { AppConfig } from './infrastructure/config/app-config';
import { InfrastructureModule } from './infrastructure/infrastructure.module';
import { PAYMENT_GATEWAY, PRODUCT_REPOSITORY } from './infrastructure/injection-tokens';
import { HealthController } from './presentation/http/controllers/health.controller';
import { PaymentConfigController } from './presentation/http/controllers/payment-config.controller';
import { ProductsController } from './presentation/http/controllers/products.controller';
import { QuotesController } from './presentation/http/controllers/quotes.controller';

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
      ],
      providers: useCaseProviders(config),
    };
  }
}
