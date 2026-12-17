import {
  BadRequestException,
  Body,
  Controller,
  createParamDecorator,
  type ExecutionContext,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CreateTransactionUseCase } from '../../../application/use-cases/create-transaction.use-case';
import { SyncTransactionStatusUseCase } from '../../../application/use-cases/sync-transaction-status.use-case';
import { mapAsync } from '../../../shared/result';
import { CreateTransactionBody } from '../dto/create-transaction.dto';
import { ErrorResponse } from '../dto/error.response';
import { toTransactionResponse, TransactionResponse } from '../dto/transaction.response';
import type { ApiErrorBody } from '../result-to-http';
import { unwrapOrThrow } from '../result-to-http';

export const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';

/** Exige el header como UUID v4; si falta o es inválido responde 400 con el formato de la API. */
const idempotencyKeyPipe = new ParseUUIDPipe({
  version: '4',
  exceptionFactory: () => {
    const body: ApiErrorBody = {
      statusCode: HttpStatus.BAD_REQUEST,
      error: 'INVALID_IDEMPOTENCY_KEY',
      message: 'The Idempotency-Key header must be a UUID v4',
    };
    return new BadRequestException(body);
  },
});

/**
 * Lee el header Idempotency-Key. Es un decorador propio porque @Headers() de Nest no
 * acepta pipes, y aquí el pipe es el que valida que sea un UUID v4.
 */
const IdempotencyKey = createParamDecorator(
  (_data: unknown, context: ExecutionContext): unknown =>
    context.switchToHttp().getRequest<{ headers: Record<string, unknown> }>().headers[
      IDEMPOTENCY_KEY_HEADER
    ],
);

/** Solo lo que el controller necesita de la respuesta de Express, sin acoplarse a sus tipos. */
interface StatusSetter {
  status(code: number): unknown;
}

@ApiTags('transactions')
@ApiInternalServerErrorResponse({ type: ErrorResponse })
@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly createTransaction: CreateTransactionUseCase,
    private readonly syncTransactionStatus: SyncTransactionStatusUseCase,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'Crea la transacción en PENDING, reserva stock y cobra con el token de la tarjeta',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description:
      'UUID v4 generado por el front. Reintentos con la misma llave no cobran dos veces.',
  })
  @ApiCreatedResponse({ type: TransactionResponse, description: 'Transacción nueva' })
  @ApiOkResponse({
    type: TransactionResponse,
    description: 'La llave ya existía: transacción previa',
  })
  @ApiBadRequestResponse({ type: ErrorResponse, description: 'Datos o Idempotency-Key inválidos' })
  @ApiNotFoundResponse({ type: ErrorResponse, description: 'PRODUCT_NOT_FOUND' })
  @ApiConflictResponse({ type: ErrorResponse, description: 'OUT_OF_STOCK' })
  @ApiBadGatewayResponse({ type: ErrorResponse, description: 'PAYMENT_PROVIDER_ERROR' })
  async create(
    @IdempotencyKey(idempotencyKeyPipe) idempotencyKey: string,
    @Body() body: CreateTransactionBody,
    @Res({ passthrough: true }) response: StatusSetter,
  ): Promise<TransactionResponse> {
    const { transaction, created } = unwrapOrThrow(
      await this.createTransaction.execute({ idempotencyKey, ...body }),
    );
    // 201 si se creó ahora; 200 si es un reintento con una llave ya usada.
    response.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return toTransactionResponse(transaction);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Estado actual; si está PENDING consulta al proveedor (pensado para polling)',
  })
  @ApiOkResponse({ type: TransactionResponse })
  @ApiNotFoundResponse({ type: ErrorResponse, description: 'TRANSACTION_NOT_FOUND' })
  async findOne(@Param('id') id: string): Promise<TransactionResponse> {
    return unwrapOrThrow(
      await mapAsync(this.syncTransactionStatus.execute(id), toTransactionResponse),
    );
  }
}
