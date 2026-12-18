import { generateUuid } from './uuid';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('generateUuid', () => {
  it('uses crypto.randomUUID when available', () => {
    expect(generateUuid()).toMatch(UUID_V4);
    expect(generateUuid()).not.toBe(generateUuid());
  });

  it('falls back to getRandomValues', () => {
    const cryptoApi = {
      getRandomValues: (array: Uint8Array) => array.fill(0xff),
    } as unknown as Crypto;

    expect(generateUuid(cryptoApi)).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
  });
});
