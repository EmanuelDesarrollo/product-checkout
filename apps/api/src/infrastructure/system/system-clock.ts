import type { Clock } from '../../domain/ports/clock';

/** Implementación real del puerto Clock: la hora del sistema. */
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
