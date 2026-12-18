import {
  normalizeContact,
  normalizePhone,
  validateCustomer,
  validateDelivery,
} from './checkout-validation';

const customer = { fullName: 'Pedro Pérez', email: 'pedro@example.com', phone: '300 123 4567' };
const delivery = { addressLine: 'Calle 1 # 2-3', city: 'Bogotá', region: 'Cundinamarca' };

describe('validateCustomer', () => {
  it('accepts valid data', () => {
    expect(validateCustomer(customer)).toEqual({});
    expect(validateCustomer({ ...customer, phone: '+57 (300) 123-4567' })).toEqual({});
  });

  it('reports every invalid field', () => {
    expect(validateCustomer({ fullName: ' a ', email: 'nope@x', phone: '12' })).toEqual({
      fullName: 'Escribe tu nombre completo',
      email: 'Escribe un correo válido',
      phone: 'Escribe un teléfono de 7 a 15 dígitos',
    });
  });

  it('rejects an email that is too long', () => {
    expect(validateCustomer({ ...customer, email: `${'a'.repeat(250)}@x.co` }).email).toBeDefined();
  });
});

describe('validateDelivery', () => {
  it('accepts valid data with or without postal code', () => {
    expect(validateDelivery(delivery)).toEqual({});
    expect(validateDelivery({ ...delivery, postalCode: '110111' })).toEqual({});
    expect(validateDelivery({ ...delivery, postalCode: '  ' })).toEqual({});
  });

  it('reports every invalid field', () => {
    expect(
      validateDelivery({ addressLine: 'Cl 1', city: 'B', region: '', postalCode: '1-2' }),
    ).toEqual({
      addressLine: 'Escribe la dirección completa',
      city: 'Escribe la ciudad',
      region: 'Escribe el departamento',
      postalCode: 'El código postal tiene de 4 a 10 letras o números',
    });
  });
});

describe('normalizeContact', () => {
  it('cleans the data before sending it', () => {
    expect(
      normalizeContact(
        { fullName: '  Pedro   Pérez ', email: ' Pedro@Example.com ', phone: '300-123 4567' },
        { addressLine: ' Calle 1 ', city: ' Bogotá ', region: 'Cundinamarca', postalCode: ' ' },
      ),
    ).toEqual({
      customer: { fullName: 'Pedro Pérez', email: 'pedro@example.com', phone: '3001234567' },
      delivery: { addressLine: 'Calle 1', city: 'Bogotá', region: 'Cundinamarca' },
    });
  });

  it('keeps a postal code when present', () => {
    expect(normalizeContact(customer, { ...delivery, postalCode: ' 110111 ' }).delivery).toEqual({
      ...delivery,
      postalCode: '110111',
    });
  });

  it('normalizes phones like the backend', () => {
    expect(normalizePhone('+57 (300) 123-4567')).toBe('+573001234567');
  });
});
