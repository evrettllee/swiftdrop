import { DB_INTEGER_MAX } from '@/common/constants/database.constants';
import { createPaymentSchema } from './create-payment.dto';

describe('createPaymentSchema', () => {
  it('should accept positive integer orderId within DB integer bounds', () => {
    expect(createPaymentSchema.parse({ orderId: 42 })).toEqual({ orderId: 42 });
  });

  it('should reject orderId exceeding DB_INTEGER_MAX or unknown fields', () => {
    expect(() => createPaymentSchema.parse({ orderId: DB_INTEGER_MAX + 1 })).toThrow();
    expect(() => createPaymentSchema.parse({ orderId: 42, extra: true })).toThrow();
  });
});
