import { ORDER_CHAT_ATTACHMENT_POLICY } from '@/shared/config';
import { useScopedAttachmentDraft } from '@/shared/ui/chat';
import { ORDER_CHAT_VALIDATION_TEXTS } from './chat-attachment';

export function useAttachmentDraft(orderId: number | null) {
  return useScopedAttachmentDraft(
    orderId,
    ORDER_CHAT_ATTACHMENT_POLICY,
    ORDER_CHAT_VALIDATION_TEXTS,
  );
}
