import { Module } from '@nestjs/common';
import { StorageModule } from '@/integrations/storage/storage.module';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { RealtimeModule } from '@/modules/realtime/realtime.module';
import { ChatMessagesController } from './controllers/chat-messages.controller';
import { OrderChatWritableGuard } from './guards/order-chat-writable.guard';
import { ChatAttachmentAdmissionInterceptor } from './interceptors/chat-attachment-admission.interceptor';
import { ChatAttachmentService } from './services/chat-attachment.service';
import { ChatHistoryService } from './services/chat-history.service';
import { ChatImageService } from './services/chat-image.service';
import { ChatReadService } from './services/chat-read.service';
import { ChatSendService } from './services/chat-send.service';
import { ChatUnreadService } from './services/chat-unread.service';

@Module({
  imports: [RealtimeModule, NotificationsModule, StorageModule],
  controllers: [ChatMessagesController],
  providers: [
    ChatHistoryService,
    ChatUnreadService,
    ChatSendService,
    ChatImageService,
    ChatAttachmentService,
    ChatAttachmentAdmissionInterceptor,
    ChatReadService,
    OrderChatWritableGuard,
  ],
})
export class ChatModule {}
