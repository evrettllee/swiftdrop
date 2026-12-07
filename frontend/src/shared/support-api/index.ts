export type {
  CreateTicketMultipartInput,
  SupportAttachment,
} from './support-attachments';
export {
  buildCreateTicketFormData,
  buildSendSupportMessageFormData,
  resolveSupportAttachmentErrorMessage,
  SUPPORT_ATTACHMENT_MAX_BYTES,
  SUPPORT_ATTACHMENT_MAX_FILES,
  SUPPORT_ATTACHMENT_MAX_SIZE_MB,
  SUPPORT_ATTACHMENT_MAX_TOTAL_BYTES,
  SUPPORT_ATTACHMENT_MAX_TOTAL_SIZE_MB,
  SUPPORT_ATTACHMENT_POLICY,
  SUPPORT_MULTIPART_FIELD,
  supportAttachmentSchema,
} from './support-attachments';
export type {
  MyTicket,
  MyTicketItem,
  MyTicketsPage,
  MyTicketsQuery,
  NewTicket,
  SupportTopic,
} from './support-author';
export {
  createMyTicket,
  getMyTicket,
  getMyTickets,
  SUPPORT_SUBJECT_MAX_LENGTH,
  SUPPORT_TOPIC,
} from './support-author';
export type { CreateTicketFailure } from './support-ticket-errors';
export { CREATE_TICKET_FAILURE, createTicketFailureOf } from './support-ticket-errors';
export type {
  SupportMessage,
  SupportMessagesPage,
  SupportSendErrorDetails,
  SupportSendFailure,
} from './support-messages';
export {
  getSupportMessages,
  markSupportRead,
  SUPPORT_MESSAGE_MAX_LENGTH,
  SUPPORT_MESSAGES_LIMIT,
  SUPPORT_SEND_FAILURE,
  sendSupportMessage,
  supportMessageSchema,
  supportSendErrorDetails,
  supportSendFailureOf,
} from './support-messages';
export type {
  SupportAuthorRole,
  SupportSide,
  SupportSort,
  SupportTicket,
  SupportTicketItem,
  SupportTicketsPage,
  SupportTicketsQuery,
  SupportView,
} from './support-tickets';
export {
  CLOSED_BY_ROLE,
  closeSupportTicket,
  getSupportTicket,
  getSupportTickets,
  SUPPORT_AUTHOR_ROLE,
  SUPPORT_SIDE,
  SUPPORT_SORT,
  SUPPORT_VIEW,
} from './support-tickets';
