import type { IdGenerator } from '../domain/ports/id-generator';

/** Generador de ids de tests: devuelve id-1, id-2, ... para que los asserts sean predecibles. */
export class SequentialIdGenerator implements IdGenerator {
  private counter = 0;

  constructor(private readonly prefix = 'id') {}

  generate(): string {
    this.counter += 1;
    return `${this.prefix}-${this.counter}`;
  }
}
