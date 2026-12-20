import { Module } from '@nestjs/common';
import { MediaModule } from '@/integrations/media/media.module';
import { StorageModule } from '@/integrations/storage/storage.module';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { RealtimeModule } from '@/modules/realtime/realtime.module';
import { UsersModule } from '@/modules/users/users.module';
import { SupportStaffController } from './controllers/support-staff.controller';
import { SupportTicketsController } from './controllers/support-tickets.controller';
import { SupportTicketWritableGuard } from './guards/support-ticket-writable.guard';
import { SupportAttachmentsService } from './services/support-attachments.service';
import { SupportEventsService } from './services/support-events.service';
import { SupportImageService } from './services/support-image.service';
import { SupportMessageWriterService } from './services/support-message-writer.service';
import { SupportStaffTicketsService } from './services/support-staff-tickets.service';
import { SupportTicketClosingService } from './services/support-ticket-closing.service';
import { SupportTicketCreationService } from './services/support-ticket-creation.service';
import { SupportTicketMessagesService } from './services/support-ticket-messages.service';
import { SupportTicketsService } from './services/support-tickets.service';

@Module({
  imports: [RealtimeModule, NotificationsModule, StorageModule, MediaModule, UsersModule],
  controllers: [SupportTicketsController, SupportStaffController],
  providers: [
    SupportTicketsService,
    SupportTicketCreationService,
    SupportTicketMessagesService,
    SupportTicketClosingService,
    SupportStaffTicketsService,
    SupportMessageWriterService,
    SupportAttachmentsService,
    SupportImageService,
    SupportEventsService,
    SupportTicketWritableGuard,
  ],
})
export class SupportModule {}
