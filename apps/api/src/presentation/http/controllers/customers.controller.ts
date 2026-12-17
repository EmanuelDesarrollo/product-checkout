import { Controller, Get, Param } from '@nestjs/common';
import {
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { GetCustomerUseCase } from '../../../application/use-cases/get-customer.use-case';
import { mapAsync } from '../../../shared/result';
import { CustomerResponse, toCustomerResponse } from '../dto/customer-delivery.response';
import { ErrorResponse } from '../dto/error.response';
import { unwrapOrThrow } from '../result-to-http';

@ApiTags('customers')
@Controller('customers')
export class CustomersController {
  constructor(private readonly getCustomer: GetCustomerUseCase) {}

  @Get(':id')
  @ApiOperation({ summary: 'Datos del cliente con email y teléfono enmascarados' })
  @ApiOkResponse({ type: CustomerResponse })
  @ApiNotFoundResponse({ type: ErrorResponse, description: 'CUSTOMER_NOT_FOUND' })
  @ApiInternalServerErrorResponse({ type: ErrorResponse })
  async findOne(@Param('id') id: string): Promise<CustomerResponse> {
    return unwrapOrThrow(await mapAsync(this.getCustomer.execute(id), toCustomerResponse));
  }
}
