import type { Clock } from '../domain/ports/clock';
import { FIXED_NOW } from './fixtures';

/** Reloj de tests: siempre devuelve la misma fecha, así los resultados son deterministas. */
export class FixedClock implements Clock {
  constructor(private readonly current: Date = FIXED_NOW) {}

  now(): Date {
    return this.current;
  }
}
