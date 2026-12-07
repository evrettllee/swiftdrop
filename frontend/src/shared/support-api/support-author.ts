import { z } from 'zod';
import { dateSchema, type HttpOptions, http, orderStatusSchema } from '@/shared/api';
import { type SupportTicketStatus, supportTicketStatusSchema } from '@/shared/staff-api';
import { buildCreateTicketFormData } from './support-attachments';
import {
  SUPPORT_SIDE,
  type SupportSort,
  supportTicketPath,
  supportTicketsPath,
} from './support-tickets';

export const SUPPORT_TOPIC = {
  ORDER_PROBLEM: 'order_problem',
  PAYMENT: 'payment',
  ACCOUNT: 'account',
  CLIENT_UNREACHABLE: 'client_unreachable',
  APP: 'app',
  OTHER: 'other',
} as const;

export type SupportTopic = (typeof SUPPORT_TOPIC)[keyof typeof SUPPORT_TOPIC];

export const SUPPORT_SUBJECT_MAX_LENGTH = 80;

export const myTicketItemSchema = z.object({
  id: z.number(),
  title: z.string(),
  topic: z.string(),
  status: supportTicketStatusSchema,
  awaitingStaff: z.boolean(),
  lastMessageAt: dateSchema,
  createdAt: dateSchema,
  order: z.object({ orderId: z.number(), status: orderStatusSchema }).nullable(),
  lastMessage: z
    .object({
      text: z.string(),
      attachmentCount: z.number().default(0),
      fromStaff: z.boolean(),
      createdAt: dateSchema,
    })
    .nullable(),
  unreadCount: z.number(),
});

export type MyTicketItem = z.infer<typeof myTicketItemSchema>;

const myTicketsPageSchema = z.object({
  items: z.array(myTicketItemSchema),
  nextCursor: z.string().nullable(),
  total: z.number().optional(),
});

export type MyTicketsPage = z.infer<typeof myTicketsPageSchema>;

export const myTicketSchema = myTicketItemSchema.extend({
  order: z
    .object({ orderId: z.number(), status: orderStatusSchema, deliveryAddress: z.string() })
    .nullable(),
  closedAt: dateSchema.nullable(),
});

export type MyTicket = z.infer<typeof myTicketSchema>;

export type MyTicketsQuery = {
  status: SupportTicketStatus;
  cursor: string | null;
  limit: number;
  sort?: SupportSort | null;
};

export async function getMyTickets(
  query: MyTicketsQuery,
  options: HttpOptions = {},
): Promise<MyTicketsPage> {
  const search = new URLSearchParams({ status: query.status, limit: String(query.limit) });

  if (query.cursor !== null) {
    search.set('cursor', query.cursor);
  }

  if (query.sort !== undefined && query.sort !== null) {
    search.set('sort', query.sort);
  }

  return myTicketsPageSchema.parse(
    await http.get(`${supportTicketsPath(SUPPORT_SIDE.AUTHOR)}?${search.toString()}`, options),
  );
}

export async function getMyTicket(ticketId: number, options: HttpOptions = {}): Promise<MyTicket> {
  return myTicketSchema.parse(
    await http.get(supportTicketPath(SUPPORT_SIDE.AUTHOR, ticketId), options),
  );
}

export type NewTicket = {
  topic: SupportTopic;
  subject: string | null;
  orderId: number | null;
  message: string;
  files?: readonly File[];
};

export async function createMyTicket(ticket: NewTicket): Promise<MyTicket> {
  const files = ticket.files ?? [];
  const body =
    files.length > 0
      ? buildCreateTicketFormData({ ...ticket, files })
      : {
          topic: ticket.topic,
          message: ticket.message,
          ...(ticket.subject === null ? {} : { subject: ticket.subject }),
          ...(ticket.orderId === null ? {} : { orderId: ticket.orderId }),
        };

  return myTicketSchema.parse(await http.post(supportTicketsPath(SUPPORT_SIDE.AUTHOR), body));
}
