import { ApiError, createHttpClient, toApiErrorPayload } from './http-client';

/** Respuesta mínima: jsdom no implementa Response. */
const fakeResponse = (status: number, body?: unknown) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: () =>
      body === undefined ? Promise.reject(new SyntaxError('no json')) : Promise.resolve(body),
  }) as Response;

const setup = (result: Response | Error) => {
  const fetchFn = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
  if (result instanceof Error) fetchFn.mockRejectedValue(result);
  else fetchFn.mockResolvedValue(result);
  return { fetchFn, http: createHttpClient('https://api.test/api/v1/', fetchFn) };
};

describe('createHttpClient', () => {
  it('GETs JSON from the base URL', async () => {
    const { http, fetchFn } = setup(fakeResponse(200, [{ id: 'p-1' }]));

    await expect(http('/products')).resolves.toEqual([{ id: 'p-1' }]);

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://api.test/api/v1/products');
    expect(init?.method).toBe('GET');
    expect(init?.body).toBeUndefined();
    expect(init?.headers).toEqual({ Accept: 'application/json' });
  });

  it('POSTs a JSON body with extra headers', async () => {
    const { http, fetchFn } = setup(fakeResponse(201, { id: 'tx-1' }));

    await http('/transactions', {
      method: 'POST',
      body: { quantity: 1 },
      headers: { 'Idempotency-Key': 'key-1' },
    });

    const init = fetchFn.mock.calls[0][1];
    expect(init?.body).toBe('{"quantity":1}');
    expect(init?.headers).toEqual({
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'Idempotency-Key': 'key-1',
    });
  });

  it('turns an API error body into an ApiError with the domain code', async () => {
    const { http } = setup(
      fakeResponse(409, { statusCode: 409, error: 'OUT_OF_STOCK', message: 'conflict' }),
    );

    await expect(http('/quotes')).rejects.toEqual(new ApiError(409, 'OUT_OF_STOCK', 'conflict'));
  });

  it('uses a generic code when the error body is not from our API', async () => {
    const { http } = setup(fakeResponse(503));

    await expect(http('/products')).rejects.toMatchObject({ status: 503, code: 'HTTP_503' });
  });

  it('reports network failures', async () => {
    const { http } = setup(new TypeError('Failed to fetch'));

    await expect(http('/products')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('aborts and reports a timeout when the server is too slow', async () => {
    jest.useFakeTimers();
    const fetchFn = jest.fn(
      (_url: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const http = createHttpClient('https://api.test', fetchFn, 1_000);

    const request = http('/products');
    jest.advanceTimersByTime(1_000);

    await expect(request).rejects.toMatchObject({ code: 'TIMEOUT' });
    jest.useRealTimers();
  });
});

describe('toApiErrorPayload', () => {
  it('serializes an ApiError for Redux', () => {
    expect(toApiErrorPayload(new ApiError(404, 'PRODUCT_NOT_FOUND', 'missing'))).toEqual({
      status: 404,
      code: 'PRODUCT_NOT_FOUND',
      message: 'missing',
    });
  });

  it('wraps unexpected errors', () => {
    expect(toApiErrorPayload(new Error('boom'))).toEqual({
      status: 0,
      code: 'UNKNOWN_ERROR',
      message: 'Unexpected error',
    });
  });
});
