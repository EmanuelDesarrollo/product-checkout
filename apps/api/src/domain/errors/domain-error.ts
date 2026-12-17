/**
 * Catálogo de errores del dominio, tipados como uniones de strings (no clases).
 *
 * Se agrupan por naturaleza para que la capa de presentación pueda traducirlos
 * a HTTP sin que el dominio sepa nada de HTTP:
 * validación → 400, no encontrado → 404, conflicto → 409, infraestructura → 502/500.
 */

/** El dato recibido no cumple una regla del dominio. */
export type ValidationError =
  | 'INVALID_AMOUNT'
  | 'INVALID_QUANTITY'
  | 'INVALID_EMAIL'
  | 'INVALID_TRANSACTION_STATUS'
  | 'INVALID_PRODUCT_NAME'
  | 'INVALID_STOCK'
  | 'INVALID_FULL_NAME'
  | 'INVALID_PHONE'
  | 'INVALID_ADDRESS_LINE'
  | 'INVALID_CITY'
  | 'INVALID_REGION'
  | 'INVALID_POSTAL_CODE';

/** El recurso solicitado no existe. */
export type NotFoundError =
  'PRODUCT_NOT_FOUND' | 'TRANSACTION_NOT_FOUND' | 'CUSTOMER_NOT_FOUND' | 'DELIVERY_NOT_FOUND';

/** La operación choca con el estado actual del sistema. */
export type ConflictError = 'OUT_OF_STOCK' | 'DUPLICATED_REQUEST' | 'INVALID_STATUS_TRANSITION';

/**
 * Fallos inesperados de sistemas externos. Los adaptadores atrapan las
 * excepciones y las convierten en estos códigos (nunca llegan como throw).
 */
export type InfrastructureError = 'PAYMENT_PROVIDER_ERROR' | 'PERSISTENCE_ERROR';

export type DomainError = ValidationError | NotFoundError | ConflictError | InfrastructureError;
