import { InMemoryCustomerRepository } from '../../infrastructure/persistence/in-memory/in-memory-customer.repository';
import { fail } from '../../shared/result';
import { aCustomer } from '../../testing/fixtures';
import { unwrap } from '../../testing/unwrap';
import { GetCustomerUseCase } from './get-customer.use-case';

describe('GetCustomerUseCase', () => {
  const useCase = new GetCustomerUseCase(new InMemoryCustomerRepository([aCustomer()]));

  it('returns the customer', async () => {
    const customer = unwrap(await useCase.execute('customer-1'));

    expect(customer.fullName).toBe('Jane Doe');
    expect(customer.email.mask()).toBe('j***@example.com');
  });

  it('fails when the customer does not exist', async () => {
    expect(await useCase.execute('missing')).toEqual(fail('CUSTOMER_NOT_FOUND'));
  });
});
