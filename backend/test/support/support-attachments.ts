import type { NestExpressApplication } from '@nestjs/platform-express';
import { asc, eq } from 'drizzle-orm';
import request from 'supertest';
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from '@/common/constants/csrf.constants';
import { GLOBAL_PREFIX } from '@/common/constants/http.constants';
import type { Database } from '@/database/database.module';
import { supportMessageAttachments } from '@/database/schema';
import { SUPPORT_ATTACHMENT_FILE_FIELD } from '@/modules/support/constants/support-attachments.constants';
import { SUPPORT_STAFF_ROUTES } from '@/modules/support/constants/support-staff.constants';
import {
  SUPPORT_ROUTES,
  TICKET_ID_ROUTE_PARAM,
} from '@/modules/support/constants/support.constants';
import { COOKIE_HEADER } from './auth';
import { getApi } from './http';

export type AttachmentUploadFile = {
  buffer: Buffer;
  filename: string;
};

function authorMessagesPath(ticketId: number): string {
  return `/${GLOBAL_PREFIX}/${SUPPORT_ROUTES.BASE}/${SUPPORT_ROUTES.MESSAGES.replace(TICKET_ID_ROUTE_PARAM, String(ticketId))}`;
}

function staffMessagesPath(ticketId: number): string {
  return `/${GLOBAL_PREFIX}/${SUPPORT_STAFF_ROUTES.BASE}/${SUPPORT_STAFF_ROUTES.MESSAGES.replace(TICKET_ID_ROUTE_PARAM, String(ticketId))}`;
}

function attachAll(
  req: request.Test,
  cookies: string | null,
  files: readonly AttachmentUploadFile[],
): request.Test {
  req.set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE);
  if (cookies !== null) {
    req.set(COOKIE_HEADER, cookies);
  }
  for (const file of files) {
    req.attach(SUPPORT_ATTACHMENT_FILE_FIELD, file.buffer, file.filename);
  }

  return req;
}

export function postTicketMultipart(
  app: NestExpressApplication,
  cookies: string | null,
  fields: Record<string, string>,
  files: readonly AttachmentUploadFile[],
): request.Test {
  const req = attachAll(
    request(app.getHttpServer()).post(`/${GLOBAL_PREFIX}/${SUPPORT_ROUTES.BASE}`),
    cookies,
    files,
  );
  for (const [key, value] of Object.entries(fields)) {
    req.field(key, value);
  }

  return req;
}

export function postAuthorMessageMultipart(
  app: NestExpressApplication,
  cookies: string | null,
  ticketId: number,
  text: string | undefined,
  files: readonly AttachmentUploadFile[],
): request.Test {
  const req = attachAll(
    request(app.getHttpServer()).post(authorMessagesPath(ticketId)),
    cookies,
    files,
  );
  if (text !== undefined) {
    req.field('text', text);
  }

  return req;
}

export function postStaffMessageMultipart(
  app: NestExpressApplication,
  cookies: string | null,
  ticketId: number,
  text: string | undefined,
  files: readonly AttachmentUploadFile[],
): request.Test {
  const req = attachAll(
    request(app.getHttpServer()).post(staffMessagesPath(ticketId)),
    cookies,
    files,
  );
  if (text !== undefined) {
    req.field('text', text);
  }

  return req;
}

export function getSupportAttachment(
  app: NestExpressApplication,
  cookies: string | null,
  attachmentUrl: string,
): request.Test {
  const relative = attachmentUrl.replace(new RegExp(`^/${GLOBAL_PREFIX}/`), '');
  const req = getApi(app, relative);

  return cookies === null ? req : req.set(COOKIE_HEADER, cookies);
}

export function findSupportAttachmentRows(db: Database, messageId: number) {
  return db
    .select()
    .from(supportMessageAttachments)
    .where(eq(supportMessageAttachments.messageId, messageId))
    .orderBy(asc(supportMessageAttachments.position), asc(supportMessageAttachments.attachmentId));
}
