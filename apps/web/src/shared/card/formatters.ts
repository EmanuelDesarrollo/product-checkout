/** Deja solo los dígitos de un texto (lo que el usuario pegó o escribió). */
export const onlyDigits = (value: string): string => value.replace(/\D/g, '');

/** Agrupa el número en bloques de 4 para mostrarlo: "4242424242424242" → "4242 4242 4242 4242". */
export const formatCardNumber = (value: string): string =>
  onlyDigits(value)
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, '$1 ');

/** Da formato MM/AA mientras se escribe: "1229" → "12/29". */
export const formatExpiry = (value: string): string => {
  const digits = onlyDigits(value).slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
};

/** Últimos 4 dígitos: lo único del número que se puede guardar o mostrar. */
export const lastFour = (value: string): string => onlyDigits(value).slice(-4);
