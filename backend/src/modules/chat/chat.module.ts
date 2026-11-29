import { Module } from '@nestjs/common';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { RealtimeModule } from '@/modules/realtime/realtime.module';
import { ChatMessagesController } from './controllers/chat-messages.controller';
import { ChatHistoryService } from './services/chat-history.service';
import { ChatReadService } from './services/chat-read.service';
import { ChatSendService } from './services/chat-send.service';
import { ChatUnreadService } from './services/chat-unread.service';

@Module({
  imports: [RealtimeModule, NotificationsModule],
  controllers: [ChatMessagesController],
  providers: [ChatHistoryService, ChatUnreadService, ChatSendService, ChatReadService],
})
export class ChatModule {}
