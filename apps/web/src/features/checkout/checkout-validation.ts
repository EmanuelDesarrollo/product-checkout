import type { CustomerInput, DeliveryInput } from '../../shared/api/types';

/**
 * Validación de los datos del cliente y de la entrega. Replica las reglas del dominio
 * del backend para avisar antes de enviar; el backend vuelve a validar igual.
 */
export type ContactField = keyof CustomerInput | keyof DeliveryInput;
export type ContactErrors = Partial<Record<ContactField, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_PATTERN = /^\+?\d{7,15}$/;
const POSTAL_CODE_PATTERN = /^[A-Za-z0-9]{4,10}$/;

const clean = (value: string) => value.trim().replace(/\s+/g, ' ');

/** Igual que el backend: quita espacios, guiones, paréntesis y puntos antes de validar. */
export const normalizePhone = (value: string) => value.replace(/[\s\-().]/g, '');

const lengthBetween = (value: string, min: number, max: number) =>
  clean(value).length >= min && clean(value).length <= max;

export const validateCustomer = (customer: CustomerInput): ContactErrors => {
  const errors: ContactErrors = {};
  if (!lengthBetween(customer.fullName, 2, 120)) errors.fullName = 'Escribe tu nombre completo';
  if (!EMAIL_PATTERN.test(customer.email.trim()) || customer.email.trim().length > 254) {
    errors.email = 'Escribe un correo válido';
  }
  if (!PHONE_PATTERN.test(normalizePhone(customer.phone))) {
    errors.phone = 'Escribe un teléfono de 7 a 15 dígitos';
  }
  return errors;
};

export const validateDelivery = (delivery: DeliveryInput): ContactErrors => {
  const errors: ContactErrors = {};
  if (!lengthBetween(delivery.addressLine, 5, 200))
    errors.addressLine = 'Escribe la dirección completa';
  if (!lengthBetween(delivery.city, 2, 100)) errors.city = 'Escribe la ciudad';
  if (!lengthBetween(delivery.region, 2, 100)) errors.region = 'Escribe el departamento';
  const postalCode = delivery.postalCode?.trim() ?? '';
  if (postalCode !== '' && !POSTAL_CODE_PATTERN.test(postalCode)) {
    errors.postalCode = 'El código postal tiene de 4 a 10 letras o números';
  }
  return errors;
};

/** Datos listos para enviar: sin espacios sobrantes y sin código postal vacío. */
export const normalizeContact = (customer: CustomerInput, delivery: DeliveryInput) => {
  const postalCode = delivery.postalCode?.trim();
  return {
    customer: {
      fullName: clean(customer.fullName),
      email: customer.email.trim().toLowerCase(),
      phone: normalizePhone(customer.phone),
    },
    delivery: {
      addressLine: clean(delivery.addressLine),
      city: clean(delivery.city),
      region: clean(delivery.region),
      ...(postalCode ? { postalCode } : {}),
    },
  };
};
