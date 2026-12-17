/**
 * Tipos de las respuestas de nuestra API (espejo de los DTOs del backend).
 * Todos los montos son centavos enteros: el front solo los formatea, nunca los calcula.
 */

export interface Product {
  id: string;
  name: string;
  description: string;
  priceInCents: number;
  currency: string;
  stock: number;
  imageUrl: string;
}

export interface Quote {
  productId: string;
  quantity: number;
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  currency: string;
}

export interface AcceptanceDocument {
  acceptanceToken: string;
  permalink: string;
}

export interface PaymentConfig {
  endUserPolicy: AcceptanceDocument;
  personalDataAuth: AcceptanceDocument;
}

export type TransactionStatus = 'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';

export interface Transaction {
  id: string;
  status: TransactionStatus;
  statusMessage?: string;
  productId: string;
  customerId: string;
  deliveryId: string;
  quantity: number;
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerInput {
  fullName: string;
  email: string;
  phone: string;
}

export interface DeliveryInput {
  addressLine: string;
  city: string;
  region: string;
  postalCode?: string;
}

/** Body de POST /transactions. No lleva montos: el backend los calcula. */
export interface CreateTransactionRequest {
  productId: string;
  quantity: number;
  customer: CustomerInput;
  delivery: DeliveryInput;
  payment: {
    cardToken: string;
    installments: number;
    acceptanceToken: string;
    acceptPersonalAuth: string;
  };
}

/** Forma de todos los errores de la API: `error` es el código de dominio. */
export interface ApiErrorBody {
  statusCode: number;
  error: string;
  message: string;
}
