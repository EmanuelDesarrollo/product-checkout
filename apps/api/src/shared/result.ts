/**
 * Primitivas de Railway Oriented Programming.
 *
 * Cada paso de un caso de uso devuelve un Result: el carril de éxito lleva un valor
 * y el carril de fallo lleva un error tipado. Cuando un paso falla, los pasos
 * siguientes se saltan y el error viaja intacto hasta el final de la pipeline.
 */

export type Ok<T> = { readonly ok: true; readonly value: T };
export type Fail<E> = { readonly ok: false; readonly error: E };
export type Result<T, E> = Ok<T> | Fail<E>;
export type AsyncResult<T, E> = Promise<Result<T, E>>;

type Awaitable<T> = T | Promise<T>;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });

export const fail = <E>(error: E): Fail<E> => ({ ok: false, error });

export const isOk = <T, E>(result: Result<T, E>): result is Ok<T> => result.ok;

export const isFail = <T, E>(result: Result<T, E>): result is Fail<E> => !result.ok;

/** Transforma el valor de éxito; los fallos pasan sin cambios. */
export const map = <T, U, E>(result: Result<T, E>, fn: (value: T) => U): Result<U, E> =>
  result.ok ? ok(fn(result.value)) : result;

/** Transforma el error; los éxitos pasan sin cambios. */
export const mapError = <T, E, F>(result: Result<T, E>, fn: (error: E) => F): Result<T, F> =>
  result.ok ? result : fail(fn(result.error));

/** Encadena un paso que puede fallar. El tipo de error resultante es la unión de ambos. */
export const andThen = <T, U, E, F>(
  result: Result<T, E>,
  fn: (value: T) => Result<U, F>,
): Result<U, E | F> => (result.ok ? fn(result.value) : result);

/** Versión async de `map`: acepta un resultado pendiente y una transformación async. */
export const mapAsync = async <T, U, E>(
  result: Awaitable<Result<T, E>>,
  fn: (value: T) => Awaitable<U>,
): AsyncResult<U, E> => {
  const resolved = await result;
  return resolved.ok ? ok(await fn(resolved.value)) : resolved;
};

/** Versión async de `andThen`: el siguiente paso solo corre si el anterior tuvo éxito. */
export const andThenAsync = async <T, U, E, F>(
  result: Awaitable<Result<T, E>>,
  fn: (value: T) => Awaitable<Result<U, F>>,
): AsyncResult<U, E | F> => {
  const resolved = await result;
  return resolved.ok ? fn(resolved.value) : resolved;
};

/** Ejecuta un efecto secundario en el éxito (p. ej. un log) sin alterar el resultado. */
export const tapAsync = async <T, E>(
  result: Awaitable<Result<T, E>>,
  fn: (value: T) => Awaitable<unknown>,
): AsyncResult<T, E> => {
  const resolved = await result;
  if (resolved.ok) await fn(resolved.value);
  return resolved;
};

type OkValues<T extends readonly Result<unknown, unknown>[]> = {
  [K in keyof T]: T[K] extends Result<infer V, unknown> ? V : never;
};
type FailErrors<T extends readonly Result<unknown, unknown>[]> =
  T[number] extends Result<unknown, infer E> ? E : never;

/**
 * Combina resultados independientes en una tupla de valores.
 * Devuelve el primer fallo encontrado, respetando el orden de entrada.
 */
export const combine = <T extends readonly Result<unknown, unknown>[]>(
  results: [...T],
): Result<OkValues<T>, FailErrors<T>> => {
  const values: unknown[] = [];
  for (const result of results) {
    if (!result.ok) return result as Fail<FailErrors<T>>;
    values.push(result.value);
  }
  return ok(values as OkValues<T>);
};

/** Reduce un resultado a un único valor manejando ambos carriles. */
export const match = <T, E, R>(
  result: Result<T, E>,
  handlers: { ok: (value: T) => R; fail: (error: E) => R },
): R => (result.ok ? handlers.ok(result.value) : handlers.fail(result.error));

/**
 * Puente entre código basado en excepciones (SDKs, clientes HTTP) y los carriles.
 * Pensado para los adaptadores de infraestructura: una excepción inesperada se vuelve un fallo tipado.
 */
export const fromPromise = async <T, E>(
  operation: () => Promise<T>,
  onError: (cause: unknown) => E,
): AsyncResult<T, E> => {
  try {
    return ok(await operation());
  } catch (cause) {
    return fail(onError(cause));
  }
};
