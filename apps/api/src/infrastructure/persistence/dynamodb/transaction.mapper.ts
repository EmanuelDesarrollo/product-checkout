import { Transaction } from '../../../domain/entities/transaction';
import { DEFAULT_CURRENCY, Money } from '../../../domain/value-objects/money';
import { Quantity } from '../../../domain/value-objects/quantity';
import { parseTransactionStatus } from '../../../domain/value-objects/transaction-status';
import { combine, fail, ok, type Result } from '../../../shared/result';

/** Forma del item en la tabla transactions. Montos en centavos y fechas en ISO 8601. */
export interface TransactionItem {
  id: string;
  reference: string;
  productId: string;
  customerId: string;
  quantity: number;
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  currency: string;
  status: string;
  providerTransactionId?: string;
  providerStatusMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export const toTransactionItem = (transaction: Transaction): TransactionItem => {
  const { productAmount, baseFee, deliveryFee, total } = transaction.amounts;
  return {
    id: transaction.id,
    reference: transaction.reference,
    productId: transaction.productId,
    customerId: transaction.customerId,
    quantity: transaction.quantity.value,
    productAmountInCents: productAmount.cents,
    baseFeeInCents: baseFee.cents,
    deliveryFeeInCents: deliveryFee.cents,
    totalInCents: total.cents,
    currency: total.currency,
    status: transaction.status,
    providerTransactionId: transaction.providerTransactionId,
    providerStatusMessage: transaction.providerStatusMessage,
    createdAt: transaction.createdAt.toISOString(),
    updatedAt: transaction.updatedAt.toISOString(),
  };
};

/**
 * Reconstruye la transacción validando cada value object. Los montos se leen tal
 * como se guardaron (no se recalculan): son los que se cobraron en su momento.
 */
export const fromTransactionItem = (
  item: TransactionItem,
): Result<Transaction, 'PERSISTENCE_ERROR'> => {
  if (item.currency !== DEFAULT_CURRENCY) return fail('PERSISTENCE_ERROR');

  const parts = combine([
    Quantity.create(item.quantity),
    parseTransactionStatus(item.status),
    Money.fromCents(item.productAmountInCents),
    Money.fromCents(item.baseFeeInCents),
    Money.fromCents(item.deliveryFeeInCents),
    Money.fromCents(item.totalInCents),
  ]);
  if (!parts.ok) return fail('PERSISTENCE_ERROR');

  const [quantity, status, productAmount, baseFee, deliveryFee, total] = parts.value;
  return ok(
    Transaction.restore({
      id: item.id,
      reference: item.reference,
      productId: item.productId,
      customerId: item.customerId,
      quantity,
      amounts: { productAmount, baseFee, deliveryFee, total },
      status,
      providerTransactionId: item.providerTransactionId,
      providerStatusMessage: item.providerStatusMessage,
      createdAt: new Date(item.createdAt),
      updatedAt: new Date(item.updatedAt),
    }),
  );
};
