import type { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import type { SupportPendingEvent } from '../types/support.types';
import { SupportEventsService, summarizeTickets } from './support-events.service';

const ticket = (status: 'open' | 'closed', awaitingStaff: boolean) => ({
  ticketId: 3,
  userId: 7,
  status,
  awaitingStaff,
});
const message = {
  messageId: 1,
  ticketId: 3,
  senderId: 7,
  content: 'Текст',
  sentAt: new Date(),
  isRead: false,
  senderFirstName: 'Иван',
  senderLastName: 'Петров',
  attachments: [],
};

describe('summarizeTickets', () => {
  it('should tell the staff about a new ticket once, not about its first message', () => {
    const pending: SupportPendingEvent[] = [
      { kind: 'message', ticket: ticket('open', true), message, fromStaff: false },
      { kind: 'created', ticket: ticket('open', true) },
    ];

    expect(summarizeTickets(pending)).toEqual([
      { ticket: ticket('open', true), kind: 'created', staffReplied: false },
    ]);
  });

  it('should keep the latest state and remember a staff reply', () => {
    const pending: SupportPendingEvent[] = [
      { kind: 'message', ticket: ticket('open', false), message, fromStaff: true },
      { kind: 'closed', ticket: ticket('closed', false) },
    ];

    expect(summarizeTickets(pending)).toEqual([
      { ticket: ticket('closed', false), kind: 'closed', staffReplied: true },
    ]);
  });

  it('should scope author-reply attachment URLs separately for author and staff recipients', () => {
    const toTicket = jest.fn();
    const toStaff = jest.fn();
    const toUser = jest.fn();
    const events = new SupportEventsService({
      toTicket,
      toStaff,
      toUser,
    } as unknown as RealtimeEventsService);
    const withPhoto = {
      ...message,
      attachments: [
        {
          attachmentId: 55,
          messageId: 1,
          position: 0,
          mimeType: 'image/png',
          sizeBytes: 1200,
          width: 100,
          height: 100,
        },
      ],
    };

    events.publish([
      { kind: 'message', ticket: ticket('open', true), message: withPhoto, fromStaff: false },
    ]);

    expect(toTicket).toHaveBeenNthCalledWith(
      1,
      3,
      'support:message',
      expect.objectContaining({
        message: expect.objectContaining({
          attachments: [
            expect.objectContaining({
              url: '/api/support/tickets/3/messages/1/attachments/55',
            }),
          ],
        }),
      }),
      { exceptStaff: true },
    );
    expect(toTicket).toHaveBeenNthCalledWith(
      2,
      3,
      'support:message',
      expect.objectContaining({
        message: expect.objectContaining({
          attachments: [
            expect.objectContaining({
              url: '/api/manager/support/tickets/3/messages/1/attachments/55',
            }),
          ],
        }),
      }),
      { exceptUserId: 7 },
    );
  });
});
