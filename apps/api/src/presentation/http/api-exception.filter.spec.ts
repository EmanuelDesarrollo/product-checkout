import { type ArgumentsHost, HttpException, Logger } from '@nestjs/common';
import { ApiExceptionFilter } from './api-exception.filter';

const hostCapturing = () => {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
};

describe('ApiExceptionFilter', () => {
  const filter = new ApiExceptionFilter();

  beforeEach(() => jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('keeps errors already formatted by the API', () => {
    const { host, status, json } = hostCapturing();
    const body = { statusCode: 409, error: 'OUT_OF_STOCK', message: 'conflict' };

    filter.catch(new HttpException(body, 409), host);

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(body);
  });

  it('normalizes framework HTTP errors', () => {
    const { host, json } = hostCapturing();

    filter.catch(new HttpException('Payload too large', 413), host);

    expect(json).toHaveBeenCalledWith({
      statusCode: 413,
      error: 'PAYLOAD_TOO_LARGE',
      message: 'Payload too large',
    });
  });

  it('uses a generic name for non standard status codes', () => {
    const { host, json } = hostCapturing();

    filter.catch(new HttpException('teapot-ish', 499), host);

    expect(json).toHaveBeenCalledWith(expect.objectContaining({ error: 'HTTP_ERROR' }));
  });

  it.each([new Error('boom'), 'a thrown string'])(
    'hides unexpected errors behind a generic 500 (%p)',
    (exception) => {
      const { host, status, json } = hostCapturing();

      filter.catch(exception, host);

      expect(status).toHaveBeenCalledWith(500);
      expect(json).toHaveBeenCalledWith({
        statusCode: 500,
        error: 'INTERNAL_ERROR',
        message: 'Unexpected error, try again later',
      });
    },
  );
});
