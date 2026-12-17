import { fail, ok } from '../shared/result';
import { unwrap, unwrapError } from './unwrap';

describe('unwrap helpers', () => {
  it('unwrap returns the success value', () => {
    expect(unwrap(ok(42))).toBe(42);
  });

  it('unwrap throws on a failure', () => {
    expect(() => unwrap(fail('BOOM'))).toThrow('unexpected failure: BOOM');
  });

  it('unwrapError returns the error', () => {
    expect(unwrapError(fail('BOOM'))).toBe('BOOM');
  });

  it('unwrapError throws on a success', () => {
    expect(() => unwrapError(ok(1))).toThrow('expected a failure but got a success');
  });
});
