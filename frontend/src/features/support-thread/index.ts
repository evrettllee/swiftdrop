export { SUPPORT_ATTACHMENT_TEXTS } from './config/texts';
export { lastIncomingMessageId } from './lib/messages';
export { formatSupportLastMessagePreview } from './lib/preview';
export {
  SUPPORT_MEDIA_TEXTS,
  SUPPORT_PREVIEW_TEXTS,
  SUPPORT_PREVIEW_VIEWER_TEXTS,
  SUPPORT_VALIDATION_TEXTS,
  useSupportAttachmentDraft,
} from './model/support-attachment';
export { clearSupportDraft } from './model/support-draft-store';
export { useSupportRead } from './model/useSupportRead';
export type { SupportSend } from './model/useSupportSend';
export { useSupportSend } from './model/useSupportSend';
export type { SupportThread } from './model/useSupportThread';
export { useSupportThread } from './model/useSupportThread';
export { SupportComposer } from './ui/SupportComposer';
export { SupportLog } from './ui/SupportLog';
export { supportSendError } from './ui/SupportSendError';
