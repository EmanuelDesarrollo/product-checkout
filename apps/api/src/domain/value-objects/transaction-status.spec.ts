import { fail, ok } from '../../shared/result';
import {
  canTransition,
  type FinalTransactionStatus,
  isFinalStatus,
  parseTransactionStatus,
  releasesReservedStock,
  TRANSACTION_STATUSES,
} from './transaction-status';

const FINAL_STATUSES: FinalTransactionStatus[] = ['APPROVED', 'DECLINED', 'VOIDED', 'ERROR'];

describe('TransactionStatus', () => {
  describe('isFinalStatus', () => {
    it('treats PENDING as not final', () => {
      expect(isFinalStatus('PENDING')).toBe(false);
    });

    it.each(FINAL_STATUSES)('treats %p as final', (status) => {
      expect(isFinalStatus(status)).toBe(true);
    });
  });

  describe('canTransition', () => {
    it.each(FINAL_STATUSES)('allows PENDING -> %p', (to) => {
      expect(canTransition('PENDING', to)).toBe(true);
    });

    it('does not allow PENDING -> PENDING', () => {
      expect(canTransition('PENDING', 'PENDING')).toBe(false);
    });

    it.each(FINAL_STATUSES.flatMap((from) => TRANSACTION_STATUSES.map((to) => [from, to])))(
      'does not allow leaving a final status (%p -> %p)',
      (from, to) => {
        expect(canTransition(from, to)).toBe(false);
      },
    );
  });

  describe('releasesReservedStock', () => {
    it('keeps the reservation when the payment is approved', () => {
      expect(releasesReservedStock('APPROVED')).toBe(false);
    });

    it.each<FinalTransactionStatus>(['DECLINED', 'VOIDED', 'ERROR'])(
      'releases the reservation when the status is %p',
      (status) => {
        expect(releasesReservedStock(status)).toBe(true);
      },
    );
  });

  describe('parseTransactionStatus', () => {
    it.each(TRANSACTION_STATUSES)('parses %p', (status) => {
      expect(parseTransactionStatus(status)).toEqual(ok(status));
    });

    it.each(['approved', 'UNKNOWN', ''])('rejects %p', (raw) => {
      expect(parseTransactionStatus(raw)).toEqual(fail('INVALID_TRANSACTION_STATUS'));
    });
  });
});
