import { BadRequestException } from '@nestjs/common';
import { SUPPORT_ATTACHMENT_MESSAGES } from '../constants/support-attachments.constants';
import { SUPPORT_MESSAGES } from '../constants/support.constants';
import {
  createTicketMultipartSchema,
  parseCreateTicketRequest,
  parseSendMessageRequest,
  sendTicketMessageMultipartSchema,
} from './support-multipart.dto';

function issuesOf(result: { error?: { issues: { message: string }[] } }): string[] {
  return result.error?.issues.map((issue) => issue.message) ?? [];
}

const ONE_FILE = [{ originalname: 'photo.jpg' }] as Express.Multer.File[];

describe('createTicketMultipartSchema', () => {
  it('should accept photo-only ticket creation with valid topic and numeric orderId string', () => {
    expect(
      createTicketMultipartSchema.parse({
        topic: 'order_problem',
        orderId: '42',
        message: '   ',
      }),
    ).toEqual({
      topic: 'order_problem',
      subject: null,
      orderId: 42,
      message: null,
    });
    expect(
      createTicketMultipartSchema.parse({
        topic: 'other',
        subject: '  Повреждена упаковка  ',
      }),
    ).toEqual({
      topic: 'other',
      subject: 'Повреждена упаковка',
      orderId: null,
      message: null,
    });
  });

  it('should reject invalid orderId strings, unknown fields, NUL bytes, and long messages', () => {
    expect(
      issuesOf(createTicketMultipartSchema.safeParse({ topic: 'payment', orderId: '0' })),
    ).toEqual([SUPPORT_MESSAGES.ORDER_ID_INVALID]);
    expect(
      issuesOf(createTicketMultipartSchema.safeParse({ topic: 'payment', orderId: '5.5' })),
    ).toEqual([SUPPORT_MESSAGES.ORDER_ID_INVALID]);
    expect(
      issuesOf(
        createTicketMultipartSchema.safeParse({ topic: 'payment', orderId: ['1', '2'] as unknown }),
      ),
    ).toEqual([SUPPORT_MESSAGES.ORDER_ID_INVALID]);
    expect(
      createTicketMultipartSchema.safeParse({ topic: 'payment', unexpected: 'x' }).success,
    ).toBe(false);
    expect(
      issuesOf(createTicketMultipartSchema.safeParse({ topic: 'app', message: 'a\u0000b' })),
    ).toEqual([SUPPORT_MESSAGES.TEXT_FORBIDDEN_CHARACTER]);
    expect(
      issuesOf(createTicketMultipartSchema.safeParse({ topic: 'app', message: 'я'.repeat(1001) })),
    ).toEqual([SUPPORT_MESSAGES.TEXT_INVALID]);
  });
});

describe('sendTicketMessageMultipartSchema', () => {
  it('should normalize absent or whitespace text to null and trim valid text', () => {
    expect(sendTicketMessageMultipartSchema.parse({})).toEqual({ text: null });
    expect(sendTicketMessageMultipartSchema.parse({ text: '   \t\n ' })).toEqual({ text: null });
    expect(sendTicketMessageMultipartSchema.parse({ text: '  Фото коробки  ' })).toEqual({
      text: 'Фото коробки',
    });
  });

  it('should reject unknown fields, NUL characters, and text exceeding 1000 characters', () => {
    expect(sendTicketMessageMultipartSchema.safeParse({ extra: '1' }).success).toBe(false);
    expect(sendTicketMessageMultipartSchema.safeParse({ text: 'x\u0000y' }).success).toBe(false);
    expect(sendTicketMessageMultipartSchema.safeParse({ text: 'я'.repeat(1001) }).success).toBe(
      false,
    );
  });
});

describe('parseCreateTicketRequest and parseSendMessageRequest', () => {
  it('should keep strict JSON behavior and require text or photos for multipart', () => {
    expect(() =>
      parseCreateTicketRequest('application/json', { topic: 'app', message: '   ' }, []),
    ).toThrow(BadRequestException);
    expect(() =>
      parseCreateTicketRequest(
        'application/json',
        { topic: 'app', orderId: '5', message: 'Ок' },
        [],
      ),
    ).toThrow(BadRequestException);

    expect(
      parseCreateTicketRequest(
        'multipart/form-data; boundary=abc',
        { topic: 'app', message: '   ' },
        ONE_FILE,
      ),
    ).toEqual({ topic: 'app', subject: null, orderId: null, message: null });

    expect(() =>
      parseCreateTicketRequest(
        'multipart/form-data; boundary=abc',
        { topic: 'app', message: '   ' },
        [],
      ),
    ).toThrow(SUPPORT_ATTACHMENT_MESSAGES.TEXT_OR_PHOTO_REQUIRED);

    expect(() =>
      parseSendMessageRequest('multipart/form-data; boundary=abc', { text: '' }, []),
    ).toThrow(SUPPORT_ATTACHMENT_MESSAGES.TEXT_OR_PHOTO_REQUIRED);

    expect(parseSendMessageRequest('application/json', { text: ' Привет ' }, [])).toEqual({
      text: 'Привет',
    });
  });
});
