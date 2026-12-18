import type { Customer } from '../../../domain/entities/customer';
import type { CustomerRepository } from '../../../domain/ports/customer-repository';
import type { Email } from '../../../domain/value-objects/email';
import { type AsyncResult, fail, ok } from '../../../shared/result';

/** Adaptador en memoria de CustomerRepository, para tests y desarrollo local. */
export class InMemoryCustomerRepository implements CustomerRepository {
  private readonly customers = new Map<string, Customer>();

  constructor(initialCustomers: Customer[] = []) {
    initialCustomers.forEach((customer) => this.customers.set(customer.id, customer));
  }

  async findByEmail(email: Email): AsyncResult<Customer | undefined, 'PERSISTENCE_ERROR'> {
    // Recorrido lineal: suficiente en memoria. En DynamoDB se usa el GSI email-index.
    const found = [...this.customers.values()].find((customer) => customer.email.equals(email));
    return ok(found);
  }

  async findById(id: string): AsyncResult<Customer, 'CUSTOMER_NOT_FOUND' | 'PERSISTENCE_ERROR'> {
    const customer = this.customers.get(id);
    return customer ? ok(customer) : fail('CUSTOMER_NOT_FOUND');
  }

  async save(customer: Customer): AsyncResult<void, 'PERSISTENCE_ERROR'> {
    this.customers.set(customer.id, customer);
    return ok(undefined);
  }
}
