import type { Page, Request } from '@playwright/test';

export type SupportAttachmentBody = {
  id: number;
  url: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
};

export type SupportAttachmentBackend = {
  files: Map<number, Buffer>;
  nextId: number;
  defaultBuffer: Buffer;
};

const ATTACHMENT_URL = /\/api\/(?:manager\/)?support\/tickets\/\d+\/attachments\/(\d+)$/;
const FIELD_NAMES = ['topic', 'subject', 'orderId', 'message', 'text'] as const;
const FALLBACK_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0xf8, 0xcf, 0xc0, 0xf0,
  0x1f, 0x00, 0x05, 0x00, 0x01, 0xff, 0x89, 0x99, 0x3d, 0x1d, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45,
  0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

export function createSupportAttachmentBackend(
  defaultBuffer: Buffer = FALLBACK_PNG,
): SupportAttachmentBackend {
  return { files: new Map(), nextId: 500, defaultBuffer };
}

export function makeSupportAttachments(
  backend: SupportAttachmentBackend,
  urlPrefix: string,
  count: number,
  buffer: Buffer = backend.defaultBuffer,
): SupportAttachmentBody[] {
  return Array.from({ length: count }, () => {
    const id = ++backend.nextId;
    backend.files.set(id, buffer);
    return {
      id,
      url: `${urlPrefix}/${id}`,
      mimeType: 'image/png',
      sizeBytes: buffer.byteLength,
      width: 240,
      height: 160,
    };
  });
}

export function parseSupportRequest(request: Request): {
  body: Record<string, unknown>;
  fileCount: number;
} {
  const raw = request.postDataBuffer();
  const type = request.headers()['content-type'] ?? '';
  if (raw === null || !type.includes('multipart/form-data')) {
    return { body: (request.postDataJSON() as Record<string, unknown> | null) ?? {}, fileCount: 0 };
  }
  const utf8 = raw.toString('utf8');
  const body: Record<string, unknown> = {};
  for (const name of FIELD_NAMES) {
    const match = utf8.match(new RegExp(`name="${name}"\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`));
    if (match?.[1] !== undefined) {
      body[name] = name === 'orderId' ? Number(match[1].trim()) : match[1].trim();
    }
  }
  return {
    body,
    fileCount: raw.toString('latin1').match(/name="files"/g)?.length ?? 0,
  };
}

export async function stubSupportAttachmentDownloads(
  page: Page,
  backend: SupportAttachmentBackend,
): Promise<void> {
  await page.route(ATTACHMENT_URL, (route) => {
    const [, rawId] = ATTACHMENT_URL.exec(new URL(route.request().url()).pathname) ?? [];
    const buf = backend.files.get(Number(rawId)) ?? backend.defaultBuffer;
    return route.fulfill({ status: 200, contentType: 'image/png', body: buf });
  });
}

export function attachmentsFor(
  backend: SupportAttachmentBackend,
  urlPrefix: string,
  count: number,
): SupportAttachmentBody[] {
  return count > 0 ? makeSupportAttachments(backend, urlPrefix, count) : [];
}

export function buildAuthorMessage(
  backend: SupportAttachmentBackend,
  id: number,
  ticketId: number,
  text: string,
  createdAt: string,
  fileCount: number,
) {
  return {
    id,
    text,
    createdAt,
    fromStaff: false,
    authorName: 'Анна Тестова',
    isRead: false,
    attachments: attachmentsFor(backend, `/api/support/tickets/${ticketId}/attachments`, fileCount),
  };
}
