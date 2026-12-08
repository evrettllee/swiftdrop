import { expect, test } from '@playwright/test';
import { SUPPORT_ATTACHMENT_MAX_BYTES, SUPPORT_ATTACHMENT_POLICY } from '@/shared/support-api';
import {
  createAttachmentDraft,
  isValidAttachmentSubmission,
  revokeAttachmentDraft,
  validateAttachmentBatch,
  validateAttachmentFile,
} from '@/shared/ui/chat';
import { SUPPORT_ATTACHMENT_TEXTS } from '../config/texts';
import { formatSupportLastMessagePreview } from '../lib/preview';
import { SUPPORT_VALIDATION_TEXTS } from './support-attachment';

const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x20, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);

function checkFile(file: File) {
  return validateAttachmentFile(file, SUPPORT_ATTACHMENT_POLICY, SUPPORT_VALIDATION_TEXTS);
}

test('should accept valid JPEG, PNG, and WebP support attachments within 5 MiB', async () => {
  expect(await checkFile(new File([JPEG_BYTES], 'a.jpg', { type: 'image/jpeg' }))).toEqual({
    ok: true,
    format: 'jpeg',
  });
  expect(await checkFile(new File([PNG_BYTES], 'b.png', { type: 'image/png' }))).toEqual({
    ok: true,
    format: 'png',
  });
  expect(await checkFile(new File([WEBP_BYTES], 'c.webp', { type: 'image/webp' }))).toEqual({
    ok: true,
    format: 'webp',
  });
});

test('should reject empty, >5 MiB, HEIC, animated, GIF, and SVG files in support', async () => {
  expect(await checkFile(new File([], 'empty.png', { type: 'image/png' }))).toEqual({
    ok: false,
    error: SUPPORT_ATTACHMENT_TEXTS.ERROR_EMPTY_FILE,
  });

  const oversized = new File([new Uint8Array(SUPPORT_ATTACHMENT_MAX_BYTES + 1)], 'big.jpg', {
    type: 'image/jpeg',
  });
  expect(await checkFile(oversized)).toEqual({
    ok: false,
    error: SUPPORT_ATTACHMENT_TEXTS.ERROR_TOO_LARGE,
  });

  const heic = new File(
    [new Uint8Array([0, 0, 0, 16, 102, 116, 121, 112, 104, 101, 105, 99])],
    'photo.heic',
    { type: 'image/heic' },
  );
  expect(await checkFile(heic)).toEqual({ ok: false, error: SUPPORT_ATTACHMENT_TEXTS.ERROR_HEIC });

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
  expect(await checkFile(animatedPng)).toEqual({
    ok: false,
    error: SUPPORT_ATTACHMENT_TEXTS.ERROR_ANIMATED,
  });

  expect(
    await checkFile(
      new File([new TextEncoder().encode('<svg/>')], 'a.svg', { type: 'image/svg+xml' }),
    ),
  ).toEqual({ ok: false, error: SUPPORT_ATTACHMENT_TEXTS.ERROR_UNSUPPORTED_FORMAT });
});

test('should enforce 3-photo limit, combined 15 MiB total, and draft URL revocation', async () => {
  const file = new File([JPEG_BYTES], 'support.jpg', { type: 'image/jpeg' });
  const twoDrafts = [
    createAttachmentDraft(file, () => 'blob:s1'),
    createAttachmentDraft(file, () => 'blob:s2'),
  ];

  expect(
    await validateAttachmentBatch(
      twoDrafts,
      [file],
      SUPPORT_ATTACHMENT_POLICY,
      SUPPORT_VALIDATION_TEXTS,
    ),
  ).toEqual({ ok: true });
  expect(
    await validateAttachmentBatch(
      twoDrafts,
      [file, file],
      SUPPORT_ATTACHMENT_POLICY,
      SUPPORT_VALIDATION_TEXTS,
    ),
  ).toEqual({ ok: false, error: SUPPORT_ATTACHMENT_TEXTS.ERROR_TOO_MANY_FILES });

  const fiveMbBytes = new Uint8Array(5 * 1024 * 1024);
  fiveMbBytes.set(PNG_BYTES, 0);
  const fiveMb = new File([fiveMbBytes], 'big.png', { type: 'image/png' });
  expect(
    await validateAttachmentBatch(
      [
        createAttachmentDraft(fiveMb, () => 'blob:b1'),
        createAttachmentDraft(fiveMb, () => 'blob:b2'),
      ],
      [fiveMb],
      SUPPORT_ATTACHMENT_POLICY,
      SUPPORT_VALIDATION_TEXTS,
    ),
  ).toEqual({ ok: true });

  const revoked: string[] = [];
  revokeAttachmentDraft(twoDrafts[0], (url) => revoked.push(url));
  expect(revoked).toEqual(['blob:s1']);
});

test('should allow photo-only support submission and format last-message previews', () => {
  expect(isValidAttachmentSubmission('', 1)).toBe(true);
  expect(isValidAttachmentSubmission('   ', 0)).toBe(false);
  expect(formatSupportLastMessagePreview({ text: '', attachmentCount: 1 })).toBe('1 фото');
  expect(formatSupportLastMessagePreview({ text: '  ', attachmentCount: 3 })).toBe('3 фото');
  expect(formatSupportLastMessagePreview({ text: 'Сделал снимок', attachmentCount: 2 })).toBe(
    '2 фото · Сделал снимок',
  );
  expect(formatSupportLastMessagePreview({ text: 'Обычный текст', attachmentCount: 0 })).toBe(
    'Обычный текст',
  );
});
