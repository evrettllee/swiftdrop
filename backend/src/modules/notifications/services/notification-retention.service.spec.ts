import type { Database } from '@/database/database.module';
import { queueDatabase } from '@test/support/queue-database';
import { NOTIFICATIONS_CLEANUP_BATCH_SIZE } from '../constants/notifications.constants';
import { NotificationRetentionService } from './notification-retention.service';

describe('NotificationRetentionService', () => {
  it('should purge expired read notifications in bounded batches until drained', async () => {
    const fullBatch = Array.from({ length: NOTIFICATIONS_CLEANUP_BATCH_SIZE }, (_, index) => ({
      notificationId: index + 1,
    }));
    const tailBatch = [{ notificationId: 901 }, { notificationId: 902 }];
    const fake = queueDatabase([fullBatch, tailBatch]);
    const retention = new NotificationRetentionService(fake.db as Database);

    const deleted = await retention.purgeExpiredReadNotifications(
      new Date('2026-11-29T12:00:00.000Z'),
    );

    expect(deleted).toBe(NOTIFICATIONS_CLEANUP_BATCH_SIZE + 2);
    expect(fake.consumed()).toBe(2);
  });

  it('should return zero when no expired read notifications exist', async () => {
    const fake = queueDatabase([[]]);
    const retention = new NotificationRetentionService(fake.db as Database);

    await expect(retention.purgeExpiredReadNotifications()).resolves.toBe(0);
    expect(fake.consumed()).toBe(1);
  });
});
