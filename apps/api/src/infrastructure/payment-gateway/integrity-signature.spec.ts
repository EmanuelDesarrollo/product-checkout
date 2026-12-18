import { createHash } from 'node:crypto';
import { integritySignature } from './integrity-signature';

describe('integritySignature', () => {
  const input = {
    reference: 'REF-123',
    amountInCents: 3_000_000,
    currency: 'COP',
    integritySecret: 'test_integrity_secret',
  };

  it('hashes reference, amount, currency and secret concatenated without separators', () => {
    const expected = createHash('sha256')
      .update('REF-1233000000COPtest_integrity_secret')
      .digest('hex');

    expect(integritySignature(input)).toBe(expected);
  });

  it('returns a 64 character lowercase hex string', () => {
    expect(integritySignature(input)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('changes when the amount changes', () => {
    expect(integritySignature({ ...input, amountInCents: 3_000_001 })).not.toBe(
      integritySignature(input),
    );
  });
});
