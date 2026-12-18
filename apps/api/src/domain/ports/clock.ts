/** Fuente de la hora actual. Se abstrae para tener fechas deterministas en los tests. */
export interface Clock {
  now(): Date;
}
