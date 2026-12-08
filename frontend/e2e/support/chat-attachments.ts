import type { Page } from '@playwright/test';
import { CHAT_API_PATHS } from '../../src/shared/api/endpoints/chat';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import {
  type ChatAttachmentBody,
  type ChatBackend,
  type ChatMessageBody,
  type ChatRefusal,
  chatMessage,
} from './chat-backend';

export type ChatAttachmentBackend = {
  files: Map<number, Buffer>;
  failLoadOnce: Set<number>;
  failAttachmentOnce: Set<number>;
  uploadRefusal: ChatRefusal | null;
  uploadedCount: number;
  lastUploadFileCount: number;
};

export async function makeSamplePngBuffer(page: Page, width = 240, height = 160): Promise<Buffer> {
  const base64 = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx !== null) {
        ctx.fillStyle = '#0f4c81';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(20, 20, w - 40, h - 40);
      }
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    },
    [width, height] as const,
  );
  return Buffer.from(base64, 'base64');
}

function parseMultipart(body: Buffer | null): { content: string; fileCount: number } {
  if (body === null) {
    return { content: '', fileCount: 0 };
  }
  const raw = body.toString('latin1');
  const fileMatches = raw.match(/name="files"/g);
  const contentMatch = body.toString('utf8').match(/name="content"\r\n\r\n([\s\S]*?)\r\n--/);
  return {
    content: contentMatch?.[1]?.trim() ?? '',
    fileCount: fileMatches?.length ?? 0,
  };
}

export function createAttachmentBackend(
  initialFiles: Record<number, Buffer> = {},
): ChatAttachmentBackend {
  return {
    files: new Map(Object.entries(initialFiles).map(([id, buf]) => [Number(id), buf])),
    failLoadOnce: new Set(),
    failAttachmentOnce: new Set(),
    uploadRefusal: null,
    uploadedCount: 0,
    lastUploadFileCount: 0,
  };
}

export async function stubChatAttachmentRoutes(
  page: Page,
  orderId: number,
  chat: ChatBackend,
  attachments: ChatAttachmentBackend,
  defaultBuffer: Buffer,
): Promise<void> {
  let nextAttachmentId = 100;

  await page.route(`**${API_BASE_PATH}${CHAT_API_PATHS.attachments(orderId)}`, (route) => {
    if (attachments.uploadRefusal !== null) {
      const { status, message } = attachments.uploadRefusal;
      attachments.uploadRefusal = null;
      return route.fulfill({ status, json: { message } });
    }

    const messageId = Math.max(0, ...chat.messages.map((item) => item.messageId)) + 1;
    const { content, fileCount } = parseMultipart(route.request().postDataBuffer());
    const count = Math.max(1, fileCount);
    const items: ChatAttachmentBody[] = Array.from({ length: count }, () => {
      const attachmentId = ++nextAttachmentId;
      attachments.files.set(attachmentId, defaultBuffer);
      return {
        attachmentId,
        url: `/api${CHAT_API_PATHS.messages(orderId)}/${messageId}/attachments/${attachmentId}`,
        mimeType: 'image/png',
        sizeBytes: defaultBuffer.byteLength,
        width: 240,
        height: 160,
      };
    });
    const msg: ChatMessageBody = {
      ...chatMessage(messageId, chat.ownRole, content, false, items[0]?.url ?? null, items),
      sentAt: new Date().toISOString(),
    };
    chat.messages.push(msg);
    attachments.files.set(messageId, defaultBuffer);
    attachments.uploadedCount += 1;
    attachments.lastUploadFileCount = count;

    return route.fulfill({ status: 201, json: { message: msg } });
  });

  const attachmentDownloadRegex = new RegExp(
    `${API_BASE_PATH}${CHAT_API_PATHS.messages(orderId)}/\\d+/attachment(?:s/\\d+)?(?:\\?.*)?$`,
  );

  await page.route(attachmentDownloadRegex, (route) => {
    const itemMatch = route.request().url().match(/\/messages\/(\d+)\/attachments\/(\d+)/);
    const legacyMatch = route.request().url().match(/\/messages\/(\d+)\/attachment/);
    const messageId = Number(itemMatch?.[1] ?? legacyMatch?.[1] ?? 0);
    const attachmentId = itemMatch ? Number(itemMatch[2]) : null;

    if (attachmentId !== null && attachments.failAttachmentOnce.has(attachmentId)) {
      attachments.failAttachmentOnce.delete(attachmentId);
      return route.fulfill({ status: 500, body: 'image error' });
    }
    if (attachments.failLoadOnce.has(messageId)) {
      attachments.failLoadOnce.delete(messageId);
      return route.fulfill({ status: 500, body: 'image error' });
    }

    const body =
      (attachmentId !== null ? attachments.files.get(attachmentId) : undefined) ??
      attachments.files.get(messageId) ??
      defaultBuffer;
    return route.fulfill({ status: 200, contentType: 'image/png', body });
  });
}