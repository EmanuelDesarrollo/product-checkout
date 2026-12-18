import type { Result } from '../shared/result';

/**
 * Helper exclusivo de tests: devuelve el valor de un Result exitoso o lanza un
 * error para que el test falle con un mensaje claro. Nunca usarlo en código de producción.
 */
export const unwrap = <T>(result: Result<T, unknown>): T => {
  if (!result.ok) throw new Error(`unexpected failure: ${String(result.error)}`);
  return result.value;
};

/** Contraparte de unwrap: devuelve el error de un Result fallido o lanza si fue exitoso. */
export const unwrapError = <E>(result: Result<unknown, E>): E => {
  if (result.ok) throw new Error('expected a failure but got a success');
  return result.error;
};
