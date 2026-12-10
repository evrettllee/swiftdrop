import { ConflictException } from '@nestjs/common';
import { DatabaseError } from 'pg';
import { ORDER_BUSY_MESSAGE } from '@/common/constants/orders.constants';
import { PG_LOCK_NOT_AVAILABLE_CODE } from '@/common/constants/database.constants';
import type { Database } from '@/database/database.module';
import type { NotificationsService } from '@/modules/notifications/services/notifications.service';
import { ReviewsService } from './reviews.service';

describe('ReviewsService lock conflict handling', () => {
  it('should map database lock timeouts to ConflictException on submit, update, and remove', async () => {
    const dbError = Object.assign(new DatabaseError('lock timeout', 0, 'error'), {
      code: PG_LOCK_NOT_AVAILABLE_CODE,
    });
    const db = {
      transaction: jest.fn().mockRejectedValue(dbError),
    } as unknown as Database;
    const service = new ReviewsService(db, {} as NotificationsService);

    await expect(service.submit(1, 2, { rating: 5, comment: null })).rejects.toThrow(
      new ConflictException(ORDER_BUSY_MESSAGE),
    );
    await expect(service.update(1, 2, { rating: 4, comment: null })).rejects.toThrow(
      new ConflictException(ORDER_BUSY_MESSAGE),
    );
    await expect(service.remove(1, 2)).rejects.toThrow(new ConflictException(ORDER_BUSY_MESSAGE));
  });
});
