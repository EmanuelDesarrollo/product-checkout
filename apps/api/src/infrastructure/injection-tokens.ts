/**
 * Tokens de inyección de los puertos. Los puertos son interfaces y no existen en
 * tiempo de ejecución, así que Nest necesita un valor concreto para identificarlos.
 * Cambiar de adaptador (DynamoDB ↔ memoria) es solo cambiar qué se registra en el token.
 */
export const PRODUCT_REPOSITORY = Symbol('ProductRepository');
export const CUSTOMER_REPOSITORY = Symbol('CustomerRepository');
export const TRANSACTION_REPOSITORY = Symbol('TransactionRepository');
export const DELIVERY_REPOSITORY = Symbol('DeliveryRepository');
export const PAYMENT_GATEWAY = Symbol('PaymentGateway');
export const ID_GENERATOR = Symbol('IdGenerator');
export const CLOCK = Symbol('Clock');
