import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { resolveUniqueHistoricalSettlementId } from './settled-payment-resolution';

const T1 = new Date('2026-11-01T10:00:00Z');
const T2 = new Date('2026-11-01T10:05:00Z');

describe('resolveUniqueHistoricalSettlementId', () => {
  it('should resolve a single settled payment without guessing', () => {
    expect(
      resolveUniqueHistoricalSettlementId(null, [
        { paymentId: 1, status: PAYMENT_STATUS.FAILED, paidAt: null },
        { paymentId: 2, status: PAYMENT_STATUS.PAID, paidAt: T1 },
      ]),
    ).toBe(2);
  });

  it('should resolve multi-settlement rows when order.paidAt uniquely matches one row', () => {
    expect(
      resolveUniqueHistoricalSettlementId(T2, [
        { paymentId: 10, status: PAYMENT_STATUS.PAID, paidAt: T1 },
        { paymentId: 11, status: PAYMENT_STATUS.PAID, paidAt: T2 },
      ]),
    ).toBe(11);
  });

  it('should return null when paidAt is identical, missing, or ambiguous across mixed statuses', () => {
    expect(
      resolveUniqueHistoricalSettlementId(T1, [
        { paymentId: 10, status: PAYMENT_STATUS.PAID, paidAt: T1 },
        { paymentId: 11, status: PAYMENT_STATUS.PAID, paidAt: T1 },
      ]),
    ).toBeNull();
    expect(
      resolveUniqueHistoricalSettlementId(null, [
        { paymentId: 10, status: PAYMENT_STATUS.PAID, paidAt: T1 },
        { paymentId: 11, status: PAYMENT_STATUS.REFUNDED, paidAt: T2 },
      ]),
    ).toBeNull();
  });
});
