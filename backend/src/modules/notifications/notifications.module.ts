import { Module } from '@nestjs/common';
import { RealtimeModule } from '@/modules/realtime/realtime.module';
import { UsersModule } from '@/modules/users/users.module';
import { NotificationsController } from './controllers/notifications.controller';
import { NotificationRetentionJob } from './jobs/notification-retention.job';
import { NotificationRetentionService } from './services/notification-retention.service';
import { NotificationsService } from './services/notifications.service';

@Module({
  imports: [UsersModule, RealtimeModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationRetentionService, NotificationRetentionJob],
  exports: [NotificationsService, NotificationRetentionService],
})
export class NotificationsModule {}
