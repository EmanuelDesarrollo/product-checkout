import { fail } from '../../shared/result';
import { Email } from './email';

describe('Email', () => {
  it('normalizes the address to trimmed lowercase', () => {
    const result = Email.create('  Jane.Doe@Example.COM ');

    expect(result.ok && result.value.value).toBe('jane.doe@example.com');
  });

  it.each(['', 'plainaddress', 'no-at.example.com', 'a@b', 'a@b.c', 'with space@example.com'])(
    'rejects %p',
    (raw) => {
      expect(Email.create(raw)).toEqual(fail('INVALID_EMAIL'));
    },
  );

  it('rejects addresses longer than 254 characters', () => {
    const tooLong = `${'a'.repeat(250)}@example.com`;

    expect(Email.create(tooLong)).toEqual(fail('INVALID_EMAIL'));
  });

  it.each([
    ['jane.doe@example.com', 'j***@example.com'],
    ['x@example.co', 'x***@example.co'],
  ])('masks %p as %p', (raw, masked) => {
    const result = Email.create(raw);

    expect(result.ok && result.value.mask()).toBe(masked);
  });

  it('compares normalized values', () => {
    const [a, b, c] = [
      Email.create('JANE@example.com'),
      Email.create('jane@example.com'),
      Email.create('john@example.com'),
    ];
    if (!a.ok || !b.ok || !c.ok) throw new Error('test setup failed');

    expect(a.value.equals(b.value)).toBe(true);
    expect(a.value.equals(c.value)).toBe(false);
  });
});
