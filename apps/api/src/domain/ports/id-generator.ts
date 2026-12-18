/** Genera identificadores únicos. Se abstrae para tener ids predecibles en los tests. */
export interface IdGenerator {
  generate(): string;
}
