import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { GetQuoteUseCase } from '../../../application/use-cases/get-quote.use-case';
import { mapAsync } from '../../../shared/result';
import { ErrorResponse } from '../dto/error.response';
import { QuoteQuery, QuoteResponse, toQuoteResponse } from '../dto/quote.dto';
import { unwrapOrThrow } from '../result-to-http';

@ApiTags('quotes')
@Controller('quotes')
export class QuotesController {
  constructor(private readonly getQuote: GetQuoteUseCase) {}

  @Get()
  @ApiOperation({ summary: 'Calcula producto + tarifa base + envío = total' })
  @ApiOkResponse({ type: QuoteResponse })
  @ApiBadRequestResponse({ type: ErrorResponse, description: 'Cantidad o producto inválidos' })
  @ApiNotFoundResponse({ type: ErrorResponse, description: 'PRODUCT_NOT_FOUND' })
  @ApiConflictResponse({ type: ErrorResponse, description: 'OUT_OF_STOCK' })
  @ApiInternalServerErrorResponse({ type: ErrorResponse })
  async quote(@Query() query: QuoteQuery): Promise<QuoteResponse> {
    return unwrapOrThrow(await mapAsync(this.getQuote.execute(query), toQuoteResponse));
  }
}
