import { andThen, fail, map, ok, type Result } from '../../shared/result';

export interface DeliveryAddressInput {
  addressLine: string;
  city: string;
  region: string;
  postalCode?: string;
}

export type DeliveryAddressError =
  'INVALID_ADDRESS_LINE' | 'INVALID_CITY' | 'INVALID_REGION' | 'INVALID_POSTAL_CODE';

// Código postal alfanumérico de 4 a 10 caracteres (en Colombia son 6 dígitos).
const POSTAL_CODE_PATTERN = /^[A-Za-z0-9]{4,10}$/;

/** Quita espacios en los extremos y colapsa los espacios repetidos. */
const clean = (raw: string): string => raw.trim().replace(/\s+/g, ' ');

/** Crea un validador de texto con longitud mínima y máxima. */
const textBetween =
  <E>(min: number, max: number, error: E) =>
  (raw: string): Result<string, E> => {
    const value = clean(raw);
    return value.length >= min && value.length <= max ? ok(value) : fail(error);
  };

const validateAddressLine = textBetween(5, 200, 'INVALID_ADDRESS_LINE' as const);
const validateCity = textBetween(2, 100, 'INVALID_CITY' as const);
const validateRegion = textBetween(2, 100, 'INVALID_REGION' as const);

/** El código postal es opcional: vacío o ausente se guarda como undefined. */
const validatePostalCode = (
  raw: string | undefined,
): Result<string | undefined, 'INVALID_POSTAL_CODE'> => {
  const value = raw?.trim();
  if (!value) return ok(undefined);
  return POSTAL_CODE_PATTERN.test(value) ? ok(value) : fail('INVALID_POSTAL_CODE');
};

/** Dirección de entrega validada y normalizada. */
export class DeliveryAddress {
  private constructor(
    readonly addressLine: string,
    readonly city: string,
    readonly region: string,
    readonly postalCode: string | undefined,
  ) {}

  static create(input: DeliveryAddressInput): Result<DeliveryAddress, DeliveryAddressError> {
    return andThen(validateAddressLine(input.addressLine), (addressLine) =>
      andThen(validateCity(input.city), (city) =>
        andThen(validateRegion(input.region), (region) =>
          map(
            validatePostalCode(input.postalCode),
            (postalCode) => new DeliveryAddress(addressLine, city, region, postalCode),
          ),
        ),
      ),
    );
  }
}
