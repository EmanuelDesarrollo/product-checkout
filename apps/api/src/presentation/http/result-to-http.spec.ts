import { HttpStatus } from '@nestjs/common';
import type { DomainError } from '../../domain/errors/domain-error';
import { fail, ok } from '../../shared/result';
import { toHttpException, unwrapOrThrow } from './result-to-http';

describe('toHttpException', () => {
  it.each<[DomainError, HttpStatus]>([
    ['INVALID_QUANTITY', HttpStatus.BAD_REQUEST],
    ['INVALID_EMAIL', HttpStatus.BAD_REQUEST],
    ['PRODUCT_NOT_FOUND', HttpStatus.NOT_FOUND],
    ['TRANSACTION_NOT_FOUND', HttpStatus.NOT_FOUND],
    ['OUT_OF_STOCK', HttpStatus.CONFLICT],
    ['DUPLICATED_REQUEST', HttpStatus.CONFLICT],
    ['INVALID_STATUS_TRANSITION', HttpStatus.CONFLICT],
    ['PAYMENT_PROVIDER_ERROR', HttpStatus.BAD_GATEWAY],
    ['PERSISTENCE_ERROR', HttpStatus.INTERNAL_SERVER_ERROR],
  ])('maps %s to %i', (error, status) => {
    expect(toHttpException(error).getStatus()).toBe(status);
  });

  it('exposes the domain code and a generic message in the body', () => {
    expect(toHttpException('OUT_OF_STOCK').getResponse()).toEqual({
      statusCode: 409,
      error: 'OUT_OF_STOCK',
      message: 'The request conflicts with the current state of the resource',
    });
  });
});

describe('unwrapOrThrow', () => {
  it('returns the value of a successful result', () => {
    expect(unwrapOrThrow(ok(42))).toBe(42);
  });

  it('throws the HTTP exception of a failed result', () => {
    expect(() => unwrapOrThrow(fail('PRODUCT_NOT_FOUND'))).toThrow(
      expect.objectContaining({ status: HttpStatus.NOT_FOUND }),
    );
  });
});
