import { fail } from '../../shared/result';
import { Customer, type CustomerInput } from './customer';

const validInput = (overrides: Partial<CustomerInput> = {}): CustomerInput => ({
  id: 'customer-1',
  fullName: 'Jane Doe',
  email: 'Jane.Doe@Example.com',
  phone: '+57 300 123 4567',
  createdAt: new Date('2026-12-16T12:00:00.000Z'),
  ...overrides,
});

describe('Customer', () => {
  it('builds a customer normalizing its fields', () => {
    const result = Customer.create(validInput({ fullName: '  Jane   Doe ' }));
    if (!result.ok) throw new Error('expected a valid customer');

    expect(result.value.id).toBe('customer-1');
    expect(result.value.fullName).toBe('Jane Doe');
    expect(result.value.email.value).toBe('jane.doe@example.com');
    expect(result.value.phone).toBe('+573001234567');
  });

  it.each(['3001234567', '(601) 555-1234', '300.123.4567'])('accepts the phone %p', (phone) => {
    expect(Customer.create(validInput({ phone })).ok).toBe(true);
  });

  it.each(['', 'J', 'x'.repeat(121)])('rejects the full name %p', (fullName) => {
    expect(Customer.create(validInput({ fullName }))).toEqual(fail('INVALID_FULL_NAME'));
  });

  it('rejects an invalid email', () => {
    expect(Customer.create(validInput({ email: 'not-an-email' }))).toEqual(fail('INVALID_EMAIL'));
  });

  it.each(['', '12345', 'phone-number', '+57 300 123 4567 8901'])(
    'rejects the phone %p',
    (phone) => {
      expect(Customer.create(validInput({ phone }))).toEqual(fail('INVALID_PHONE'));
    },
  );

  it('reports the first invalid field when several are wrong', () => {
    expect(Customer.create(validInput({ fullName: '', email: 'bad', phone: 'bad' }))).toEqual(
      fail('INVALID_FULL_NAME'),
    );
  });
});
