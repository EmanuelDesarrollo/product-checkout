import { Controller, Get, Param } from '@nestjs/common';
import {
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { GetProductUseCase } from '../../../application/use-cases/get-product.use-case';
import { GetProductsUseCase } from '../../../application/use-cases/get-products.use-case';
import { mapAsync } from '../../../shared/result';
import { ErrorResponse } from '../dto/error.response';
import { ProductResponse, toProductResponse } from '../dto/product.response';
import { unwrapOrThrow } from '../result-to-http';

/** Controller delgado: llama al caso de uso y traduce el Result a HTTP. */
@ApiTags('products')
@ApiInternalServerErrorResponse({ type: ErrorResponse })
@Controller('products')
export class ProductsController {
  constructor(
    private readonly getProducts: GetProductsUseCase,
    private readonly getProduct: GetProductUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lista los productos, incluidos los agotados' })
  @ApiOkResponse({ type: [ProductResponse] })
  async list(): Promise<ProductResponse[]> {
    return unwrapOrThrow(
      await mapAsync(this.getProducts.execute(), (products) => products.map(toProductResponse)),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle de un producto con su stock actual' })
  @ApiOkResponse({ type: ProductResponse })
  @ApiNotFoundResponse({ type: ErrorResponse, description: 'PRODUCT_NOT_FOUND' })
  async findOne(@Param('id') id: string): Promise<ProductResponse> {
    return unwrapOrThrow(await mapAsync(this.getProduct.execute(id), toProductResponse));
  }
}
