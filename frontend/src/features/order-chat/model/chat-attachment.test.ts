import { expect, test } from '@playwright/test';
import { CHAT_ATTACHMENT_MAX_BYTES } from '@/shared/config';
import { CHAT_TEXTS } from '../config/texts';
import {
  createChatAttachmentDraft,
  isValidChatSubmission,
  revokeChatAttachmentDraft,
  validateChatAttachmentBatch,
  validateChatAttachmentFile,
} from './chat-attachment';

const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x20, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);

test('should accept valid JPEG, PNG, and WebP files within 5 MiB', async () => {
  expect(
    await validateChatAttachmentFile(new File([JPEG_BYTES], 'a.jpg', { type: 'image/jpeg' })),
  ).toEqual({ ok: true, format: 'jpeg' });
  expect(
    await validateChatAttachmentFile(new File([PNG_BYTES], 'b.png', { type: 'image/png' })),
  ).toEqual({ ok: true, format: 'png' });
  expect(
    await validateChatAttachmentFile(new File([WEBP_BYTES], 'c.webp', { type: 'image/webp' })),
  ).toEqual({ ok: true, format: 'webp' });
});

test('should reject empty, oversized, HEIC, GIF, SVG, document, and animated files', async () => {
  expect(
    await validateChatAttachmentFile(new File([], 'empty.png', { type: 'image/png' })),
  ).toEqual({ ok: false, error: CHAT_TEXTS.ERROR_EMPTY_FILE });

  const oversized = new File([new Uint8Array(CHAT_ATTACHMENT_MAX_BYTES + 1)], 'big.jpg', {
    type: 'image/jpeg',
  });
  expect(await validateChatAttachmentFile(oversized)).toEqual({
    ok: false,
    error: CHAT_TEXTS.ERROR_TOO_LARGE,
  });

  const heic = new File(
    [new Uint8Array([0, 0, 0, 16, 102, 116, 121, 112, 104, 101, 105, 99])],
    'img.heic',
    { type: 'image/heic' },
  );
  expect(await validateChatAttachmentFile(heic)).toEqual({
    ok: false,
    error: CHAT_TEXTS.ERROR_HEIC,
  });

  expect(
    await validateChatAttachmentFile(
      new File([new TextEncoder().encode('GIF89a')], 'anim.gif', { type: 'image/gif' }),
    ),
  ).toEqual({ ok: false, error: CHAT_TEXTS.ERROR_UNSUPPORTED_FORMAT });

  expect(
    await validateChatAttachmentFile(
      new File([new TextEncoder().encode('<svg/>')], 'icon.svg', { type: 'image/svg+xml' }),
    ),
  ).toEqual({ ok: false, error: CHAT_TEXTS.ERROR_UNSUPPORTED_FORMAT });

  const animatedPng = new File(
    [
      new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 8, 0x61, 0x63, 0x54, 0x4c, 0, 0, 0,
        2, 0, 0, 0, 0, 0, 0, 0, 0,
      ]),
    ],
    'anim.png',
    { type: 'image/png' },
  );
  expect(await validateChatAttachmentFile(animatedPng)).toEqual({
    ok: false,
    error: CHAT_TEXTS.ERROR_ANIMATED,
  });
});

test('should validate 5-file batch capacity and create/revoke draft URLs cleanly', async () => {
  const file = new File([JPEG_BYTES], 'order.jpg', { type: 'image/jpeg' });
  const existing = Array.from({ length: 4 }, () =>
    createChatAttachmentDraft(file, () => 'blob:mock'),
  );

  expect(await validateChatAttachmentBatch(existing, [file])).toEqual({ ok: true });
  expect(await validateChatAttachmentBatch(existing, [file, file])).toEqual({
    ok: false,
    error: CHAT_TEXTS.ERROR_TOO_MANY_FILES,
  });

  const draft = createChatAttachmentDraft(file, () => 'blob:mock-preview');
  const revoked: string[] = [];
  revokeChatAttachmentDraft(draft, (url) => revoked.push(url));
  expect(revoked).toEqual(['blob:mock-preview']);

  expect(isValidChatSubmission('   ', 0)).toBe(false);
  expect(isValidChatSubmission('   ', 2)).toBe(true);
  expect(isValidChatSubmission('Текст', 0)).toBe(true);
});
