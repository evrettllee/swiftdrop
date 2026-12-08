import { MESSAGE_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import { CHAT_VALIDATION_MESSAGES } from '../constants/chat.constants';
import { sendAttachmentSchema } from './send-attachment.dto';

const LONGEST = 'ж'.repeat(MESSAGE_FIELD_LENGTH.CONTENT);

function refusal(body: unknown): string | undefined {
  const result = sendAttachmentSchema.safeParse(body);
  return result.success ? undefined : result.error.issues[0]?.message;
}

describe('sendAttachmentSchema', () => {
  it.each([{}, { content: '' }, { content: '  \t\n ' }])(
    'should normalize missing or whitespace content to null (%j)',
    (body) => {
      expect(sendAttachmentSchema.parse(body)).toEqual({ content: null });
    },
  );

  it('should trim valid non-empty caption and accept up to 1000 code points', () => {
    expect(sendAttachmentSchema.parse({ content: '  Оставил у двери  ' })).toEqual({
      content: 'Оставил у двери',
    });
    expect(sendAttachmentSchema.parse({ content: ` ${LONGEST} ` }).content).toBe(LONGEST);
  });

  it('should reject captions longer than 1000 code points, NUL bytes, and unknown fields', () => {
    expect(refusal({ content: `${LONGEST}ж` })).toBe(CHAT_VALIDATION_MESSAGES.CONTENT_TOO_LONG);
    expect(refusal({ content: 'до\u0000после' })).toBe(
      CHAT_VALIDATION_MESSAGES.CONTENT_FORBIDDEN_CHARACTER,
    );
    expect(refusal({ content: 'Ок', attachmentUrl: 'raw-key' })).toBeDefined();
    expect(refusal({ extra: 'unexpected' })).toBeDefined();
  });
});
