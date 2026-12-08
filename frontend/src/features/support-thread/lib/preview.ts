import { SUPPORT_ATTACHMENT_TEXTS } from '../config/texts';

export function formatSupportLastMessagePreview(lastMessage: {
  text: string;
  attachmentCount: number;
}): string {
  const trimmed = lastMessage.text.trim();

  if (lastMessage.attachmentCount <= 0) {
    return lastMessage.text;
  }

  return trimmed.length === 0
    ? SUPPORT_ATTACHMENT_TEXTS.countLabel(lastMessage.attachmentCount)
    : SUPPORT_ATTACHMENT_TEXTS.withTextPreview(lastMessage.attachmentCount, lastMessage.text);
}
