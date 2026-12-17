import { Email } from '../../../domain/value-objects/email';
import { fail, ok } from '../../../shared/result';
import { aCustomer } from '../../../testing/fixtures';
import { unwrap } from '../../../testing/unwrap';
import { InMemoryCustomerRepository } from './in-memory-customer.repository';

const email = (raw: string) => unwrap(Email.create(raw));

describe('InMemoryCustomerRepository', () => {
  it('finds a customer by its normalized email', async () => {
    const repository = new InMemoryCustomerRepository([aCustomer({ email: 'jane@example.com' })]);

    const found = unwrap(await repository.findByEmail(email('JANE@example.com')));

    expect(found?.id).toBe('customer-1');
  });

  it('returns undefined for an unknown email (new customer)', async () => {
    expect(await new InMemoryCustomerRepository().findByEmail(email('new@example.com'))).toEqual(
      ok(undefined),
    );
  });

  it('finds a customer by id', async () => {
    const repository = new InMemoryCustomerRepository([aCustomer()]);

    expect(unwrap(await repository.findById('customer-1')).fullName).toBe('Jane Doe');
  });

  it('fails when the id does not exist', async () => {
    expect(await new InMemoryCustomerRepository().findById('missing')).toEqual(
      fail('CUSTOMER_NOT_FOUND'),
    );
  });

  it('saves a customer so it can be found later', async () => {
    const repository = new InMemoryCustomerRepository();

    expect(await repository.save(aCustomer({ id: 'customer-2' }))).toEqual(ok(undefined));
    expect(unwrap(await repository.findById('customer-2')).id).toBe('customer-2');
  });
});
