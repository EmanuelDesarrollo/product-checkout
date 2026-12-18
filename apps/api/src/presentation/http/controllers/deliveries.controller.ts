import { Controller, Get, Param } from '@nestjs/common';
import {
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { GetDeliveryUseCase } from '../../../application/use-cases/get-delivery.use-case';
import { mapAsync } from '../../../shared/result';
import { DeliveryResponse, toDeliveryResponse } from '../dto/customer-delivery.response';
import { ErrorResponse } from '../dto/error.response';
import { unwrapOrThrow } from '../result-to-http';

@ApiTags('deliveries')
@Controller('deliveries')
export class DeliveriesController {
  constructor(private readonly getDelivery: GetDeliveryUseCase) {}

  @Get(':id')
  @ApiOperation({ summary: 'Datos de la entrega y su estado (PENDING, ASSIGNED, CANCELLED)' })
  @ApiOkResponse({ type: DeliveryResponse })
  @ApiNotFoundResponse({ type: ErrorResponse, description: 'DELIVERY_NOT_FOUND' })
  @ApiInternalServerErrorResponse({ type: ErrorResponse })
  async findOne(@Param('id') id: string): Promise<DeliveryResponse> {
    return unwrapOrThrow(await mapAsync(this.getDelivery.execute(id), toDeliveryResponse));
  }
}
