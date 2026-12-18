import type { AsyncResult } from '../../shared/result';
import type { Customer } from '../entities/customer';
import type { Email } from '../value-objects/email';

/** Puerto de persistencia de clientes. */
export interface CustomerRepository {
  /**
   * Busca por email para reutilizar el cliente. No encontrarlo es un caso normal
   * (cliente nuevo), por eso devuelve undefined en vez de un error.
   */
  findByEmail(email: Email): AsyncResult<Customer | undefined, 'PERSISTENCE_ERROR'>;

  findById(id: string): AsyncResult<Customer, 'CUSTOMER_NOT_FOUND' | 'PERSISTENCE_ERROR'>;

  save(customer: Customer): AsyncResult<void, 'PERSISTENCE_ERROR'>;
}
