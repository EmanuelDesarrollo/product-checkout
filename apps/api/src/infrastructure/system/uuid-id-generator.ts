import { randomUUID } from 'node:crypto';
import type { IdGenerator } from '../../domain/ports/id-generator';

/** Implementación real del puerto IdGenerator: UUID v4 nativo de Node, sin dependencias. */
export class UuidIdGenerator implements IdGenerator {
  generate(): string {
    return randomUUID();
  }
}
