import { BadRequestException } from '@nestjs/common';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { rejectOrderSchema } from './manager-moderation.dto';

describe('rejectOrderSchema', () => {
  const pipe = new ZodValidationPipe(rejectOrderSchema);

  it('should accept trimmed rejection reason within 1..500 characters', () => {
    expect(pipe.transform({ reason: '  Нет свободных слотов  ' })).toEqual({
      reason: 'Нет свободных слотов',
    });
  });

  it('should reject empty, whitespace-only, missing, oversized or unknown fields', () => {
    for (const payload of [
      {},
      { reason: '' },
      { reason: '   ' },
      { reason: 'x'.repeat(501) },
      { reason: 'ok', extra: true },
    ]) {
      expect(() => pipe.transform(payload)).toThrow(BadRequestException);
    }
  });
});
