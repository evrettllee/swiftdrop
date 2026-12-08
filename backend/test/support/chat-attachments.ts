import type { NestExpressApplication } from '@nestjs/platform-express';
import { asc, eq } from 'drizzle-orm';
import request from 'supertest';
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from '@/common/constants/csrf.constants';
import { GLOBAL_PREFIX } from '@/common/constants/http.constants';
import type { Database } from '@/database/database.module';
import { messages, orderMessageAttachments } from '@/database/schema';
import { CHAT_ATTACHMENT_FILE_FIELD, CHAT_ROUTES } from '@/modules/chat/constants/chat.constants';
import { ORDER_ID_ROUTE_PARAM } from '@/modules/orders/constants/orders.constants';
import { COOKIE_HEADER } from './auth';
import { getApi } from './http';
import type { Cookies } from './orders';

export type ChatUploadInput = {
  buffer: Buffer;
  filename: string;
  fieldName?: string;
};

export function attachmentsPath(orderId: number): string {
  return `/${GLOBAL_PREFIX}/${CHAT_ROUTES.BASE}/${CHAT_ROUTES.ATTACHMENTS.replace(ORDER_ID_ROUTE_PARAM, String(orderId))}`;
}

export function attachmentDownloadPath(orderId: number, messageId: number): string {
  return `${CHAT_ROUTES.BASE}/${orderId}/messages/${messageId}/attachment`;
}

export function attachmentItemDownloadPath(
  orderId: number,
  messageId: number,
  attachmentId: number,
): string {
  return `${CHAT_ROUTES.BASE}/${orderId}/messages/${messageId}/attachments/${attachmentId}`;
}

export function uploadChatAttachments(
  app: NestExpressApplication,
  cookies: Cookies,
  orderId: number,
  files: readonly ChatUploadInput[],
  content?: string,
) {
  const req = request(app.getHttpServer())
    .post(attachmentsPath(orderId))
    .set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE)
    .set(COOKIE_HEADER, cookies);

  for (const file of files) {
    req.attach(file.fieldName ?? CHAT_ATTACHMENT_FILE_FIELD, file.buffer, file.filename);
  }

  if (content !== undefined) {
    req.field('content', content);
  }

  return req;
}

export function uploadChatAttachment(
  app: NestExpressApplication,
  cookies: Cookies,
  orderId: number,
  fileBuffer: Buffer,
  filename: string,
  content?: string,
  fieldName = CHAT_ATTACHMENT_FILE_FIELD,
) {
  return uploadChatAttachments(
    app,
    cookies,
    orderId,
    [{ buffer: fileBuffer, filename, fieldName }],
    content,
  );
}

export function getChatAttachment(
  app: NestExpressApplication,
  cookies: Cookies,
  orderId: number,
  messageId: number,
) {
  return getApi(app, attachmentDownloadPath(orderId, messageId)).set(COOKIE_HEADER, cookies);
}

export function getChatAttachmentById(
  app: NestExpressApplication,
  cookies: Cookies,
  orderId: number,
  messageId: number,
  attachmentId: number,
) {
  return getApi(app, attachmentItemDownloadPath(orderId, messageId, attachmentId)).set(
    COOKIE_HEADER,
    cookies,
  );
}

export async function findStoredMessageRow(db: Database, messageId: number) {
  const [row] = await db
    .select({
      content: messages.content,
      attachmentUrl: messages.attachmentUrl,
      receiverId: messages.receiverId,
    })
    .from(messages)
    .where(eq(messages.messageId, messageId));

  const attachments = await db
    .select({
      attachmentId: orderMessageAttachments.attachmentId,
      position: orderMessageAttachments.position,
      objectKey: orderMessageAttachments.objectKey,
      mimeType: orderMessageAttachments.mimeType,
      sizeBytes: orderMessageAttachments.sizeBytes,
      width: orderMessageAttachments.width,
      height: orderMessageAttachments.height,
    })
    .from(orderMessageAttachments)
    .where(eq(orderMessageAttachments.messageId, messageId))
    .orderBy(asc(orderMessageAttachments.position), asc(orderMessageAttachments.attachmentId));

  return { ...row, attachments };
}
