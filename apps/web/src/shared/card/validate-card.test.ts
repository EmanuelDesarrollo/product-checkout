import {
  parseExpiry,
  validateCard,
  validateCardNumber,
  validateCvc,
  validateExpiry,
  validateHolder,
} from './validate-card';

const NOW = new Date(2026, 11, 17); // 17 de diciembre de 2026

describe('validateCardNumber', () => {
  it.each(['4242 4242 4242 4242', '5555555555554444'])('accepts %s', (value) =>
    expect(validateCardNumber(value)).toBeUndefined(),
  );

  it('asks for the number when empty', () => {
    expect(validateCardNumber('')).toBe('Ingresa el número de la tarjeta');
  });

  // 4222222222222 es un VISA de 13 dígitos con Luhn correcto: no lo aceptamos.
  it.each(['4242', '4242424242424241', '4222222222222', '42424242424242424242'])(
    'rejects %s',
    (value) => expect(validateCardNumber(value)).toBe('El número de la tarjeta no es válido'),
  );

  it('rejects brands other than VISA and Mastercard', () => {
    expect(validateCardNumber('378282246310005')).toBe('Solo aceptamos tarjetas VISA o Mastercard');
  });
});

describe('parseExpiry', () => {
  it('parses MM/AA', () => {
    expect(parseExpiry('07/29')).toEqual({ month: 7, year: 2029 });
  });

  it.each(['', '7/29', '13/29', '00/29', '07-29'])('rejects %p', (value) =>
    expect(parseExpiry(value)).toBeNull(),
  );
});

describe('validateExpiry', () => {
  it('accepts the current month', () => {
    expect(validateExpiry('12/26', NOW)).toBeUndefined();
  });

  it('accepts a future date', () => {
    expect(validateExpiry('01/27', NOW)).toBeUndefined();
  });

  it('rejects a past month', () => {
    expect(validateExpiry('11/26', NOW)).toBe('La tarjeta está vencida');
  });

  it('rejects a bad format', () => {
    expect(validateExpiry('1226', NOW)).toBe('Usa el formato MM/AA');
  });

  it('uses the current date by default', () => {
    expect(validateExpiry('01/20')).toBe('La tarjeta está vencida');
  });
});

describe('validateCvc', () => {
  it.each(['123', '1234'])('accepts %s', (value) => expect(validateCvc(value)).toBeUndefined());

  it.each(['', '12', '12345', '12a'])('rejects %p', (value) =>
    expect(validateCvc(value)).toBe('El CVC tiene 3 o 4 dígitos'),
  );
});

describe('validateHolder', () => {
  it.each(['Pedro Pérez', "María O'Neil", 'Ana  Gómez'])('accepts %s', (value) =>
    expect(validateHolder(value)).toBeUndefined(),
  );

  it.each(['', 'Ana', 'x'.repeat(61)])('rejects the length of %p', (value) =>
    expect(validateHolder(value)).toBe('Escribe el nombre como aparece en la tarjeta'),
  );

  it('rejects digits and symbols', () => {
    expect(validateHolder('Pedro 1234')).toBe('El nombre solo puede tener letras');
  });
});

describe('validateCard', () => {
  const valid = { number: '4242424242424242', expiry: '12/29', cvc: '123', holder: 'Pedro Pérez' };

  it('returns no errors for a valid card', () => {
    expect(validateCard(valid, NOW)).toEqual({});
  });

  it('returns one message per invalid field', () => {
    expect(validateCard({ number: '', expiry: '', cvc: '', holder: '' }, NOW)).toEqual({
      number: 'Ingresa el número de la tarjeta',
      expiry: 'Usa el formato MM/AA',
      cvc: 'El CVC tiene 3 o 4 dígitos',
      holder: 'Escribe el nombre como aparece en la tarjeta',
    });
  });

  it('uses the current date by default', () => {
    expect(validateCard(valid)).toEqual({});
  });
});
