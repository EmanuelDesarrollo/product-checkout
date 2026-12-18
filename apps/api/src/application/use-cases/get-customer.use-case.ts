import type { Customer } from '../../domain/entities/customer';
import type { CustomerRepository } from '../../domain/ports/customer-repository';
import type { AsyncResult } from '../../shared/result';

export type GetCustomerError = 'CUSTOMER_NOT_FOUND' | 'PERSISTENCE_ERROR';

/**
 * Datos de un cliente. Devuelve la entidad completa: el enmascarado del email
 * se aplica en la capa de presentación al construir la respuesta pública.
 */
export class GetCustomerUseCase {
  constructor(private readonly customers: CustomerRepository) {}

  execute(customerId: string): AsyncResult<Customer, GetCustomerError> {
    return this.customers.findById(customerId);
  }
}
