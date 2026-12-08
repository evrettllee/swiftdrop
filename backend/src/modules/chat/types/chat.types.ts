import type { ROLE } from '@/common/enums/role.enum';
import type { StorageMimeType } from '@/integrations/storage/types/storage.types';

export type ChatSenderRole = typeof ROLE.CLIENT | typeof ROLE.COURIER;

export type ChatMessageAttachmentRow = {
  attachmentId: number;
  messageId: number;
  position: number;
  mimeType: string;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
};

export type UploadedChatAttachment = {
  position: number;
  objectKey: string;
  mimeType: StorageMimeType;
  sizeBytes: number;
  width: number;
  height: number;
};

export type ChatAttachment = {
  attachmentId: number;
  url: string;
  mimeType: string;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
};

export type ChatMessageRow = {
  messageId: number;
  senderId: number;
  content: string | null;
  attachmentUrl: string | null;
  sentAt: Date;
  isRead: boolean;
  attachments?: ChatMessageAttachmentRow[];
};

export type ChatMessage = {
  messageId: number;
  senderRole: ChatSenderRole;
  content: string;
  attachmentUrl: string | null;
  attachments: ChatAttachment[];
  sentAt: string;
  isRead: boolean;
};

export type ChatHistoryPage = {
  items: ChatMessage[];
  nextBeforeId: number | null;
};

export type SentChatMessage = { message: ChatMessage };

export type MessageNewEvent = { orderId: number; message: ChatMessage };

export type ChatReadResult = { readCount: number; unreadCount: number };

export type MessageReadEvent = {
  orderId: number;
  readerRole: ChatSenderRole;
  upToMessageId: number;
};

export type ChatHistory = ChatHistoryPage & {
  unreadCount: number;
  canSend: boolean;
};
