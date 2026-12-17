import {
  andThen,
  andThenAsync,
  combine,
  fail,
  fromPromise,
  isFail,
  isOk,
  map,
  mapAsync,
  mapError,
  match,
  ok,
  type Result,
  tapAsync,
} from './result';

type ParseError = 'NOT_A_NUMBER';
type RangeError = 'NEGATIVE';

const parse = (raw: string): Result<number, ParseError> =>
  Number.isNaN(Number(raw)) ? fail('NOT_A_NUMBER') : ok(Number(raw));

const nonNegative = (value: number): Result<number, RangeError> =>
  value < 0 ? fail('NEGATIVE') : ok(value);

describe('Result', () => {
  describe('ok / fail / guards', () => {
    it('builds a success', () => {
      const result = ok(1);
      expect(result).toEqual({ ok: true, value: 1 });
      expect(isOk(result)).toBe(true);
      expect(isFail(result)).toBe(false);
    });

    it('builds a failure', () => {
      const result = fail('BOOM');
      expect(result).toEqual({ ok: false, error: 'BOOM' });
      expect(isOk(result)).toBe(false);
      expect(isFail(result)).toBe(true);
    });
  });

  describe('map', () => {
    it('transforms the success value', () => {
      expect(map(ok(2), (n) => n * 10)).toEqual(ok(20));
    });

    it('skips the transformation on failure', () => {
      const fn = jest.fn();
      expect(map(fail('BOOM'), fn)).toEqual(fail('BOOM'));
      expect(fn).not.toHaveBeenCalled();
    });
  });

  describe('mapError', () => {
    it('transforms the error', () => {
      expect(mapError(fail('BOOM'), (e) => `${e}!`)).toEqual(fail('BOOM!'));
    });

    it('keeps the success untouched', () => {
      const fn = jest.fn();
      expect(mapError(ok(1), fn)).toEqual(ok(1));
      expect(fn).not.toHaveBeenCalled();
    });
  });

  describe('andThen', () => {
    it('chains steps on the success track', () => {
      expect(andThen(parse('5'), nonNegative)).toEqual(ok(5));
    });

    it('returns the failure of the second step', () => {
      expect(andThen(parse('-5'), nonNegative)).toEqual(fail('NEGATIVE'));
    });

    it('does not run the next step after a failure', () => {
      const next = jest.fn();
      expect(andThen(parse('abc'), next)).toEqual(fail('NOT_A_NUMBER'));
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('mapAsync', () => {
    it('awaits the result and the transformation', async () => {
      await expect(mapAsync(Promise.resolve(ok(2)), async (n) => n + 1)).resolves.toEqual(ok(3));
    });

    it('skips the transformation on failure', async () => {
      const fn = jest.fn();
      await expect(mapAsync(fail('BOOM'), fn)).resolves.toEqual(fail('BOOM'));
      expect(fn).not.toHaveBeenCalled();
    });
  });

  describe('andThenAsync', () => {
    it('chains async steps on the success track', async () => {
      const result = await andThenAsync(Promise.resolve(parse('7')), async (n) => nonNegative(n));
      expect(result).toEqual(ok(7));
    });

    it('propagates the failure of an async step', async () => {
      const result = await andThenAsync(parse('-1'), async (n) => nonNegative(n));
      expect(result).toEqual(fail('NEGATIVE'));
    });

    it('does not run the next step after a failure', async () => {
      const next = jest.fn();
      await expect(andThenAsync(Promise.resolve(parse('x')), next)).resolves.toEqual(
        fail('NOT_A_NUMBER'),
      );
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('tapAsync', () => {
    it('runs the side effect and keeps the value', async () => {
      const effect = jest.fn();
      await expect(tapAsync(ok(1), effect)).resolves.toEqual(ok(1));
      expect(effect).toHaveBeenCalledWith(1);
    });

    it('skips the side effect on failure', async () => {
      const effect = jest.fn();
      await expect(tapAsync(fail('BOOM'), effect)).resolves.toEqual(fail('BOOM'));
      expect(effect).not.toHaveBeenCalled();
    });
  });

  describe('combine', () => {
    it('collects all values when every result succeeds', () => {
      expect(combine([ok(1), ok('a'), ok(true)])).toEqual(ok([1, 'a', true]));
    });

    it('returns the first failure in input order', () => {
      expect(combine([ok(1), fail('FIRST'), fail('SECOND')])).toEqual(fail('FIRST'));
    });

    it('succeeds with an empty tuple', () => {
      expect(combine([])).toEqual(ok([]));
    });
  });

  describe('match', () => {
    const handlers = { ok: (n: number) => `value ${n}`, fail: (e: string) => `error ${e}` };

    it('uses the ok handler on success', () => {
      expect(match(ok(1), handlers)).toBe('value 1');
    });

    it('uses the fail handler on failure', () => {
      expect(match(fail('BOOM'), handlers)).toBe('error BOOM');
    });
  });

  describe('fromPromise', () => {
    it('wraps a resolved promise in a success', async () => {
      await expect(
        fromPromise(
          async () => 'data',
          () => 'UNEXPECTED',
        ),
      ).resolves.toEqual(ok('data'));
    });

    it('turns a thrown exception into a typed failure', async () => {
      const onError = jest.fn(() => 'PERSISTENCE_ERROR' as const);
      const cause = new Error('network down');

      const result = await fromPromise(async () => {
        throw cause;
      }, onError);

      expect(result).toEqual(fail('PERSISTENCE_ERROR'));
      expect(onError).toHaveBeenCalledWith(cause);
    });
  });
});
