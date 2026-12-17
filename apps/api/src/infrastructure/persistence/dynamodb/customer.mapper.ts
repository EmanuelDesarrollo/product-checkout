import { Customer } from '../../../domain/entities/customer';
import { fail, type Result } from '../../../shared/result';

/** Forma del item en la tabla customers. El GSI email-index usa el atributo email. */
export interface CustomerItem {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  createdAt: string;
}

export const toCustomerItem = (customer: Customer): CustomerItem => ({
  id: customer.id,
  fullName: customer.fullName,
  email: customer.email.value,
  phone: customer.phone,
  createdAt: customer.createdAt.toISOString(),
});

/** Reconstruye el cliente validándolo de nuevo con las reglas del dominio. */
export const fromCustomerItem = (item: CustomerItem): Result<Customer, 'PERSISTENCE_ERROR'> => {
  const customer = Customer.create({ ...item, createdAt: new Date(item.createdAt) });
  return customer.ok ? customer : fail('PERSISTENCE_ERROR');
};
