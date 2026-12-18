import { Controller, Get } from '@nestjs/common';
import { ApiBadGatewayResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetPaymentConfigUseCase } from '../../../application/use-cases/get-payment-config.use-case';
import { mapAsync } from '../../../shared/result';
import { ErrorResponse } from '../dto/error.response';
import { PaymentConfigResponse, toPaymentConfigResponse } from '../dto/payment-config.response';
import { unwrapOrThrow } from '../result-to-http';

@ApiTags('payment-config')
@Controller('payment-config')
export class PaymentConfigController {
  constructor(private readonly getPaymentConfig: GetPaymentConfigUseCase) {}

  @Get()
  @ApiOperation({ summary: 'Tokens de aceptación y enlaces a los términos del proveedor' })
  @ApiOkResponse({ type: PaymentConfigResponse })
  @ApiBadGatewayResponse({ type: ErrorResponse, description: 'PAYMENT_PROVIDER_ERROR' })
  async get(): Promise<PaymentConfigResponse> {
    return unwrapOrThrow(await mapAsync(this.getPaymentConfig.execute(), toPaymentConfigResponse));
  }
}
