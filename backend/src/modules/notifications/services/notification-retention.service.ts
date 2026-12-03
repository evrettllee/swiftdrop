import { Inject, Injectable, Logger } from '@nestjs/common';
import { MS_PER_DAY } from '@/common/constants/time.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import {
  NOTIFICATIONS_CLEANUP_BATCH_SIZE,
  NOTIFICATIONS_LOG_MESSAGES as LOG,
  NOTIFICATIONS_RETENTION_DAYS,
} from '../constants/notifications.constants';
import { deleteExpiredReadNotificationsBatch } from '../utils/notifications-mutations';

@Injectable()
export class NotificationRetentionService {
  private readonly logger = new Logger(NotificationRetentionService.name);

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async purgeExpiredReadNotifications(now: Date = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - NOTIFICATIONS_RETENTION_DAYS * MS_PER_DAY);
    let totalDeleted = 0;

    while (true) {
      const deletedCount = await deleteExpiredReadNotificationsBatch(
        this.db,
        cutoff,
        NOTIFICATIONS_CLEANUP_BATCH_SIZE,
      );

      totalDeleted += deletedCount;

      if (deletedCount < NOTIFICATIONS_CLEANUP_BATCH_SIZE) {
        break;
      }
    }

    if (totalDeleted > 0) {
      this.logger.log(`${LOG.RETENTION_CLEANED}: ${totalDeleted}`);
    }

    return totalDeleted;
  }
}
