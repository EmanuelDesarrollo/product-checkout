import { fail } from '../../shared/result';
import { DeliveryAddress, type DeliveryAddressInput } from './delivery-address';

const validInput = (overrides: Partial<DeliveryAddressInput> = {}): DeliveryAddressInput => ({
  addressLine: 'Calle 10 # 20-30 Apto 401',
  city: 'Medellín',
  region: 'Antioquia',
  postalCode: '050021',
  ...overrides,
});

describe('DeliveryAddress', () => {
  it('builds a normalized address', () => {
    const result = DeliveryAddress.create(
      validInput({ addressLine: '  Calle 10   # 20-30  ', city: ' Medellín ' }),
    );
    if (!result.ok) throw new Error('expected a valid address');

    expect(result.value.addressLine).toBe('Calle 10 # 20-30');
    expect(result.value.city).toBe('Medellín');
    expect(result.value.region).toBe('Antioquia');
    expect(result.value.postalCode).toBe('050021');
  });

  it.each([undefined, '', '   '])('treats the postal code %p as absent', (postalCode) => {
    const result = DeliveryAddress.create(validInput({ postalCode }));

    expect(result.ok && result.value.postalCode).toBeUndefined();
  });

  it.each([
    [{ addressLine: 'abc' }, 'INVALID_ADDRESS_LINE'],
    [{ addressLine: 'x'.repeat(201) }, 'INVALID_ADDRESS_LINE'],
    [{ city: 'M' }, 'INVALID_CITY'],
    [{ region: '' }, 'INVALID_REGION'],
    [{ postalCode: '12' }, 'INVALID_POSTAL_CODE'],
    [{ postalCode: '05-0021' }, 'INVALID_POSTAL_CODE'],
  ])('rejects %p with %p', (overrides, error) => {
    expect(DeliveryAddress.create(validInput(overrides))).toEqual(fail(error));
  });
});
