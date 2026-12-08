import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { NOTIFICATIONS_CLEANUP_CRON } from '../constants/notifications.constants';
import { NotificationRetentionService } from '../services/notification-retention.service';

@Injectable()
export class NotificationRetentionJob {
  constructor(private readonly retention: NotificationRetentionService) {}

  @Cron(NOTIFICATIONS_CLEANUP_CRON)
  async runScheduled(): Promise<void> {
    await this.retention.purgeExpiredReadNotifications();
  }
}
